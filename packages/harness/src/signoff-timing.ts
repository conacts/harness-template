import { appendFileSync, existsSync, realpathSync } from "node:fs"
import path from "node:path"

import { makePrivateDirectorySync, repairPrivateFileSync } from "./platform-private-files.js"

const SIGNOFF_TIMING_LOG_NAME = "signoff-timing.jsonl"

export type SignoffTimingPhaseName =
  | "preflight"
  | "checks"
  | "repository-readback"
  | "publish"
  | "status-readback"

export type SignoffTimingRecord = {
  readonly schemaVersion: 1
  readonly kind: "signoff-timing"
  readonly recordedAt: string
  readonly commit: string
  readonly status: "failure" | "success"
  readonly totalMs: number
  readonly phases: readonly {
    readonly name: SignoffTimingPhaseName
    readonly status: "failure" | "success"
    readonly durationMs: number
  }[]
}

export type SignoffTimingDependencies = {
  readonly now?: () => number
  readonly recordedAt?: () => string
  readonly write?: (record: SignoffTimingRecord) => void
}

type SignoffTimingResult = {
  readonly commit: string | null
  readonly ok: boolean
}

export function createSignoffTimingSession(
  cwd: string,
  dependencies: SignoffTimingDependencies = {}
) {
  const now = dependencies.now ?? (() => performance.now())
  const recordedAt = dependencies.recordedAt ?? (() => new Date().toISOString())
  const write = dependencies.write
  let outputCwd = findRepositoryRoot(cwd)
  const startedAt = now()
  let phaseStartedAt = startedAt
  let activePhase: SignoffTimingPhaseName = "preflight"
  const phases: Array<{
    readonly name: SignoffTimingPhaseName
    readonly status: "failure" | "success"
    readonly durationMs: number
  }> = []

  function transition(nextPhase: SignoffTimingPhaseName): void {
    const transitionedAt = now()
    phases.push({
      name: activePhase,
      status: "success",
      durationMs: elapsedMilliseconds(phaseStartedAt, transitionedAt),
    })
    activePhase = nextPhase
    phaseStartedAt = transitionedAt
  }

  function finish(result: SignoffTimingResult): void {
    const finishedAt = now()
    phases.push({
      name: activePhase,
      status: result.ok ? "success" : "failure",
      durationMs: elapsedMilliseconds(phaseStartedAt, finishedAt),
    })

    const record = {
      schemaVersion: 1,
      kind: "signoff-timing",
      recordedAt: recordedAt(),
      commit: result.commit ?? "unknown",
      status: result.ok ? "success" : "failure",
      totalMs: elapsedMilliseconds(startedAt, finishedAt),
      phases,
    } satisfies SignoffTimingRecord

    try {
      const writer = write ?? (outputCwd === null ? null : createSignoffTimingWriter(outputCwd))
      writer?.(record)
    } catch {
      process.stderr.write("Could not record the local signoff timing summary.\n")
    }
  }

  function setOutputCwd(nextCwd: string): void {
    outputCwd = nextCwd
  }

  return { finish, setOutputCwd, transition }
}

function findRepositoryRoot(cwd: string): string | null {
  let currentDirectory: string

  try {
    currentDirectory = realpathSync(cwd)
  } catch {
    return null
  }

  for (;;) {
    if (existsSync(path.join(currentDirectory, ".git"))) {
      return currentDirectory
    }

    const parentDirectory = path.dirname(currentDirectory)
    if (parentDirectory === currentDirectory) {
      return null
    }
    currentDirectory = parentDirectory
  }
}

function createSignoffTimingWriter(cwd: string) {
  const stateDirectory = path.join(cwd, ".harness")
  const logDirectory = path.join(stateDirectory, "logs")
  const logPath = path.join(logDirectory, SIGNOFF_TIMING_LOG_NAME)

  return (record: SignoffTimingRecord): void => {
    makePrivateDirectorySync(stateDirectory, cwd)
    makePrivateDirectorySync(logDirectory, stateDirectory)
    if (existsSync(logPath)) {
      repairPrivateFileSync(logPath)
    }
    appendFileSync(logPath, `${JSON.stringify(record)}\n`, {
      encoding: "utf8",
      mode: 0o600,
    })
    repairPrivateFileSync(logPath)
  }
}

function elapsedMilliseconds(startedAt: number, finishedAt: number): number {
  return Math.max(0, Math.round(finishedAt - startedAt))
}
