import { execFile, spawn } from "node:child_process"
import { promisify } from "node:util"

import {
  getTcpListenerCommand,
  isLoopbackHost,
  parseListenerHosts,
  resolveReachabilityHost,
  toNetworkUrl,
} from "./runtime-loopback.mjs"

const execFileAsync = promisify(execFile)
const logLimit = 65_536
const tcpListenerCommand = getTcpListenerCommand()
const services = loadServices()
const arguments_ = new Set(process.argv.slice(2))
const isolatedNetwork = arguments_.has("--isolated-network")
const nonLoopbackHost = resolveReachabilityHost(isolatedNetwork)
const observeDevelopment = arguments_.has("--observe-development")

if (services === undefined) {
  // loadServices already reported the setup failure.
} else if (!isolatedNetwork && nonLoopbackHost === undefined) {
  fail("No non-loopback IPv4 interface is available for the reachability assertion.")
} else {
  void run(nonLoopbackHost)
}

function loadServices() {
  try {
    return [
      {
        canonicalUrl: requireUrl("HARNESS_APP_URL"),
        directUrl: requireUrl("HARNESS_APP_DIRECT_URL"),
        name: "app",
      },
      {
        canonicalUrl: requireUrl("HARNESS_WEB_URL"),
        directUrl: requireUrl("HARNESS_WEB_DIRECT_URL"),
        name: "web",
      },
    ]
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error))
    return undefined
  }
}

/** @param {string | undefined} networkHost */
async function run(networkHost) {
  try {
    if (observeDevelopment) {
      const development = await verifyMode({
        mode: "development",
        networkHost,
        readinessUrls: services.flatMap(({ canonicalUrl, directUrl, name }) => [
          { name: `${name}-canonical`, url: canonicalUrl },
          { name: `${name}-direct`, url: directUrl },
        ]),
        startupTimeoutMs: 180_000,
      })

      console.log(
        JSON.stringify({
          development,
          networkBoundary: networkHost ?? "isolated-network-namespace",
          ok: true,
        })
      )
      return
    }

    const development = await runMode({
      command: ["dev"],
      mode: "development",
      networkHost,
      readinessUrls: services.flatMap(({ canonicalUrl, directUrl, name }) => [
        { name: `${name}-canonical`, url: canonicalUrl },
        { name: `${name}-direct`, url: directUrl },
      ]),
      startupTimeoutMs: 180_000,
    })
    const production = await runMode({
      command: ["start"],
      mode: "production-style",
      networkHost,
      readinessUrls: services.map(({ directUrl, name }) => ({
        name: `${name}-direct`,
        url: directUrl,
      })),
      startupTimeoutMs: 360_000,
    })

    console.log(
      JSON.stringify({
        development,
        networkBoundary: networkHost ?? "isolated-network-namespace",
        ok: true,
        production,
      })
    )
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error))
  }
}

/**
 * @param {{
 *   readonly command: readonly string[],
 *   readonly mode: string,
 *   readonly networkHost: string | undefined,
 *   readonly readinessUrls: readonly { readonly name: string, readonly url: string }[],
 *   readonly startupTimeoutMs: number,
 * }} options
 */
async function runMode({ command, mode, networkHost, readinessUrls, startupTimeoutMs }) {
  const child = spawnRootCommand(command)

  try {
    return await verifyMode({
      child,
      mode,
      networkHost,
      readinessUrls,
      startupTimeoutMs,
    })
  } finally {
    await stopRootCommand(child)
    await assertPortsReleased()
  }
}

/**
 * @param {{
 *   readonly child?: ReturnType<typeof spawnRootCommand>,
 *   readonly mode: string,
 *   readonly networkHost: string | undefined,
 *   readonly readinessUrls: readonly { readonly name: string, readonly url: string }[],
 *   readonly startupTimeoutMs: number,
 * }} options
 */
async function verifyMode({ child, mode, networkHost, readinessUrls, startupTimeoutMs }) {
  const readiness = []
  for (const target of readinessUrls) {
    readiness.push(await waitForHttp(target, child, startupTimeoutMs))
  }

  await assertLoopbackListeners()

  const rejectedNetworkUrls = []
  if (networkHost !== undefined) {
    for (const { directUrl, name } of services) {
      const networkUrl = toNetworkUrl(directUrl, networkHost)
      await assertUnreachable(name, networkUrl)
      rejectedNetworkUrls.push(networkUrl)
    }
  }

  return {
    listeners: services.map(({ directUrl, name }) => ({
      host: new URL(directUrl).hostname,
      name,
      port: Number(new URL(directUrl).port),
    })),
    mode,
    readiness,
    rejectedNetworkUrls,
  }
}

/** @param {readonly string[]} command */
function spawnRootCommand(command) {
  const child = spawn("pnpm", command, {
    detached: process.platform !== "win32",
    env: {
      ...process.env,
      TURBO_UI: "stream",
    },
    stdio: ["ignore", "pipe", "pipe"],
  })
  const state = {
    child,
    logs: "",
  }

  collectLogs(state, child.stdout)
  collectLogs(state, child.stderr)
  return state
}

/**
 * @param {{ readonly child: import("node:child_process").ChildProcessWithoutNullStreams, logs: string }} state
 * @param {NodeJS.ReadableStream} stream
 */
function collectLogs(state, stream) {
  stream.on("data", (chunk) => {
    state.logs = `${state.logs}${String(chunk)}`.slice(-logLimit)
  })
}

