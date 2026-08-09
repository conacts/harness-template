import {
  closeSync,
  constants,
  fchmodSync,
  fstatSync,
  ftruncateSync,
  mkdirSync,
  openSync,
  writeSync,
} from "node:fs"
import { join } from "node:path"

const privateDirectoryMode = 0o700
const privateFileMode = 0o600

/** @type {Partial<Record<NodeJS.Signals, number>>} */
export const supervisorSignalExitCodes = {
  SIGHUP: 129,
  SIGINT: 130,
  SIGTERM: 143,
}

/** @type {readonly NodeJS.Signals[]} */
export const supportedSupervisorSignals = ["SIGHUP", "SIGINT", "SIGTERM"]

/**
 * @param {string | undefined} value
 * @param {number} fallback
 */
export function parsePositiveInteger(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

/** @param {string} serviceScript */
export function getSupervisorOwnershipRecordName(serviceScript) {
  if (serviceScript === "dev:services") {
    return "dev-supervisor-dev-services.owner"
  }

  if (serviceScript === "dev:services:all") {
    return "dev-supervisor-dev-services-all.owner"
  }

  return null
}

/**
 * @param {string} repoRoot
 * @param {string} serviceScript
 */
export function openSupervisorOwnershipRecord(repoRoot, serviceScript) {
  const recordName = getSupervisorOwnershipRecordName(serviceScript)

  if (recordName === null) {
    throw new Error("unsupported supervised service script")
  }

  const harnessDirectory = join(repoRoot, ".harness")
  const privateDirectory = join(harnessDirectory, "private")
  ensurePrivateDirectory(harnessDirectory)
  ensurePrivateDirectory(privateDirectory)

  const fileDescriptor = openSync(
    join(privateDirectory, recordName),
    constants.O_APPEND |
      constants.O_CREAT |
      constants.O_RDWR |
      constants.O_NONBLOCK |
      constants.O_NOFOLLOW,
    privateFileMode
  )

  try {
    if (!fstatSync(fileDescriptor).isFile()) {
      throw new Error("supervisor ownership record must be a regular file")
    }

    fchmodSync(fileDescriptor, privateFileMode)
    ftruncateSync(fileDescriptor, 0)
    writeSync(fileDescriptor, `${String(process.pid)}\n`)
    return fileDescriptor
  } catch (error) {
    closeSync(fileDescriptor)
    throw error
  }
}

/** @param {string} directoryPath */
function ensurePrivateDirectory(directoryPath) {
  try {
    mkdirSync(directoryPath, { mode: privateDirectoryMode })
  } catch (error) {
    if (readErrorCode(error) !== "EEXIST") {
      throw error
    }
  }

  const fileDescriptor = openSync(
    directoryPath,
    constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW
  )

  try {
    if (!fstatSync(fileDescriptor).isDirectory()) {
      throw new Error("supervisor ownership parent must be a directory")
    }

    fchmodSync(fileDescriptor, privateDirectoryMode)
  } finally {
    closeSync(fileDescriptor)
  }
}

/** @param {unknown} error */
function readErrorCode(error) {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined
  }

  return typeof error.code === "string" ? error.code : undefined
}

/**
 * @param {import("node:child_process").ChildProcess} child
 * @param {Pick<NodeJS.Process, "off" | "on">} [signalSource]
 * @param {boolean} [shouldForwardSignals]
 * @returns {Promise<number>}
 */
export function superviseServiceGroupChild(
  child,
  signalSource = process,
  shouldForwardSignals = process.platform === "win32"
) {
  return new Promise((resolve, reject) => {
    /** @type {NodeJS.Signals | undefined} */
    let forwardedSignal
    const signalHandlers = new Map(
      supportedSupervisorSignals.map((signal) => [
        signal,
        () => {
          forwardedSignal ??= signal

          if (!shouldForwardSignals) {
            return
          }

          try {
            child.kill(signal)
          } catch {
            // The child may have exited between the group signal and this forward.
          }
        },
      ])
    )

    const cleanup = () => {
      for (const [signal, handler] of signalHandlers) {
        signalSource.off(signal, handler)
      }

      child.off("error", onError)
      child.off("close", onClose)
    }
    /** @param {Error} error */
    const onError = (error) => {
      cleanup()
      reject(error)
    }
    /**
     * @param {number | null} code
     * @param {NodeJS.Signals | null} signal
     */
    const onClose = (code, signal) => {
      cleanup()
      const exitSignal = forwardedSignal ?? signal ?? undefined
      resolve(exitSignal ? (supervisorSignalExitCodes[exitSignal] ?? 1) : (code ?? 1))
    }

    for (const [signal, handler] of signalHandlers) {
      signalSource.on(signal, handler)
    }

    child.once("error", onError)
    child.once("close", onClose)
  })
}

/**
 * @param {string} output
 * @param {number} rootPid
 */
export function summarizeProcessTree(output, rootPid) {
  /** @type {Array<{ command: string, parentPid: number, pid: number, rssKb: number }>} */
  const processes = []
  for (const line of output.split("\n")) {
    const match = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/)
    if (
      match?.[1] !== undefined &&
      match[2] !== undefined &&
      match[3] !== undefined &&
      match[4] !== undefined
    ) {
      processes.push({
        command: match[4],
        parentPid: Number(match[2]),
        pid: Number(match[1]),
        rssKb: Number(match[3]),
      })
    }
  }
  const descendantPids = new Set([rootPid])
  let foundDescendant = true

  while (foundDescendant) {
    foundDescendant = false

    for (const processInfo of processes) {
      if (!descendantPids.has(processInfo.pid) && descendantPids.has(processInfo.parentPid)) {
        descendantPids.add(processInfo.pid)
        foundDescendant = true
      }
    }
  }

  let rssKb = 0
  let postcssWorkers = 0

  for (const processInfo of processes) {
    if (!descendantPids.has(processInfo.pid)) {
      continue
    }

    rssKb += processInfo.rssKb

    if (processInfo.command.includes(".next/dev/build/postcss.js")) {
      postcssWorkers += 1
    }
  }

  return { postcssWorkers, rssMb: rssKb / 1_024 }
}
