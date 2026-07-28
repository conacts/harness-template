import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import {
  createRegistrySourceGraphEffect,
  loadRegistrySourceInputsEffect,
  type RegistryItemId,
  type RegistryItemNode,
  type RegistryPackClosure,
  type RegistrySourceGraphReport,
  type RegistrySourceInputs,
  type RegistryWorkspaceManifestInput,
} from "../packages/harness/src/registry-source-graph/index.js"
import { Effect, Schema } from "effect"

import {
  readDistributionPolicyEffect,
  readSourceProvenanceEffect,
  SOURCE_PROVENANCE_SCHEMA_VERSION,
  type DistributionPolicyDocument,
} from "../packages/harness/src/distribution-policy/index.js"
import {
  assertCleanInstallTargets as assertCleanInstallTargetsSync,
  assertExactInstallDiff as assertExactInstallDiffSync,
  assertFixtureSnapshotUnchanged as assertFixtureSnapshotUnchangedSync,
  assertInstalledSourcesMatchClaims as assertInstalledSourcesMatchClaimsSync,
  copyWorkspaceSource,
  createFixtureExpectations,
  normalizeInstallTarget,
  readFixtureSnapshot,
  readTaskFixtureSnapshot,
  type FixtureExpectations,
  type SnapshotEntry,
} from "./registry-fixture-support.js"

type JsonObject = Record<string, unknown>

type PackFixtureContext = {
  readonly atomicItems: readonly RegistryItemNode[]
  readonly claims: readonly {
    readonly itemId: RegistryItemId
    readonly itemName: string
    readonly sourcePath: string
    readonly targetPath: string
  }[]
  readonly closureItemIds: ReadonlySet<RegistryItemId>
  readonly consumerPrerequisites: readonly RegistryWorkspaceManifestInput[]
  readonly itemById: ReadonlyMap<RegistryItemId, RegistryItemNode>
  readonly pack: RegistryPackClosure
  readonly packages: readonly RegistryWorkspaceManifestInput[]
}

class RegistryFixtureError extends Schema.TaggedErrorClass<RegistryFixtureError>()(
  "RegistryFixtureError",
  {
    cause: Schema.Defect,
    message: Schema.String.check(Schema.isNonEmpty()),
    operation: Schema.String.check(Schema.isNonEmpty()),
  }
) {
  constructor(args: {
    readonly cause?: unknown
    readonly message: string
    readonly operation: string
  }) {
    super({
      cause: args.cause ?? null,
      message: args.message,
      operation: args.operation,
    })
  }
}

const repoRoot = path.resolve(import.meta.dirname, "..")
const fixtureTemplate = path.join(repoRoot, "scripts", "fixtures", "registry-consumer")
const fixtureChecks = [
  "graph",
  "build-once",
  "pack-dependencies",
  "collision-preflight",
  "install-isolation",
  "source-integrity",
  "install",
  "workspace",
  "architecture",
  "typecheck",
  "build",
  "unit",
  "post-task-workspace",
  "post-task-architecture",
  "post-task-fixture-integrity",
  "post-task-source-integrity",
  "provenance",
] as const