/**
 * @param {{ readonly name: string, readonly url: string }} target
 * @param {{ readonly child: import("node:child_process").ChildProcessWithoutNullStreams, logs: string } | undefined} state
 * @param {number} timeoutMs
 */
async function waitForHttp(target, state, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  let lastFailure = "service did not respond"

  while (Date.now() < deadline) {
    if (state !== undefined && state.child.exitCode !== null) {
      throw new Error(
        `Root command exited with code ${String(state.child.exitCode)} before ${target.name} became ready.\n${redact(state.logs)}`
      )
    }

    try {
      const response = await fetch(target.url, {
        redirect: "manual",
        signal: AbortSignal.timeout(2_000),
      })
      if (response.status >= 200 && response.status < 400) {
        await response.body?.cancel()
        return {
          name: target.name,
          status: response.status,
          url: target.url,
        }
      }

      lastFailure = `received HTTP ${response.status}`
      await response.body?.cancel()
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error)
    }

    await delay(500)
  }

  throw new Error(
    `${target.name} readiness timed out at ${target.url}: ${lastFailure}.${state === undefined ? "" : `\n${redact(state.logs)}`}`
  )
}

async function assertLoopbackListeners() {
  const ports = services.map(({ directUrl }) => Number(new URL(directUrl).port))
  const listeners = await readListenerHosts(ports)

  for (const { directUrl, name } of services) {
    const port = Number(new URL(directUrl).port)
    const hosts = listeners.get(port) ?? []

    if (hosts.length === 0) {
      throw new Error(`${name} has no TCP listener on expected port ${String(port)}.`)
    }

    const unsafeHosts = hosts.filter((host) => !isLoopbackHost(host))
    if (unsafeHosts.length > 0) {
      throw new Error(
        `${name} port ${String(port)} has non-loopback listeners: ${unsafeHosts.join(", ")}.`
      )
    }
  }
}

/** @param {string} name @param {string} url */
async function assertUnreachable(name, url) {
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(2_000),
    })
    await response.body?.cancel()
    throw new Error(`${name} unexpectedly returned HTTP ${response.status} through ${url}.`)
  } catch (error) {
    if (error instanceof Error && error.message.includes("unexpectedly returned HTTP")) {
      throw error
    }
  }
}

/** @param {{ readonly child: import("node:child_process").ChildProcessWithoutNullStreams, logs: string }} state */
async function stopRootCommand(state) {
  if (state.child.exitCode !== null) {
    return
  }

  /** @type {Promise<boolean>} */
  const exited = new Promise((resolve) => {
    state.child.once("close", () => {
      resolve(true)
    })
  })
  signalProcessGroup(state.child, "SIGTERM")
  const exitedBeforeTimeout = await Promise.race([exited, delay(15_000).then(() => false)])

  if (!exitedBeforeTimeout) {
    signalProcessGroup(state.child, "SIGKILL")
    await exited
  }
}

/**
 * @param {import("node:child_process").ChildProcess} child
 * @param {NodeJS.Signals} signal
 */
function signalProcessGroup(child, signal) {
  if (child.pid === undefined || child.pid === 0) {
    return
  }

  try {
    if (process.platform === "win32") {
      child.kill(signal)
    } else {
      process.kill(-child.pid, signal)
    }
  } catch (error) {
    if (!isErrorWithCode(error, "ESRCH")) {
      throw error
    }
  }
}

async function assertPortsReleased() {
  const deadline = Date.now() + 15_000
  const ports = services.map(({ directUrl }) => Number(new URL(directUrl).port))

  while (Date.now() < deadline) {
    const listeners = await readListenerHosts(ports)
    if ([...listeners.values()].every((hosts) => hosts.length === 0)) {
      return
    }
    await delay(250)
  }

  throw new Error("Root command cleanup did not release the app and web direct ports.")
}

/** @param {readonly number[]} ports */
async function readListenerHosts(ports) {
  try {
    const { stdout } = await execFileAsync(tcpListenerCommand.file, tcpListenerCommand.args)
    return parseListenerHosts(stdout, ports)
  } catch (error) {
    if (tcpListenerCommand.file === "lsof" && isErrorWithCode(error, 1)) {
      return new Map(ports.map((port) => [port, []]))
    }
    throw error
  }
}

/** @param {number} durationMs */
function delay(durationMs) {
  return new Promise((resolve) => {
    setTimeout(resolve, durationMs)
  })
}

/** @param {string} name */
function requireUrl(name) {
  const value = process.env[name]
  if (value === undefined || value.length === 0) {
    throw new Error(`Missing ${name}. Run pnpm runtime:setup before this smoke.`)
  }
  return value
}

/** @param {string} value */
function redact(value) {
  let redacted = value

  for (const name of ["BETTER_AUTH_SECRET", "DATABASE_URL", "INGRESS_RATE_LIMIT_IDENTITY_SECRET"]) {
    const secret = process.env[name]
    if (secret !== undefined && secret.length > 0) {
      redacted = redacted.replaceAll(secret, `[redacted:${name}]`)
    }
  }

  return redacted
}

/** @param {string} message */
function fail(message) {
  console.error(
    JSON.stringify({
      error: redact(message),
      ok: false,
    })
  )
  process.exitCode = 1
}

/** @param {unknown} error @param {string | number} code */
function isErrorWithCode(error, code) {
  return error !== null && typeof error === "object" && "code" in error && error.code === code
}
