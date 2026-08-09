import path from "node:path"

import { Effect } from "effect"

import type { HarnessContext } from "./context.js"
import {
  HarnessFileSystem,
  HarnessProcess,
  type HarnessProcessGroup,
  type HarnessProcessService,
  provideHarnessPlatform,
} from "./platform.js"
import { HARNESS_SERVICE_KEYS } from "./resources.js"
import { slugify } from "./workspace.js"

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
    const fileSystem = yield* HarnessFileSystem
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
        getHarnessDevCleanupPorts(context)
      ),
      psOutput: processList,
      repoRoot: context.repoRoot,
    })
    const processes = uniqueProcessMatches([...portlessProcesses, ...portListenerProcesses])
    const currentProcessGroup = yield* processService
      .readProcessGroup(process.pid)
      .pipe(Effect.option)
    const processGroupsByPid = new Map<number, HarnessProcessGroup>()
    const supervisorOwnershipRecords = getSupervisorOwnershipRecordPaths(context.repoRoot)
    const recordedSupervisorGroups: HarnessProcessGroup[] = []

    for (const recordPath of supervisorOwnershipRecords) {
      const contents = yield* fileSystem
        .readText(recordPath, { operation: "Reading dev supervisor ownership" })
        .pipe(Effect.option)
      const ownerPid = contents._tag === "Some" ? parseSupervisorOwnerPid(contents.value) : null

      if (ownerPid === null) {
        continue
      }

      const processGroup = yield* processService
        .readProcessGroup(ownerPid, supervisorOwnershipRecords)
        .pipe(Effect.option)

      if (
        processGroup._tag === "Some" &&
        processGroup.value.id === ownerPid &&
        isOwnedSupervisorGroup(processGroup.value, context.repoRoot)
      ) {
        recordedSupervisorGroups.push(processGroup.value)
      }
    }

    for (const processMatch of processes) {
      const processGroup = yield* processService
        .readProcessGroup(processMatch.pid, supervisorOwnershipRecords)
        .pipe(Effect.option)

      if (processGroup._tag === "Some") {
        processGroupsByPid.set(processMatch.pid, processGroup.value)
      }
    }

    for (const target of selectDevProcessKillTargets({
      currentProcessGroupId:
        currentProcessGroup._tag === "Some" ? currentProcessGroup.value.id : undefined,
      processGroupsByPid,
      processes,
      recordedSupervisorGroups,
      repoRoot: context.repoRoot,
    })) {
      yield* processService.kill(target)
    }

    yield* prunePortlessStateEffect(
      processService,
      context.repoRoot,
      context.resources.portlessStateDir
    )
    yield* removeStaleProjectPortlessAliasesEffect(context).pipe(
      Effect.matchEffect({
        onFailure: () => Effect.void,
        onSuccess: () => Effect.void,
      })
    )

    return {
      killed: processes,
    }
  }
)

export function selectDevProcessKillTargets(options: {
  currentProcessGroupId?: number
  processGroupsByPid: ReadonlyMap<number, HarnessProcessGroup>
  processes: readonly DevProcessMatch[]
  recordedSupervisorGroups?: readonly HarnessProcessGroup[]
  repoRoot: string
}): number[] {
  const targets = new Set<number>()

  for (const processGroup of options.recordedSupervisorGroups ?? []) {
    if (
      processGroup.id !== options.currentProcessGroupId &&
      isOwnedSupervisorGroup(processGroup, options.repoRoot)
    ) {
      targets.add(-processGroup.id)
    }
  }

  for (const processMatch of options.processes) {
    const processGroup = options.processGroupsByPid.get(processMatch.pid)
    targets.add(
      processGroup !== undefined &&
        processGroup.id !== options.currentProcessGroupId &&
        isOwnedSupervisorGroup(processGroup, options.repoRoot)
        ? -processGroup.id
        : processMatch.pid
    )
  }

  return [...targets]
}

function parseSupervisorOwnerPid(value: string): number | null {
  const normalized = value.trim()
  if (!/^\d+$/.test(normalized)) {
    return null
  }
  const pid = Number(normalized)
  return Number.isSafeInteger(pid) && pid > 0 ? pid : null
}

function isOwnedSupervisorGroup(processGroup: HarnessProcessGroup, repoRoot: string): boolean {
  const supervisorPath = path.join(repoRoot, "scripts", "dev-supervisor.mjs")
  const argv = processGroup.leaderArgv

  const exactArgv =
    argv?.length === 4 &&
    argv[0] === process.execPath &&
    argv[1] === supervisorPath &&
    argv[2] === "service-group" &&
    (argv[3] === "dev:services" || argv[3] === "dev:services:all")

  return (
    exactArgv ||
    getSupervisorOwnershipRecordPaths(repoRoot).some((recordPath) =>
      processGroup.leaderOpenFiles.includes(recordPath)
    )
  )
}

function getSupervisorOwnershipRecordPaths(repoRoot: string): readonly string[] {
  const privateDirectory = path.join(repoRoot, ".harness", "private")
  return [
    path.join(privateDirectory, "dev-supervisor-dev-services.owner"),
    path.join(privateDirectory, "dev-supervisor-dev-services-all.owner"),
  ]
}