const main = Effect.fn("registry.fixture.check")(function* () {
  const [graph, inputs, distributionPolicy] = yield* Effect.all([
    createRegistrySourceGraphEffect({ root: repoRoot }),
    loadRegistrySourceInputsEffect({ root: repoRoot }),
    readDistributionPolicyEffect(repoRoot),
  ])

  if (graph.findings.length > 0) {
    const codes = [...new Set(graph.findings.map((finding) => finding.code))].sort(compareText)
    return yield* failFixture(
      "Validating registry source graph",
      `Registry source graph has ${graph.findings.length} finding(s): ${codes.join(", ")}.`
    )
  }

  const packs = graph.packs
    .filter((pack) => pack.qualification === "qualified")
    .sort((left, right) => compareText(left.itemName, right.itemName))

  if (packs.length === 0) {
    return yield* failFixture(
      "Selecting qualified registry packs",
      "The registry source graph contains no qualified packs."
    )
  }

  return yield* Effect.scoped(
    Effect.gen(function* () {
      const buildRoot = yield* makeTemporaryDirectory("harness-registry-build-")
      const registryOutput = path.join(buildRoot, "registry")

      yield* runCommand("Building the source registry once", [
        "exec",
        "shadcn",
        "build",
        "--cwd",
        repoRoot,
        "--output",
        registryOutput,
      ])

      const packResults = yield* Effect.forEach(
        packs,
        (pack) =>
          checkQualifiedPack({
            distributionPolicy,
            graph,
            inputs,
            pack,
            registryOutput,
          }),
        { concurrency: 1 }
      )
      const result = {
        checks: fixtureChecks,
        ok: true,
        packs: packResults,
        schemaVersion: 1,
      } as const

      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    })
  )
})

const checkQualifiedPack = Effect.fn("registry.fixture.checkPack")(function* (options: {
  readonly distributionPolicy: DistributionPolicyDocument
  readonly graph: RegistrySourceGraphReport
  readonly inputs: RegistrySourceInputs
  readonly pack: RegistryPackClosure
  readonly registryOutput: string
}) {
  const context = yield* derivePackFixtureContext(options.graph, options.inputs, options.pack)
  const localPackPath = yield* localizeBuiltPack(options.registryOutput, options.graph, context)

  return yield* Effect.scoped(
    Effect.gen(function* () {
      const fixtureRoot = yield* makeTemporaryDirectory(
        `harness-registry-${options.pack.itemName}-`
      )
      const expectations = yield* runOperation("Creating registry fixture expectations", () =>
        createFixtureExpectations({
          installedTargets: context.claims.map((claim) => claim.targetPath),
          packages: context.packages,
          repoRoot,
        })
      )

      yield* prepareFixture(fixtureRoot, context.consumerPrerequisites, expectations)
      yield* assertCleanInstallTargets(fixtureRoot, expectations.installedTargets)
      const beforeInstall = yield* snapshotFixture(fixtureRoot)

      yield* runCommand(
        `Installing ${options.pack.itemName}`,
        ["exec", "shadcn", "add", "--yes", "--cwd", fixtureRoot, localPackPath],
        repoRoot
      )

      const afterInstall = yield* snapshotFixture(fixtureRoot)
      yield* assertExactInstallDiff(beforeInstall, afterInstall, expectations.installedTargets)
      yield* assertInstalledSourcesMatchClaims(fixtureRoot, context)
      yield* runCommand(
        `Installing ${options.pack.itemName} fixture dependencies`,
        ["install", "--ignore-scripts", "--no-frozen-lockfile"],
        fixtureRoot
      )
      yield* runCommand(
        `Checking ${options.pack.itemName} fixture workspaces`,
        ["workspace:check"],
        fixtureRoot
      )
      yield* runCommand(
        `Checking ${options.pack.itemName} fixture architecture`,
        ["architecture:check"],
        fixtureRoot
      )
      const beforePackageTasks = yield* snapshotTaskFixture(fixtureRoot, context)

      yield* runCommand(`Typechecking ${options.pack.itemName}`, ["typecheck"], fixtureRoot)
      yield* runCommand(`Building ${options.pack.itemName}`, ["build"], fixtureRoot)
      yield* runCommand(`Testing ${options.pack.itemName}`, ["test:unit"], fixtureRoot)
      yield* runCommand(
        `Rechecking ${options.pack.itemName} fixture workspaces`,
        ["workspace:check"],
        fixtureRoot
      )
      yield* runCommand(
        `Rechecking ${options.pack.itemName} fixture architecture`,
        ["architecture:check"],
        fixtureRoot
      )
      const afterPackageTasks = yield* snapshotTaskFixture(fixtureRoot, context)
      yield* assertFixtureSnapshotUnchanged(beforePackageTasks, afterPackageTasks)
      yield* assertInstalledSourcesMatchClaims(fixtureRoot, context)
      yield* assertInstalledProvenance(fixtureRoot, options.distributionPolicy, context)

      return {
        atomicItems: context.atomicItems.map((item) => item.name),
        consumerPrerequisites: context.consumerPrerequisites.map(
          (workspace) => workspace.packageName
        ),
        installedTargets: expectations.installedTargets.length,
        name: options.pack.itemName,
      }
    })
  )
})

