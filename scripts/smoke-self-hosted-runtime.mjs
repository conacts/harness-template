import { spawn } from "node:child_process"
import { networkInterfaces } from "node:os"

import { stageStandaloneStaticAssets } from "./self-hosted-static-assets.mjs"

/**
 * @typedef {{
 *   readonly child: import("node:child_process").ChildProcessByStdio<null, import("node:stream").Readable, import("node:stream").Readable>,
 *   logs: string,
 *   readonly name: string,
 * }} ServiceProcess
 */

const ports = {
  api: 44_101,
  app: 44_100,
  web: 44_102,
}
/** @type {ServiceProcess[]} */
const processes = []
const logLimit = 16_384

/** @type {NodeJS.ProcessEnv} */
const inheritedEnvironment = {}
for (const [name, value] of Object.entries(process.env)) {
  if (
    value !== undefined &&
    !name.startsWith("HARNESS_") &&
    name !== "HOST" &&
    name !== "HOSTNAME" &&
    name !== "PORT"
  ) {
    inheritedEnvironment[name] = value
  }
}
/** @type {NodeJS.ProcessEnv} */
const runtimeEnvironment = {
  ...inheritedEnvironment,
  BETTER_AUTH_URL: `http://127.0.0.1:${ports.api}`,
  DEPLOYMENT_RUNTIME: "self-hosted",
  NEXT_PUBLIC_API_URL: `http://127.0.0.1:${ports.api}`,
  NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${ports.app}`,
  NEXT_PUBLIC_WEB_URL: `http://127.0.0.1:${ports.web}`,
  NODE_ENV: "production",
}

try {
  for (const name of ["BETTER_AUTH_SECRET", "DATABASE_URL", "INGRESS_RATE_LIMIT_IDENTITY_SECRET"]) {
    if (runtimeEnvironment[name] === undefined || runtimeEnvironment[name].length === 0) {
      throw new Error(
        `Missing ${name}. Run \`pnpm db:setup\`, then rerun this command through its root package script.`
      )
    }
  }

  await runToCompletion("build", ["build"], {
    ...runtimeEnvironment,
    HOST: "0.0.0.0",
  })

  const [appStaticAsset, webStaticAsset] = await Promise.all([
    stageStandaloneStaticAssets("apps/app"),
    stageStandaloneStaticAssets("apps/web"),
  ])

  startService("api", ["--filter", "api", "start"], {
    ...runtimeEnvironment,
    HOST: "0.0.0.0",
    PORT: String(ports.api),
  })
  startService(
    "app",
    ["apps/app/.next/standalone/apps/app/server.js"],
    {
      ...runtimeEnvironment,
      HOSTNAME: "0.0.0.0",
      PORT: String(ports.app),
    },
    "node"
  )
  startService(
    "web",
    ["apps/web/.next/standalone/apps/web/server.js"],
    {
      ...runtimeEnvironment,
      HOSTNAME: "0.0.0.0",
      PORT: String(ports.web),
    },
    "node"
  )

  const networkHost = getNonLoopbackIpv4()

  if (networkHost === undefined || networkHost.length === 0) {
    throw new Error(
      "No non-loopback IPv4 interface is available to verify API container ingress binding."
    )
  }

  const serviceResults = await Promise.all([
    waitForHttp("api", `http://${networkHost}:${ports.api}/health`, (response) => response.ok),
    waitForHttp(
      "app",
      `http://${networkHost}:${ports.app}/`,
      (response) => response.status >= 200 && response.status < 400
    ),
    waitForHttp(
      "web",
      `http://${networkHost}:${ports.web}/`,
      (response) => response.status >= 200 && response.status < 400
    ),
  ])
  const staticAssetResults = await Promise.all([
    waitForHttp(
      "app",
      `http://${networkHost}:${ports.app}${appStaticAsset}`,
      (response) => response.ok
    ),
    waitForHttp(
      "web",
      `http://${networkHost}:${ports.web}${webStaticAsset}`,
      (response) => response.ok
    ),
  ])

  console.log(
    JSON.stringify({
      ok: true,
      runtime: "self-hosted",
      harnessEnvironmentPresent: Object.keys(runtimeEnvironment).some((name) =>
        name.startsWith("HARNESS_")
      ),
      services: serviceResults,
      staticAssets: staticAssetResults,
    })
  )
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
} finally {
  await stopServices()
}

/**
 * @param {string} name
 * @param {readonly string[]} args
 * @param {NodeJS.ProcessEnv} env
 * @param {string} [executable]
 */
function startService(name, args, env, executable = "pnpm") {
  const child = spawn(executable, [...args], {
    detached: process.platform !== "win32",
    env,
    stdio: ["ignore", "pipe", "pipe"],
  })
  const service = { child, logs: "", name }

  processes.push(service)
  collectLogs(service, child.stdout)
  collectLogs(service, child.stderr)
}