export function getHarnessDevCleanupPorts(context: {
  resources: {
    portlessProxyPort: number
    services: Record<(typeof HARNESS_SERVICE_KEYS)[number], { port: number }>
    studioBridgePort: number
  }
}): number[] {
  return [
    ...new Set([
      ...HARNESS_SERVICE_KEYS.map((serviceKey) => context.resources.services[serviceKey].port),
      context.resources.portlessProxyPort,
      context.resources.studioBridgePort,
    ]),
  ]
}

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

      if (
        command === undefined ||
        command.length === 0 ||
        !isRepoOwnedHarnessServiceCommand(command, options.repoRoot)
      ) {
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
    (HARNESS_SERVICE_COMMAND_MARKERS.some((marker) => command.includes(marker)) ||
      isPortlessProxyCommand(command))
  )
}

function isPortlessProxyCommand(command: string): boolean {
  return command.includes("portless") && /\bproxy\s+start\b/.test(command)
}

const HARNESS_SERVICE_COMMAND_MARKERS = [
  ".output/server/index.mjs",
  "apps/studio/dev-server.mjs",
  "drizzle-kit/bin.cjs studio",
  "drizzle-kit studio",
  "email dev",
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

    if (
      match?.[1] === undefined ||
      match[1].length === 0 ||
      match[2] === undefined ||
      match[2].length === 0
    ) {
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

export function findStaleProjectPortlessAliases(options: {
  hostnameSuffixes: string[]
  projectName: string
  routesJson: string
  serviceHosts: string[]
  servicePorts: number[]
}): string[] {
  const routes = parsePortlessRouteRecords(options.routesJson)
  const projectLabel = slugify(options.projectName)
  const serviceHosts = new Set(options.serviceHosts)
  const servicePorts = new Set(options.servicePorts)
  const aliases = new Set<string>()

  for (const route of routes) {
    if (route.pid !== 0 || !servicePorts.has(route.port) || serviceHosts.has(route.hostname)) {
      continue
    }

    const aliasName = stripHostnameSuffix(route.hostname, options.hostnameSuffixes)

    if (
      aliasName !== undefined &&
      aliasName.length > 0 &&
      isLegacyProjectAlias(aliasName, projectLabel)
    ) {
      aliases.add(aliasName)
    }
  }

  return [...aliases]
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

    if (
      match?.[1] === undefined ||
      match[1].length === 0 ||
      match[2] === undefined ||
      match[2].length === 0
    ) {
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
  processService: HarnessProcessService,
  repoRoot: string,
  stateDir: string
): Effect.Effect<void> {
  return processService
    .execFileText({
      args: ["exec", "portless", "prune"],
      command: "pnpm",
      cwd: repoRoot,
      env: {
        ...process.env,
        PORTLESS_STATE_DIR: stateDir,
      },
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

const removeStaleProjectPortlessAliasesEffect = Effect.fn(
  "harness.cleanup.removeStaleProjectPortlessAliases"
)(function* (context: HarnessContext) {
  const fs = yield* HarnessFileSystem
  const processService = yield* HarnessProcess
  const stateDir = context.resources.portlessStateDir
  const routesPath = path.join(stateDir, "routes.json")
  const exists = yield* fs.exists(routesPath)

  if (!exists) {
    return
  }

  const routesJson = yield* fs
    .readText(routesPath, { operation: "Reading portless routes for dev cleanup" })
    .pipe(Effect.option)

  if (routesJson._tag === "None") {
    return
  }

  const services = HARNESS_SERVICE_KEYS.map((serviceKey) => context.resources.services[serviceKey])
  const aliases = findStaleProjectPortlessAliases({
    hostnameSuffixes: [
      ...new Set(services.map((service) => service.host.slice(service.serviceName.length + 1))),
    ],
    projectName: context.config.projectName,
    routesJson: routesJson.value,
    serviceHosts: services.map((service) => service.host),
    servicePorts: services.map((service) => service.port),
  })

  for (const alias of aliases) {
    yield* processService
      .execFileText({
        args: ["exec", "portless", "alias", "--remove", alias],
        command: "pnpm",
        cwd: context.repoRoot,
        env: {
          ...process.env,
          PORTLESS_STATE_DIR: stateDir,
        },
        stdio: ["ignore", "ignore", "ignore"],
      })
      .pipe(
        Effect.matchEffect({
          onFailure: () => Effect.void,
          onSuccess: () => Effect.void,
        })
      )
  }
})

type PortlessRouteRecord = {
  hostname: string
  pid: number
  port: number
}

function parsePortlessRouteRecords(routesJson: string): PortlessRouteRecord[] {
  try {
    const parsed: unknown = JSON.parse(routesJson)

    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed.flatMap((record) => {
      if (!isPortlessRouteRecord(record)) {
        return []
      }

      return [record]
    })
  } catch {
    return []
  }
}

function isPortlessRouteRecord(record: unknown): record is PortlessRouteRecord {
  return (
    isUnknownRecord(record) &&
    typeof record.hostname === "string" &&
    typeof record.pid === "number" &&
    typeof record.port === "number"
  )
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function stripHostnameSuffix(hostname: string, suffixes: string[]): string | undefined {
  for (const suffix of suffixes) {
    const normalizedSuffix = suffix.startsWith(".") ? suffix : `.${suffix}`

    if (hostname.endsWith(normalizedSuffix)) {
      return hostname.slice(0, -normalizedSuffix.length)
    }
  }

  return undefined
}

function isLegacyProjectAlias(aliasName: string, projectLabel: string): boolean {
  return new RegExp(`^${escapeRegExp(projectLabel)}-[a-f0-9]{6,12}$`).test(aliasName)
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}