const derivePackFixtureContext = Effect.fn("registry.fixture.derivePackContext")(function* (
  graph: RegistrySourceGraphReport,
  inputs: RegistrySourceInputs,
  pack: RegistryPackClosure
) {
  const itemById = new Map(graph.nodes.items.map((item) => [item.id, item]))
  const closureItemIds = new Set<RegistryItemId>([pack.itemId, ...pack.transitiveItemIds])
  const closureItems = yield* Effect.forEach(
    [...closureItemIds],
    (itemId) => requireMapValue(itemById, itemId, "Resolving registry pack item"),
    { concurrency: 1 }
  )
  const atomicItems = closureItems
    .filter((item) => item.itemKind === "atomic")
    .sort((left, right) => compareText(left.name, right.name))
  const workspaceNodeById = new Map(
    graph.nodes.workspaces.map((workspace) => [workspace.id, workspace])
  )
  const inputWorkspaceByPath = new Map(
    inputs.workspaces.map((workspace) => [workspace.workspacePath, workspace])
  )
  const packageWorkspaceIds = uniqueSorted([
    ...pack.workspaceIds,
    ...pack.consumerPrerequisiteWorkspaceIds,
  ])
  const packages = yield* Effect.forEach(
    packageWorkspaceIds,
    (workspaceId) =>
      Effect.gen(function* () {
        const workspaceNode = yield* requireMapValue(
          workspaceNodeById,
          workspaceId,
          "Resolving registry fixture workspace"
        )
        return yield* requireMapValue(
          inputWorkspaceByPath,
          workspaceNode.workspacePath,
          "Resolving registry fixture package input"
        )
      }),
    { concurrency: 1 }
  )
  const prerequisiteIds = new Set(pack.consumerPrerequisiteWorkspaceIds)
  const consumerPrerequisites = packages
    .filter((workspace) => {
      const node = graph.nodes.workspaces.find(
        (candidate) => candidate.workspacePath === workspace.workspacePath
      )
      return node !== undefined && prerequisiteIds.has(node.id)
    })
    .sort((left, right) => compareText(left.packageName, right.packageName))
  const claims = graph.fileClaims
    .filter((claim) => closureItemIds.has(claim.itemId))
    .map((claim) => ({
      itemId: claim.itemId,
      itemName: claim.itemName,
      sourcePath: claim.sourcePath,
      targetPath: normalizeInstallTarget(claim.targetPath),
    }))
    .sort((left, right) =>
      compareText(`${left.targetPath}:${left.itemName}`, `${right.targetPath}:${right.itemName}`)
    )

  if (claims.length === 0) {
    return yield* failFixture(
      "Deriving registry pack file claims",
      `${pack.itemName} has no graph-owned file claims.`
    )
  }

  return {
    atomicItems,
    claims,
    closureItemIds,
    consumerPrerequisites,
    itemById,
    pack,
    packages: packages.sort((left, right) => compareText(left.packageName, right.packageName)),
  } satisfies PackFixtureContext
})

