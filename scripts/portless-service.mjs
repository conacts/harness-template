import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const [serviceName, hostname, appPortText, separator, ...command] = process.argv.slice(2)

if (!serviceName || !hostname || !appPortText || separator !== "--" || command.length === 0) {
  process.stderr.write(
    "Usage: node scripts/portless-service.mjs <service-name> <hostname> <app-port> -- <command> [args...]\\n"
  )
  process.exitCode = 2
} else {
  void run({ appPort: Number(appPortText), command, hostname, serviceName })
}

async function run({ appPort, command, hostname, serviceName }) {
  if (!Number.isInteger(appPort) || appPort < 1 || appPort > 65_535) {
    throw new Error(`Invalid Portless app port: ${appPort}`)
  }

  const stateDir = process.env.PORTLESS_STATE_DIR ?? path.join(os.homedir(), ".portless")
  const lockPath = path.join(stateDir, ".harness-registration.lock")
  await acquireLock(lockPath)

  let released = false
  const release = () => {
    if (!released) {
      released = true
      fs.rmSync(lockPath, { force: true, recursive: true })
    }
  }

  const portless = spawn(
    process.env.HARNESS_PORTLESS_BIN ?? "portless",
    [serviceName, "--force", "--app-port", String(appPort), "--", ...command],
    { env: process.env, stdio: "inherit" }
  )

  const forwardSignal = (signal) => {
    release()
    portless.kill(signal)
  }
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"]
  for (const signal of signals) process.on(signal, () => forwardSignal(signal))

  try {
    await waitForRegistration({ appPort, hostname, stateDir, child: portless })
  } catch (error) {
    portless.kill("SIGTERM")
    throw error
  } finally {
    release()
  }

  const exitCode = await new Promise((resolve, reject) => {
    portless.once("error", reject)
    portless.once("exit", (code, signal) => resolve(signal ? 1 : (code ?? 1)))
  })
  process.exitCode = exitCode
}

async function acquireLock(lockPath) {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true })
  const deadline = Date.now() + 30_000

  while (true) {
    try {
      fs.mkdirSync(lockPath)
      fs.writeFileSync(path.join(lockPath, "owner.json"), JSON.stringify({ pid: process.pid }))
      return
    } catch (error) {
      if (error?.code !== "EEXIST") throw error
      if (removeStaleLock(lockPath)) continue
      if (Date.now() >= deadline) {
        throw new Error(
          `Timed out waiting for the shared Portless registration lock at ${lockPath}.`
        )
      }
      await delay(25)
    }
  }
}

function removeStaleLock(lockPath) {
  try {
    const { pid } = JSON.parse(fs.readFileSync(path.join(lockPath, "owner.json"), "utf8"))
    process.kill(pid, 0)
    return false
  } catch (error) {
    if (error?.code === "EPERM") return false
    fs.rmSync(lockPath, { force: true, recursive: true })
    return true
  }
}

async function waitForRegistration({ appPort, child, hostname, stateDir }) {
  const routesPath = path.join(stateDir, "routes.json")
  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Portless exited before registering ${hostname}.`)
    }
    try {
      const routes = JSON.parse(fs.readFileSync(routesPath, "utf8"))
      if (
        Array.isArray(routes) &&
        routes.some((route) => route?.hostname === hostname && route?.port === appPort)
      ) {
        return
      }
    } catch (error) {
      if (error?.code !== "ENOENT" && error instanceof SyntaxError === false) throw error
    }
    await delay(25)
  }
  throw new Error(`Timed out waiting for Portless to register ${hostname}.`)
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
