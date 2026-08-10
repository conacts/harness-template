import { spawn } from "node:child_process"
import { access } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const caWaitTimeoutMs = 10_000
const caPollIntervalMs = 50

const environment = { ...process.env }
const portlessStateDirectory = environment.PORTLESS_STATE_DIR

if (
  environment.PORTLESS_HTTPS === "1" &&
  (environment.NODE_EXTRA_CA_CERTS === undefined || environment.NODE_EXTRA_CA_CERTS === "") &&
  portlessStateDirectory !== undefined &&
  portlessStateDirectory !== ""
) {
  const caPath = join(portlessStateDirectory, "ca.pem")
  if (!(await waitForFile(caPath, caWaitTimeoutMs))) {
    fail("Portless CA did not become ready for development smoke.")
  } else {
    environment.NODE_EXTRA_CA_CERTS = caPath
  }
}

if (process.exitCode === undefined) {
  const child = spawn(
    process.execPath,
    [
      fileURLToPath(new URL("./smoke-local-runtime-loopback.mjs", import.meta.url)),
      "--observe-development",
    ],
    {
      env: environment,
      stdio: "inherit",
    }
  )
  /** @type {NodeJS.Signals | undefined} */
  let forwardedSignal
  /** @type {readonly NodeJS.Signals[]} */
  const terminationSignals = ["SIGHUP", "SIGINT", "SIGTERM"]
  /** @param {NodeJS.Signals} signal */
  const forwardTermination = (signal) => {
    forwardedSignal = signal
    child.kill(signal)
  }
  const removeTerminationHandlers = () => {
    for (const signal of terminationSignals) {
      process.off(signal, forwardTermination)
    }
  }
  for (const signal of terminationSignals) {
    process.once(signal, forwardTermination)
  }

  child.once("error", (error) => {
    removeTerminationHandlers()
    fail(error.message)
  })
  child.once("exit", (code, signal) => {
    removeTerminationHandlers()
    if (forwardedSignal !== undefined) {
      process.kill(process.pid, forwardedSignal)
      return
    }
    process.exitCode = signal === null && typeof code === "number" ? code : 1
  })
}

/** @param {string} path @param {number} timeoutMs */
async function waitForFile(path, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      await access(path)
      return true
    } catch {
      await new Promise((resolve) => {
        setTimeout(resolve, caPollIntervalMs)
      })
    }
  }
  return false
}

/** @param {string} message */
function fail(message) {
  console.error(JSON.stringify({ error: message, ok: false }))
  process.exitCode = 1
}