/**
 * @param {string} name
 * @param {readonly string[]} args
 * @param {NodeJS.ProcessEnv} env
 */
async function runToCompletion(name, args, env) {
  const child = spawn("pnpm", [...args], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  })
  const service = { child, logs: "", name }

  collectLogs(service, child.stdout)
  collectLogs(service, child.stderr)

  /** @type {Promise<number | null>} */
  const exitPromise = new Promise((resolve, reject) => {
    child.once("error", reject)
    child.once("exit", (code) => {
      resolve(code)
    })
  })
  const exitCode = await exitPromise

  if (exitCode !== 0) {
    throw new Error(`${name} exited with code ${String(exitCode)}.\n${redact(service.logs)}`)
  }
}

/**
 * @param {ServiceProcess} service
 * @param {NodeJS.ReadableStream} stream
 */
function collectLogs(service, stream) {
  stream.on("data", (chunk) => {
    service.logs = `${service.logs}${String(chunk)}`.slice(-logLimit)
  })
}

/**
 * @param {string} name
 * @param {string} url
 * @param {(response: Response) => boolean} accepts
 */
async function waitForHttp(name, url, accepts) {
  const deadline = Date.now() + 30_000
  let lastFailure = "service did not respond"

  while (Date.now() < deadline) {
    const service = processes.find((candidate) => candidate.name === name)

    if (service?.child.exitCode !== null) {
      throw new Error(
        `${name} exited with code ${String(service?.child.exitCode)}.\n${redact(service?.logs ?? "")}`
      )
    }

    try {
      const response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(2_000),
      })

      if (accepts(response)) {
        await response.body?.cancel()

        return {
          name,
          status: response.status,
          url,
        }
      }

      lastFailure = `received HTTP ${response.status}`
      await response.body?.cancel()
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error)
    }

    await new Promise((resolve) => {
      setTimeout(() => {
        resolve()
      }, 250)
    })
  }

  const service = processes.find((candidate) => candidate.name === name)

  throw new Error(`${name} readiness timed out: ${lastFailure}.\n${redact(service?.logs ?? "")}`)
}

function getNonLoopbackIpv4() {
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) {
        return address.address
      }
    }
  }

  return undefined
}

async function stopServices() {
  for (const { child } of processes) {
    if (child.exitCode !== null) {
      continue
    }

    if (process.platform === "win32") {
      child.kill("SIGTERM")
    } else {
      safelyKillProcessGroup(child.pid, "SIGTERM")
    }
  }

  await Promise.all(
    processes.map(async ({ child }) => {
      if (child.exitCode !== null) {
        return
      }

      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let timeout
      const timeoutReached = new Promise((resolve) => {
        timeout = setTimeout(() => {
          if (child.exitCode === null) {
            if (process.platform === "win32") {
              child.kill("SIGKILL")
            } else {
              safelyKillProcessGroup(child.pid, "SIGKILL")
            }
          }
          resolve()
        }, 5_000)
      })
      const childExited = new Promise((resolve) => {
        child.once("exit", () => {
          resolve()
        })
      })

      await Promise.race([childExited, timeoutReached])
      if (timeout !== undefined) {
        clearTimeout(timeout)
      }
    })
  )

  for (const { child } of processes) {
    child.stdout.destroy()
    child.stderr.destroy()
    child.unref()
  }
}

/** @param {string} value */
function redact(value) {
  let redacted = value

  for (const name of ["BETTER_AUTH_SECRET", "DATABASE_URL", "INGRESS_RATE_LIMIT_IDENTITY_SECRET"]) {
    const secret = runtimeEnvironment[name]

    if (secret !== undefined && secret.length > 0) {
      redacted = redacted.replaceAll(secret, `[redacted:${name}]`)
    }
  }

  return redacted
}

/**
 * @param {number | undefined} pid
 * @param {NodeJS.Signals} signal
 */
function safelyKillProcessGroup(pid, signal) {
  if (pid === undefined) {
    throw new Error("Cannot stop a child process before it has a process ID.")
  }
  try {
    process.kill(-pid, signal)
  } catch (error) {
    if (!isErrorWithCode(error, "ESRCH")) {
      throw error
    }
  }
}

/** @param {string} message */
function fail(message) {
  console.error(
    JSON.stringify({
      error: redact(message),
      ok: false,
      runtime: "self-hosted",
    })
  )
  process.exitCode = 1
}

/**
 * @param {unknown} error
 * @param {string} code
 */
function isErrorWithCode(error, code) {
  return error instanceof Error && "code" in error && error.code === code
}
