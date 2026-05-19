import { execFileSync } from "node:child_process"

import { Result, type Result as ResultType } from "better-result"

import { type HarnessContext } from "./context.js"
import { HarnessProcessKillError, type CleanupDevProcessesError } from "./errors.js"
import { HARNESS_SERVICE_KEYS } from "./resources.js"

export type DevProcessMatch = {
  command: string
  pid: number
  port?: number
}

export type CleanupDevProcessesResult = {
  killed: DevProcessMatch[]
}

export type CleanupDevProcessesOperationResult = ResultType<
  CleanupDevProcessesResult,
  CleanupDevProcessesError
>

export function cleanupHarnessDevProcessesResult(
  context: HarnessContext
): CleanupDevProcessesOperationResult {
  const serviceNames = HARNESS_SERVICE_KEYS.map(
    (serviceKey) => context.resources.services[serviceKey].serviceName
  )
  const psOutput = readProcessList()
  const portlessProcesses = findPortlessDevProcesses({
    currentPid: process.pid,
    psOutput,
    repoRoot: context.repoRoot,
    serviceNames,
  })
  const portListenerProcesses = findHarnessPortListenerProcesses({
    currentPid: process.pid,
    listenersByPort: readHarnessPortListeners(
      HARNESS_SERVICE_KEYS.map((serviceKey) => context.resources.services[serviceKey].port)
    ),
    psOutput,
  })
  const processes = uniqueProcessMatches([...portlessProcesses, ...portListenerProcesses])

  for (const processMatch of processes) {
    try {
      process.kill(processMatch.pid, "SIGTERM")
    } catch (error) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? (error as { code?: unknown }).code
          : undefined

      if (code !== "ESRCH") {
        return Result.err(new HarnessProcessKillError({ cause: error, pid: processMatch.pid }))
      }
    }
  }

  prunePortlessState(context.repoRoot)

  return Result.ok({
    killed: processes,
  })
}

export function cleanupHarnessDevProcesses(context: HarnessContext): CleanupDevProcessesResult {
  const result = cleanupHarnessDevProcessesResult(context)

  if (Result.isError(result)) {
    throw result.error
  }

  return result.value
}

export function findHarnessPortListenerProcesses(options: {
  currentPid?: number
  listenersByPort: Map<number, number[]>
  psOutput: string
}): DevProcessMatch[] {
  const commandsByPid = parseProcessCommands(options.psOutput)
  const matches: DevProcessMatch[] = []

  for (const [port, pids] of options.listenersByPort) {
    for (const pid of pids) {
      if (pid === options.currentPid) {
        continue
      }

      matches.push({
        command: commandsByPid.get(pid) ?? `process listening on port ${port}`,
        pid,
        port,
      })
    }
  }

  return matches
}

export function findPortlessDevProcesses(options: {
  currentPid?: number
  psOutput: string
  repoRoot: string
  serviceNames: string[]
}): DevProcessMatch[] {
  return options.psOutput.split("\n").flatMap((line) => {
    const match = line.trim().match(/^(\d+)\s+(.+)$/)

    if (!match?.[1] || !match[2]) {
      return []
    }

    const pid = Number(match[1])
    const command = match[2]

    if (!Number.isInteger(pid) || pid === options.currentPid) {
      return []
    }

    if (!command.includes(options.repoRoot) || !command.includes("portless")) {
      return []
    }

    if (!options.serviceNames.some((serviceName) => command.includes(serviceName))) {
      return []
    }

    return [
      {
        command,
        pid,
      },
    ]
  })
}

function readProcessList(): string {
  try {
    return execFileSync("ps", ["-axo", "pid=,command="], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
  } catch {
    return ""
  }
}

function parseProcessCommands(psOutput: string): Map<number, string> {
  const commandsByPid = new Map<number, string>()

  for (const line of psOutput.split("\n")) {
    const match = line.trim().match(/^(\d+)\s+(.+)$/)

    if (!match?.[1] || !match[2]) {
      continue
    }

    const pid = Number(match[1])

    if (Number.isInteger(pid)) {
      commandsByPid.set(pid, match[2])
    }
  }

  return commandsByPid
}

function readHarnessPortListeners(ports: number[]): Map<number, number[]> {
  return new Map(ports.map((port) => [port, readListeningProcessIds(port)]))
}

function readListeningProcessIds(port: number): number[] {
  try {
    const output = execFileSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-Fp"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })

    return output
      .split("\n")
      .flatMap((line) => (line.startsWith("p") ? [Number(line.slice(1))] : []))
      .filter((pid) => Number.isInteger(pid))
  } catch {
    return []
  }
}

function uniqueProcessMatches(processes: DevProcessMatch[]): DevProcessMatch[] {
  const matchesByPid = new Map<number, DevProcessMatch>()

  for (const processMatch of processes) {
    matchesByPid.set(processMatch.pid, {
      ...matchesByPid.get(processMatch.pid),
      ...processMatch,
    })
  }

  return [...matchesByPid.values()]
}

function prunePortlessState(repoRoot: string): void {
  try {
    execFileSync("pnpm", ["exec", "portless", "prune"], {
      cwd: repoRoot,
      stdio: ["ignore", "ignore", "ignore"],
    })
  } catch {
    // Cleanup should still kill known local processes when portless is unavailable.
  }
}
