import { execFileSync } from "node:child_process"

import { type HarnessContext } from "./context.js"

export type DevProcessMatch = {
  command: string
  pid: number
}

export type CleanupDevProcessesResult = {
  killed: DevProcessMatch[]
}

export function cleanupHarnessDevProcesses(
  context: HarnessContext
): CleanupDevProcessesResult {
  const serviceNames = [
    context.resources.apiServiceName,
    context.resources.appServiceName,
    context.resources.emailServiceName,
    context.resources.studioServiceName,
  ]
  const processes = findPortlessDevProcesses({
    currentPid: process.pid,
    psOutput: readProcessList(),
    repoRoot: context.repoRoot,
    serviceNames,
  })

  for (const processMatch of processes) {
    try {
      process.kill(processMatch.pid, "SIGTERM")
    } catch (error) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? (error as { code?: unknown }).code
          : undefined

      if (code !== "ESRCH") {
        throw error
      }
    }
  }

  return {
    killed: processes,
  }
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

    if (
      !options.serviceNames.some((serviceName) => command.includes(serviceName))
    ) {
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