const localizeBuiltPack = Effect.fn("registry.fixture.localizeBuiltPack")(function* (
  registryOutput: string,
  graph: RegistrySourceGraphReport,
  context: PackFixtureContext
) {
  return yield* runOperation("Localizing built registry dependencies", () => {
    const dependencyEdges = graph.edges.filter((edge) => edge.kind === "registry-dependency")
    const localizedPathById = new Map(
      [...context.closureItemIds].map((itemId) => {
        const item = context.itemById.get(itemId)

        if (item === undefined) {
          throw new Error(`Registry closure item is missing: ${itemId}.`)
        }

        return [
          itemId,
          path.join(registryOutput, `${context.pack.itemName}--${item.name}.local.json`),
        ]
      })
    )
    const visiting = new Set<RegistryItemId>()
    const written = new Set<RegistryItemId>()

    const localize = (itemId: RegistryItemId): void => {
      if (written.has(itemId)) {
        return
      }
      if (visiting.has(itemId)) {
        throw new Error(`Registry dependency cycle reached ${itemId}.`)
      }

      const item = context.itemById.get(itemId)
      const localizedPath = localizedPathById.get(itemId)

      if (item === undefined || localizedPath === undefined) {
        throw new Error(`Registry closure item cannot be localized: ${itemId}.`)
      }

      visiting.add(itemId)
      const built = readBuiltRegistryItem(registryOutput, item.name)
      const outgoingEdges = dependencyEdges
        .filter((edge) => edge.from === itemId)
        .sort((left, right) => compareText(left.address, right.address))
      const edgeByAddress = new Map(outgoingEdges.map((edge) => [edge.address, edge]))
      const actualDependencies = readStringArrayProperty(built, "registryDependencies", item.name)

      if (
        JSON.stringify([...actualDependencies].sort(compareText)) !==
        JSON.stringify(outgoingEdges.map((edge) => edge.address).sort(compareText))
      ) {
        throw new Error(`${item.name} built registry dependencies do not match the source graph.`)
      }

      assertBuiltTargetsMatchGraph(built, itemId, item.name, context)

      const localizedDependencies = actualDependencies.map((address) => {
        const edge = edgeByAddress.get(address)

        if (edge === undefined || !context.closureItemIds.has(edge.to)) {
          throw new Error(`${item.name} has a dependency outside ${context.pack.itemName}.`)
        }

        localize(edge.to)
        const dependencyPath = localizedPathById.get(edge.to)

        if (dependencyPath === undefined) {
          throw new Error(`${item.name} dependency path is missing for ${edge.to}.`)
        }
        return dependencyPath
      })
      const localized =
        "registryDependencies" in built || localizedDependencies.length > 0
          ? { ...built, registryDependencies: localizedDependencies }
          : built

      fs.writeFileSync(localizedPath, `${JSON.stringify(localized, null, 2)}\n`)
      visiting.delete(itemId)
      written.add(itemId)
    }

    localize(context.pack.itemId)

    if (written.size !== context.closureItemIds.size) {
      const missing = [...context.closureItemIds]
        .filter((itemId) => !written.has(itemId))
        .sort(compareText)
      throw new Error(
        `${context.pack.itemName} has unreachable closure items: ${missing.join(", ")}.`
      )
    }

    const localPackPath = localizedPathById.get(context.pack.itemId)

    if (localPackPath === undefined) {
      throw new Error(`${context.pack.itemName} localized pack path is missing.`)
    }
    return localPackPath
  })
})

const prepareFixture = Effect.fn("registry.fixture.prepare")(function* (
  fixtureRoot: string,
  prerequisites: readonly RegistryWorkspaceManifestInput[],
  expectations: FixtureExpectations
) {
  yield* runOperation("Preparing the registry consumer fixture", () => {
    fs.cpSync(fixtureTemplate, fixtureRoot, { recursive: true })

    for (const workspace of prerequisites) {
      copyWorkspaceSource({ fixtureRoot, repoRoot, workspace })
    }

    fs.writeFileSync(
      path.join(fixtureRoot, "registry-fixture-expectations.json"),
      `${JSON.stringify(expectations, null, 2)}\n`,
      { flag: "wx" }
    )
  })
})

const assertCleanInstallTargets = Effect.fn("registry.fixture.assertCleanTargets")(function* (
  fixtureRoot: string,
  targets: readonly string[]
) {
  yield* runOperation("Preflighting registry target collisions", () => {
    const snapshot = readFixtureSnapshot(fixtureRoot)
    assertCleanInstallTargetsSync(snapshot, targets)
  })
})

