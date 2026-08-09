import { spawn } from "node:child_process"
import { chmodSync, closeSync, mkdirSync, openSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import {
  getSupervisorOwnershipRecordName,
  parsePositiveInteger,
  summarizeProcessTree,
} from "./dev-supervisor-processes.mjs"

const defaultMaxRssMb = 8_192
const defaultMaxPostcssWorkers = 32
const monitorIntervalMs = 1_000

/** @type {Partial<Record<NodeJS.Signals, number>>} */
const signalExitCodes = {
  SIGHUP: 129,
  SIGINT: 130,
  SIGTERM: 143,
}
/** @type {readonly NodeJS.Signals[]} */
const supportedSignals = ["SIGHUP", "SIGINT", "SIGTERM"]
const mode = process.argv[2]

if (mode === "service-group") {
  const serviceScript = process.argv[3]
  if (serviceScript !== "dev:services" && serviceScript !== "dev:services:all") {
    process.stderr.write("Invalid supervised service script.\n")
    process.exitCode = 2
  } else {
    try {
      const ownershipFileDescriptor = openServiceGroupOwnershipRecord(serviceScript)
      process.once("exit", () => {
        closeSync(ownershipFileDescriptor)
      })
      runServiceGroup(serviceScript)
    } catch (error) {
      process.stderr.write(`Unable to establish dev supervisor ownership: ${formatError(error)}\n`)
      process.exitCode = 1
    }
  }
} else if (mode !== "services" && mode !== "all") {
  process.stderr.write("Usage: node scripts/dev-supervisor.mjs <services|all>\n")
  process.exitCode = 2
} else {
  void run(mode)
}

/** @param {"dev:services" | "dev:services:all"} serviceScript */
function openServiceGroupOwnershipRecord(serviceScript) {
  const recordName = getSupervisorOwnershipRecordName(serviceScript)

  if (recordName === null) {
    throw new Error("unsupported supervised service script")
  }

  const supervisorPath = fileURLToPath(import.meta.url)
  const privateDirectory = join(dirname(dirname(supervisorPath)), ".harness", "private")
  const recordPath = join(privateDirectory, recordName)
  mkdirSync(privateDirectory, { mode: 0o700, recursive: true })
  chmodSync(privateDirectory, 0o700)
  const fileDescriptor = openSync(recordPath, "a", 0o600)
  chmodSync(recordPath, 0o600)
  return fileDescriptor
}

/** @param {"services" | "all"} selectedMode */
async function run(selectedMode) {
  const preflightCleanupExitCode = await runCleanup()

  if (preflightCleanupExitCode !== 0) {
    process.exitCode = preflightCleanupExitCode
    return
  }

  const maxRssMb = parsePositiveInteger(process.env.HARNESS_DEV_MAX_RSS_MB, defaultMaxRssMb)
  const maxPostcssWorkers = parsePositiveInteger(
    process.env.HARNESS_DEV_MAX_POSTCSS_WORKERS,
    defaultMaxPostcssWorkers
  )
  const serviceScript = selectedMode === "all" ? "dev:services:all" : "dev:services"
  const child = spawn(
    process.execPath,
    [fileURLToPath(import.meta.url), "service-group", serviceScript],
    {
      detached: process.platform !== "win32",
      env: process.env,
      stdio: "inherit",
    }
  )

  /** @type {NodeJS.Signals | undefined} */
  let forwardedSignal
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let forceKillTimer
  let monitorRunning = false
  /** @type {number | undefined} */
  let guardExitCode
  let peakRssMb = 0
  let peakPostcssWorkers = 0
  let finalizing = false
  const signalHandlers = new Map(
    supportedSignals.map((signal) => [
      signal,
      () => {
        forwardSignal(signal)
      },
    ])
  )

  /** @param {NodeJS.Signals} signal */
  const forwardSignal = (signal) => {
    if (forwardedSignal) {
      terminateChild(child, "SIGKILL")
      return
    }

    forwardedSignal = signal
    clearInterval(monitorTimer)
    terminateChild(child, signal)
    forceKillTimer = setTimeout(() => {
      terminateChild(child, "SIGKILL")
    }, 12_000)
  }

  const monitorTimer = setInterval(() => void monitorProcessTree(), monitorIntervalMs)

  for (const [signal, handler] of signalHandlers) {
    process.on(signal, handler)
  }

  child.on("error", (error) => {
    process.stderr.write(`Unable to start dev services: ${error.message}\n`)
    void finalize(1)
  })

  child.on("close", (code, signal) => {
    const childExitCode = signal ? (signalExitCodes[signal] ?? 1) : (code ?? 1)
    void finalize(guardExitCode ?? childExitCode)
  })

  async function monitorProcessTree() {
    if (
      child.pid === undefined ||
      child.pid === 0 ||
      monitorRunning ||
      finalizing ||
      forwardedSignal !== undefined ||
      (guardExitCode !== undefined && guardExitCode !== 0)
    ) {
      return
    }

    monitorRunning = true

    try {
      const usage = await inspectProcessTree(child.pid)
      peakRssMb = Math.max(peakRssMb, usage.rssMb)
      peakPostcssWorkers = Math.max(peakPostcssWorkers, usage.postcssWorkers)

      if (usage.rssMb > maxRssMb || usage.postcssWorkers > maxPostcssWorkers) {
        guardExitCode = 1
        process.stderr.write(
          `Dev resource guard stopped the worktree process tree at ${usage.rssMb.toFixed(0)} MB RSS ` +
            `and ${usage.postcssWorkers} PostCSS workers (limits: ${maxRssMb} MB, ${maxPostcssWorkers} workers).\n`
        )
        clearInterval(monitorTimer)
        terminateChild(child, "SIGTERM")
        forceKillTimer = setTimeout(() => {
          terminateChild(child, "SIGKILL")
        }, 2_000)
      }
    } catch (error) {
      if (shouldReportInspectionFailure()) {
        process.stderr.write(`Unable to inspect dev process usage: ${formatError(error)}\n`)
      }
    } finally {
      monitorRunning = false
    }
  }

  function shouldReportInspectionFailure() {
    return forwardedSignal === undefined && guardExitCode === undefined
  }

  /** @param {number} childExitCode */
  async function finalize(childExitCode) {
    if (finalizing) {
      return
    }

    finalizing = true
    clearTimeout(forceKillTimer)
    clearInterval(monitorTimer)

    for (const [signal, handler] of signalHandlers) {
      process.off(signal, handler)
    }

    process.stdout.write(
      `Dev resource peak: ${peakRssMb.toFixed(0)} MB RSS, ${peakPostcssWorkers} PostCSS workers.\n`
    )

    const cleanupExitCode = await runCleanup()
    process.exitCode =
      forwardedSignal !== undefined
        ? signalExitCodes[forwardedSignal]
        : childExitCode === 0
          ? cleanupExitCode
          : childExitCode
  }
}

/** @param {"dev:services" | "dev:services:all"} serviceScript */
function runServiceGroup(serviceScript) {
  const child = spawn("pnpm", ["harness", "exec", "--", "pnpm", serviceScript], {
    env: process.env,
    stdio: "inherit",
  })

  child.on("error", (error) => {
    process.stderr.write(`Unable to start supervised dev services: ${error.message}\n`)
    process.exitCode = 1
  })
  child.on("close", (code, signal) => {
    process.exitCode = signal ? (signalExitCodes[signal] ?? 1) : (code ?? 1)
  })
}

/**
 * @param {number} rootPid
 * @returns {Promise<{ readonly postcssWorkers: number, readonly rssMb: number }>}
 */
function inspectProcessTree(rootPid) {
  return new Promise((resolve, reject) => {
    const ps = spawn("ps", ["-axo", "pid=,ppid=,rss=,command="])
    let output = ""
    let errorOutput = ""

    ps.stdout.on("data", (chunk) => {
      output += String(chunk)
    })
    ps.stderr.on("data", (chunk) => {
      errorOutput += String(chunk)
    })
    ps.on("error", reject)
    ps.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(errorOutput.trim() || `ps exited with code ${code}`))
        return
      }

      resolve(summarizeProcessTree(output, rootPid))
    })
  })
}

/**
 * @param {import("node:child_process").ChildProcess} child
 * @param {NodeJS.Signals} signal
 */
function terminateChild(child, signal) {
  if (child.pid === undefined || child.pid === 0) {
    return
  }

  try {
    if (process.platform === "win32") {
      child.kill(signal)
    } else {
      process.kill(-child.pid, signal)
    }
  } catch {
    // The child may have exited between the signal and this cleanup attempt.
  }
}

/** @returns {Promise<number>} */
function runCleanup() {
  return new Promise((resolve) => {
    const cleanup = spawn("pnpm", ["harness", "cleanup-dev"], {
      env: process.env,
      stdio: "inherit",
    })

    cleanup.on("error", (error) => {
      process.stderr.write(`Unable to run harness dev cleanup: ${error.message}\n`)
      resolve(1)
    })
    cleanup.on("close", (code) => {
      resolve(code ?? 1)
    })
  })
}

/** @param {unknown} error */
function formatError(error) {
  return error instanceof Error ? error.message : String(error)
}
