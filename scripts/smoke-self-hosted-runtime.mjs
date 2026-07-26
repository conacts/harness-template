import { spawn } from "node:child_process"
import { networkInterfaces } from "node:os"

const ports = {
  api: 44_101,
  app: 44_100,
  web: 44_102,
}
const processes = []
const logLimit = 16_384

const inheritedEnvironment = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name, value]) =>
      value !== undefined && !name.startsWith("HARNESS_") && name !== "HOST" && name !== "PORT"
  )
)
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
    if (!runtimeEnvironment[name]) {
      throw new Error(
        `Missing ${name}. Run \`pnpm db:setup\`, then rerun this command through its root package script.`
      )
    }
  }

  await runToCompletion("build", ["build"], {
    ...runtimeEnvironment,
    HOST: "0.0.0.0",
  })

  startService("api", ["--filter", "api", "start"], {
    ...runtimeEnvironment,
    HOST: "0.0.0.0",
    PORT: String(ports.api),
  })
  startService("app", ["--filter", "app", "start"], {
    ...runtimeEnvironment,
    PORT: String(ports.app),
  })
  startService("web", ["--filter", "web", "start"], {
    ...runtimeEnvironment,
    PORT: String(ports.web),
  })

  const networkHost = getNonLoopbackIpv4()

  if (!networkHost) {
    throw new Error(
      "No non-loopback IPv4 interface is available to verify API container ingress binding."
    )
  }

  const results = await Promise.all([
    waitForHttp("api", `http://${networkHost}:${ports.api}/health`, (response) => response.ok),
    waitForHttp(
      "app",
      `http://127.0.0.1:${ports.app}/`,
      (response) => response.status >= 200 && response.status < 400
    ),
    waitForHttp(
      "web",
      `http://127.0.0.1:${ports.web}/`,
      (response) => response.status >= 200 && response.status < 400
    ),
  ])

  console.log(
    JSON.stringify({
      ok: true,
      runtime: "self-hosted",
      harnessEnvironmentPresent: Object.keys(runtimeEnvironment).some((name) =>
        name.startsWith("HARNESS_")
      ),
      services: results,
    })
  )
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
} finally {
  await stopServices()
}

function startService(name, args, env) {
  const child = spawn("pnpm", args, {
    detached: process.platform !== "win32",
    env,
    stdio: ["ignore", "pipe", "pipe"],
  })
  const service = { child, logs: "", name }

  processes.push(service)
  collectLogs(service, child.stdout)
  collectLogs(service, child.stderr)
}

async function runToCompletion(name, args, env) {
  const child = spawn("pnpm", args, {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  })
  const service = { child, logs: "", name }

  collectLogs(service, child.stdout)
  collectLogs(service, child.stderr)

  const exitCode = await new Promise((resolve, reject) => {
    child.once("error", reject)
    child.once("exit", resolve)
  })

  if (exitCode !== 0) {
    throw new Error(`${name} exited with code ${String(exitCode)}.\n${redact(service.logs)}`)
  }
}

function collectLogs(service, stream) {
  stream.on("data", (chunk) => {
    service.logs = `${service.logs}${String(chunk)}`.slice(-logLimit)
  })
}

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
      setTimeout(resolve, 250)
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
      clearTimeout(timeout)
    })
  )

  for (const { child } of processes) {
    child.stdout?.destroy()
    child.stderr?.destroy()
    child.unref()
  }
}

function redact(value) {
  let redacted = value

  for (const name of ["BETTER_AUTH_SECRET", "DATABASE_URL", "INGRESS_RATE_LIMIT_IDENTITY_SECRET"]) {
    const secret = runtimeEnvironment[name]

    if (secret) {
      redacted = redacted.replaceAll(secret, `[redacted:${name}]`)
    }
  }

  return redacted
}

function safelyKillProcessGroup(pid, signal) {
  try {
    process.kill(-pid, signal)
  } catch (error) {
    if (error?.code !== "ESRCH") {
      throw error
    }
  }
}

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