const snapshotFixture = Effect.fn("registry.fixture.snapshot")(function* (fixtureRoot: string) {
  return yield* runOperation("Snapshotting the registry fixture", () =>
    readFixtureSnapshot(fixtureRoot)
  )
})

const snapshotTaskFixture = Effect.fn("registry.fixture.snapshotTaskTree")(function* (
  fixtureRoot: string,
  context: PackFixtureContext
) {
  const ignoredPaths = uniqueSorted([
    ".turbo",
    ...context.packages.flatMap((workspace) => [
      `${workspace.workspacePath}/.turbo`,
      `${workspace.workspacePath}/dist`,
      `${workspace.workspacePath}/node_modules/.vite`,
      `${workspace.workspacePath}/node_modules/.vite-temp`,
    ]),
  ])

  return yield* runOperation("Snapshotting the registry fixture around package tasks", () =>
    readTaskFixtureSnapshot(fixtureRoot, ignoredPaths)
  )
})

const assertExactInstallDiff = Effect.fn("registry.fixture.assertExactInstallDiff")(function* (
  before: ReadonlyMap<string, SnapshotEntry>,
  after: ReadonlyMap<string, SnapshotEntry>,
  targets: readonly string[]
) {
  yield* runOperation("Validating exact registry install additions", () => {
    assertExactInstallDiffSync(before, after, targets)
  })
})

const assertFixtureSnapshotUnchanged = Effect.fn("registry.fixture.assertTaskTreeUnchanged")(
  function* (
    before: ReadonlyMap<string, SnapshotEntry>,
    after: ReadonlyMap<string, SnapshotEntry>
  ) {
    yield* runOperation("Validating post-task registry fixture integrity", () => {
      assertFixtureSnapshotUnchangedSync(before, after)
    })
  }
)

const assertInstalledSourcesMatchClaims = Effect.fn(
  "registry.fixture.assertInstalledSourcesMatchClaims"
)(function* (fixtureRoot: string, context: PackFixtureContext) {
  yield* runOperation("Validating installed registry source integrity", () => {
    assertInstalledSourcesMatchClaimsSync({
      claims: context.claims,
      fixtureRoot,
      repoRoot,
    })
  })
})

const assertInstalledProvenance = Effect.fn("registry.fixture.assertInstalledProvenance")(
  function* (fixtureRoot: string, policy: DistributionPolicyDocument, context: PackFixtureContext) {
    const closureItems = yield* Effect.forEach(
      [...context.closureItemIds],
      (itemId) =>
        requireMapValue(context.itemById, itemId, "Selecting installed source provenance"),
      { concurrency: 1 }
    )
    const expectedNames = new Set(closureItems.map((item) => item.name))
    const records = policy.registryItems.filter((item) => expectedNames.has(item.itemName))

    if (records.length !== expectedNames.size) {
      return yield* failFixture(
        "Selecting installed source provenance",
        `${context.pack.itemName} does not have exactly one provenance record per closure item.`
      )
    }

    yield* Effect.forEach(
      records,
      (item) =>
        readSourceProvenanceEffect(path.join(fixtureRoot, item.installedPath)).pipe(
          Effect.flatMap((provenance) => {
            const expected = {
              catalogVersion: policy.catalogVersion,
              itemName: item.itemName,
              license: policy.license,
              releaseTag: policy.releaseTag,
              repository: policy.repository,
              schemaVersion: SOURCE_PROVENANCE_SCHEMA_VERSION,
            }

            return JSON.stringify(provenance) === JSON.stringify(expected)
              ? Effect.void
              : failFixture(
                  "Validating installed source provenance",
                  `${item.installedPath} does not match distribution.json.`
                )
          }),
          Effect.mapError((cause) =>
            cause instanceof RegistryFixtureError
              ? cause
              : makeFixtureError("Reading installed source provenance", cause)
          )
        ),
      { concurrency: 4 }
    )
  }
)

