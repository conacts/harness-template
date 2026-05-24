import { Effect } from "effect"

import { type HarnessContext } from "./context.js"
import { HarnessProcess, type HarnessProcessService, provideHarnessPlatform } from "./platform.js"
import { HARNESS_SERVICE_KEYS } from "./resources.js"

export type DevProcessMatch = {
  command: string
  pid: number
  port?: number
}

export const cleanupHarnessDevProcessesEffect = Effect.fn("harness.cleanup.devProcesses")(
  function* (context: HarnessContext) {
    return yield* provideHarnessPlatform(cleanupHarnessDevProcessesProgram(context))
  }
)

const cleanupHarnessDevProcessesProgram = Effect.fn("harness.cleanup.devProcesses.program")(
  function* (context: HarnessContext) {
    const processService = yield* HarnessProcess
    const serviceNames = HARNESS_SERVICE_KEYS.map(
      (serviceKey) => context.resources.services[serviceKey].serviceName
    )
    const psOutput = yield* processService.readProcessList().pipe(Effect.option)
    const processList = psOutput._tag === "Some" ? psOutput.value : ""
    const portlessProcesses = findPortlessDevProcesses({
      currentPid: process.pid,
      psOutput: processList,
      repoRoot: context.repoRoot,
      serviceNames,
    })
    const portListenerProcesses = findHarnessPortListenerProcesses({
      currentPid: process.pid,
      listenersByPort: yield* readHarnessPortListenersEffect(
        processService,
        HARNESS_SERVICE_KEYS.map((serviceKey) => context.resources.services[serviceKey].port)
      ),
      psOutput: processList,
      repoRoot: context.repoRoot,
    })
    const processes = uniqueProcessMatches([...portlessProcesses, ...portListenerProcesses])

    for (const processMatch of processes) {
      yield* processService.kill(processMatch.pid)
    }

    yield* prunePortlessStateEffect(processService, context.repoRoot)

    return {
      killed: processes,
    }
  }
)

export function findHarnessPortListenerProcesses(options: {
  currentPid?: number
  listenersByPort: Map<number, number[]>
  psOutput: string
  repoRoot: string
}): DevProcessMatch[] {
  const commandsByPid = parseProcessCommands(options.psOutput)
  const matches: DevProcessMatch[] = []

  for (const [port, pids] of options.listenersByPort) {
    for (const pid of pids) {
      if (pid === options.currentPid) {
        continue
      }

      const command = commandsByPid.get(pid)

      if (!command || !isRepoOwnedHarnessServiceCommand(command, options.repoRoot)) {
        continue
      }

      matches.push({
        command,
        pid,
        port,
      })
    }
  }

  return matches
}

function isRepoOwnedHarnessServiceCommand(command: string, repoRoot: string): boolean {
  return (
    command.includes(repoRoot) &&
    HARNESS_SERVICE_COMMAND_MARKERS.some((marker) => command.includes(marker))
  )
}

const HARNESS_SERVICE_COMMAND_MARKERS = [
  ".output/server/index.mjs",
  "drizzle-kit studio",
  "email dev",
  "flue dev",
  "next dev",
  "nitro dev",
]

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

function readHarnessPortListenersEffect(
  process: HarnessProcessService,
  ports: number[]
): Effect.Effect<Map<number, number[]>> {
  return Effect.all(
    ports.map((port) =>
      readListeningProcessIdsEffect(process, port).pipe(Effect.map((pids) => [port, pids] as const))
    )
  ).pipe(Effect.map((entries) => new Map(entries)))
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

function readListeningProcessIdsEffect(
  process: HarnessProcessService,
  port: number
): Effect.Effect<number[]> {
  return Effect.gen(function* () {
    const pids = yield* process.readListeningProcessIds(port).pipe(Effect.option)

    return pids._tag === "Some" ? [...pids.value] : []
  })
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

function prunePortlessStateEffect(
  process: HarnessProcessService,
  repoRoot: string
): Effect.Effect<void> {
  return process
    .execFileText({
      args: ["exec", "portless", "prune"],
      command: "pnpm",
      cwd: repoRoot,
      stdio: ["ignore", "ignore", "ignore"],
    })
    .pipe(
      Effect.matchEffect({
        // Cleanup should still kill known local processes when portless is unavailable.
        onFailure: () => Effect.void,
        onSuccess: () => Effect.void,
      })
    )
}