function readBuiltRegistryItem(registryOutput: string, itemName: string): JsonObject {
  const filePath = path.join(registryOutput, `${itemName}.json`)
  const parsed: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"))

  if (
    !isJsonObject(parsed) ||
    parsed.name !== itemName ||
    parsed.type !== "registry:item" ||
    !Array.isArray(parsed.files) ||
    !parsed.files.every(isJsonObject)
  ) {
    throw new Error(`Built registry item is invalid: ${itemName}.`)
  }
  return parsed
}

function readStringArrayProperty(
  object: JsonObject,
  property: string,
  itemName: string
): readonly string[] {
  const value = object[property]

  if (value === undefined) {
    return []
  }
  if (!Array.isArray(value) || !value.every((entry) => typeof entry === "string")) {
    throw new Error(`${itemName}.${property} must be an array of strings.`)
  }
  return value
}

function assertBuiltTargetsMatchGraph(
  built: JsonObject,
  itemId: RegistryItemId,
  itemName: string,
  context: PackFixtureContext
): void {
  const builtFiles = built.files

  if (!Array.isArray(builtFiles) || !builtFiles.every(isJsonObject)) {
    throw new Error(`${itemName} built files are invalid.`)
  }

  const actualTargets = builtFiles.map((file) => {
    if (typeof file.target !== "string") {
      throw new Error(`${itemName} built file target is invalid.`)
    }
    return normalizeInstallTarget(file.target)
  })
  const expectedTargets = context.claims
    .filter((claim) => claim.itemId === itemId)
    .map((claim) => claim.targetPath)
  const actual = uniqueSorted(actualTargets)
  const expected = uniqueSorted(expectedTargets)

  if (
    actual.length !== actualTargets.length ||
    expected.length !== expectedTargets.length ||
    JSON.stringify(actual) !== JSON.stringify(expected)
  ) {
    throw new Error(`${itemName} built file targets do not match the source graph.`)
  }
}

function uniqueSorted<A extends string>(values: readonly A[]): A[] {
  return [...new Set(values)].sort(compareText)
}

function isJsonObject(input: unknown): input is JsonObject {
  return typeof input === "object" && input !== null && !Array.isArray(input)
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

function requireMapValue<K, V>(
  map: ReadonlyMap<K, V>,
  key: K,
  operation: string
): Effect.Effect<V, RegistryFixtureError> {
  const value = map.get(key)
  return value === undefined
    ? failFixture(operation, `Required registry graph value is missing: ${String(key)}.`)
    : Effect.succeed(value)
}

const makeTemporaryDirectory = (prefix: string) =>
  Effect.acquireRelease(
    runOperation("Creating a disposable registry directory", () =>
      fs.mkdtempSync(path.join(os.tmpdir(), prefix))
    ),
    (directory) =>
      runOperation("Removing a disposable registry directory", () => {
        fs.rmSync(directory, { force: true, recursive: true })
      }).pipe(Effect.orDie)
  )

const runCommand = Effect.fn("registry.fixture.command")(function* (
  operation: string,
  args: readonly string[],
  cwd: string = repoRoot
) {
  yield* runOperation(operation, () => {
    execFileSync("pnpm", [...args], {
      cwd,
      stdio: "inherit",
    })
  })
})

function runOperation<A>(operation: string, run: () => A): Effect.Effect<A, RegistryFixtureError> {
  return Effect.try({
    try: run,
    catch: (cause) => makeFixtureError(operation, cause),
  })
}

function failFixture(
  operation: string,
  message: string
): Effect.Effect<never, RegistryFixtureError> {
  return Effect.fail(
    new RegistryFixtureError({
      message,
      operation,
    })
  )
}

function makeFixtureError(operation: string, cause: unknown): RegistryFixtureError {
  return new RegistryFixtureError({
    cause,
    message: `${operation} failed: ${cause instanceof Error ? cause.message : String(cause)}`,
    operation,
  })
}

void Effect.runPromise(main()).catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
