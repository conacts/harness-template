import fs from "node:fs"
import path from "node:path"

import {
  isForbiddenRegistrySourcePath,
  isGeneratedRegistrySourcePath,
  isSafeRegistryRelativePath,
  loadRegistrySourceInputsEffect,
  type RegistryClassificationInput,
  type RegistryManifestInput,
  type RegistrySourceEntryInput,
  type RegistryWorkspaceManifestInput,
} from "../packages/harness/src/registry-source-graph/index.js"
import { Effect, Schema } from "effect"

type JsonObject = Record<string, unknown>

type RegistryFile = {
  readonly path: string
  readonly target: string
  readonly type: "registry:file"
}

type RegistrySyncItemResult = {
  readonly fileCount: number
  readonly itemName: string
  readonly manifestPath: string
  readonly status: "changed" | "current"
}

type RegistrySyncResult = {
  readonly checked: boolean
  readonly items: readonly RegistrySyncItemResult[]
  readonly ok: boolean
  readonly schemaVersion: 1
}

type RegistryAtomicOwner = {
  readonly classification: RegistryClassificationInput
  readonly itemName: string
  readonly manifest: RegistryManifestInput
  readonly workspace: RegistryWorkspaceManifestInput
}

class RegistryManifestSyncError extends Schema.TaggedErrorClass<RegistryManifestSyncError>()(
  "RegistryManifestSyncError",
  {
    cause: Schema.Defect,
    filePath: Schema.NullOr(Schema.String),
    message: Schema.String.check(Schema.isNonEmpty()),
    operation: Schema.String.check(Schema.isNonEmpty()),
  }
) {
  constructor(args: {
    readonly cause?: unknown
    readonly filePath?: string | null
    readonly message: string
    readonly operation: string
  }) {
    super({
      cause: args.cause ?? null,
      filePath: args.filePath ?? null,
      message: args.message,
      operation: args.operation,
    })
  }
}

const repoRoot = path.resolve(import.meta.dirname, "..")
const args = process.argv.slice(2).filter((arg) => arg !== "--")
const checkOnly = args.includes("--check")

const main = Effect.fn("registry.manifests.sync")(function* () {
  const unknownArgs = args.filter((arg) => arg !== "--check")

  if (unknownArgs.length > 0) {
    return yield* failSync({
      message: `Unknown registry sync option: ${unknownArgs.join(", ")}`,
      operation: "Parsing registry sync options",
    })
  }

  const inputs = yield* loadRegistrySourceInputsEffect({ root: repoRoot })
  const owners = yield* discoverAtomicOwners(inputs)
  const items = yield* Effect.forEach(owners, (owner) => syncRegistryManifest(owner, checkOnly), {
    concurrency: 1,
  })
  const result: RegistrySyncResult = {
    checked: checkOnly,
    items,
    ok: items.every((item) => item.status === "current"),
    schemaVersion: 1,
  }

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)

  if (!result.ok) {
    process.exitCode = 1
  }
})

const discoverAtomicOwners = Effect.fn("registry.manifests.discoverOwners")(function* (inputs: {
  readonly classifications: readonly RegistryClassificationInput[]
  readonly manifests: readonly RegistryManifestInput[]
  readonly rootManifestPath: "registry.json"
  readonly workspaces: readonly RegistryWorkspaceManifestInput[]
}) {
  const rootManifests = inputs.manifests.filter(
    (manifest) => manifest.manifestPath === inputs.rootManifestPath
  )

  if (rootManifests.length !== 1) {
    return yield* failSync({
      filePath: inputs.rootManifestPath,
      message: "The registry source loader must return exactly one root registry manifest.",
      operation: "Discovering registry manifests",
    })
  }

  const rootManifest = rootManifests[0]

  if (rootManifest === undefined) {
    return yield* failSync({
      filePath: inputs.rootManifestPath,
      message: "The registry source loader did not return the root registry manifest.",
      operation: "Discovering registry manifests",
    })
  }

  const includedManifestPaths = new Set(rootManifest.includePaths)
  const workspaceByPath = new Map(
    inputs.workspaces.map((workspace) => [workspace.workspacePath, workspace])
  )
  const owners: RegistryAtomicOwner[] = []

  for (const classification of inputs.classifications) {
    if (!classification.registryEligible || classification.registryItemName === undefined) {
      continue
    }

    const matchingManifests = inputs.manifests.filter(
      (manifest) =>
        includedManifestPaths.has(manifest.manifestPath) &&
        path.posix.dirname(manifest.manifestPath) === classification.workspacePath &&
        manifest.items.some((item) => item.name === classification.registryItemName)
    )

    if (matchingManifests.length === 0) {
      continue
    }

    if (matchingManifests.length !== 1) {
      return yield* failSync({
        filePath: classification.workspacePath,
        message: `${classification.registryItemName} must have exactly one root-included package manifest.`,
        operation: "Discovering registry manifest ownership",
      })
    }

    const manifest = matchingManifests[0]
    const workspace = workspaceByPath.get(classification.workspacePath)

    if (manifest === undefined || workspace === undefined) {
      return yield* failSync({
        filePath: classification.workspacePath,
        message: `${classification.registryItemName} has no matching workspace package manifest.`,
        operation: "Discovering registry manifest ownership",
      })
    }

    owners.push({
      classification,
      itemName: classification.registryItemName,
      manifest,
      workspace,
    })
  }

  const includedPackageManifests = inputs.manifests.filter(
    (manifest) =>
      includedManifestPaths.has(manifest.manifestPath) &&
      manifest.manifestPath.startsWith("packages/")
  )
  const ownedManifestPaths = new Set(owners.map((owner) => owner.manifest.manifestPath))
  const unownedManifestPaths = includedPackageManifests
    .map((manifest) => manifest.manifestPath)
    .filter((manifestPath) => !ownedManifestPaths.has(manifestPath))
    .sort(compareText)

  if (unownedManifestPaths.length > 0) {
    return yield* failSync({
      filePath: unownedManifestPaths[0],
      message: `Root-included package manifests require one matching registry classification owner: ${unownedManifestPaths.join(", ")}.`,
      operation: "Discovering registry manifest ownership",
    })
  }

  return owners.sort((left, right) => compareText(left.itemName, right.itemName))
})

const syncRegistryManifest = Effect.fn("registry.manifests.syncItem")(function* (
  owner: RegistryAtomicOwner,
  check: boolean
) {
  const manifestPath = yield* normalizeRepositoryPath(owner.manifest.manifestPath)
  const sourceFiles = yield* buildSourceFileInventory(owner)
  const { document, item, items } = yield* readRegistryDocument(manifestPath, owner.itemName)
  const expectedFiles = sourceFiles.map(
    (relativePath): RegistryFile => ({
      path: relativePath,
      target: `~/${owner.workspace.workspacePath}/${relativePath}`,
      type: "registry:file",
    })
  )
  const current = registryFilesAreCurrent(item.files, expectedFiles)

  if (!current && !check) {
    const nextItems = items.map((candidate) =>
      candidate === item ? { ...candidate, files: expectedFiles } : candidate
    )
    const nextDocument: JsonObject = {
      ...document,
      items: nextItems,
    }

    yield* trySyncOperation("Writing registry manifest", manifestPath, () => {
      fs.writeFileSync(
        path.join(repoRoot, manifestPath),
        `${JSON.stringify(nextDocument, null, 2)}\n`
      )
    })
  }

  return {
    fileCount: sourceFiles.length,
    itemName: owner.itemName,
    manifestPath,
    status: current || !check ? "current" : "changed",
  } satisfies RegistrySyncItemResult
})

const buildSourceFileInventory = Effect.fn("registry.manifests.buildSourceInventory")(function* (
  owner: RegistryAtomicOwner
) {
  const workspacePath = yield* normalizeRepositoryPath(owner.workspace.workspacePath)
  yield* assertSafeWorkspaceTree(workspacePath)
  const relativePaths = yield* Effect.forEach(
    owner.workspace.sourceEntries,
    (entry) => validateSourceEntry(entry, workspacePath),
    { concurrency: 1 }
  )

  return relativePaths.sort(compareText)
})

const validateSourceEntry = Effect.fn("registry.manifests.validateSourceEntry")(function* (
  entry: RegistrySourceEntryInput,
  workspacePath: string
) {
  const sourcePath = yield* normalizeRepositoryPath(entry.path)
  const sourcePrefix = `${workspacePath}/`

  if (!sourcePath.startsWith(sourcePrefix)) {
    return yield* failSync({
      filePath: sourcePath,
      message: "A registry source entry is outside its classified workspace owner.",
      operation: "Validating registry source containment",
    })
  }

  const relativePath = sourcePath.slice(sourcePrefix.length)

  if (entry.kind !== "file") {
    return yield* failSync({
      filePath: sourcePath,
      message: "Registry package source must not contain symbolic links.",
      operation: "Validating registry source kind",
    })
  }

  if (isForbiddenRegistrySourcePath(relativePath)) {
    return yield* failSync({
      filePath: sourcePath,
      message:
        "Registry package source contains a forbidden environment, credential, runtime, or untracked-risk path.",
      operation: "Validating registry source safety",
    })
  }

  yield* assertRegularContainedFile(sourcePath)

  return relativePath
})

const readRegistryDocument = Effect.fn("registry.manifests.readDocument")(function* (
  manifestPath: string,
  itemName: string
) {
  const input = yield* trySyncOperation("Reading registry manifest", manifestPath, () => {
    const source = fs.readFileSync(path.join(repoRoot, manifestPath), "utf8")
    const parsed: unknown = JSON.parse(source)
    return parsed
  })

  if (!isJsonObject(input)) {
    return yield* failSync({
      filePath: manifestPath,
      message: "Registry manifest must be a JSON object.",
      operation: "Decoding registry manifest",
    })
  }

  const rawItems = input.items

  if (!Array.isArray(rawItems) || !rawItems.every(isJsonObject)) {
    return yield* failSync({
      filePath: manifestPath,
      message: "Registry manifest items must be an array of JSON objects.",
      operation: "Decoding registry manifest",
    })
  }

  const matchingItems = rawItems.filter((candidate) => candidate.name === itemName)
  const item = matchingItems[0]

  if (rawItems.length !== 1 || matchingItems.length !== 1 || item === undefined) {
    return yield* failSync({
      filePath: manifestPath,
      message: `${manifestPath} must declare exactly ${itemName}.`,
      operation: "Validating registry manifest ownership",
    })
  }

  if (item.type !== "registry:item") {
    return yield* failSync({
      filePath: manifestPath,
      message: `${manifestPath} must declare ${itemName} as registry:item.`,
      operation: "Validating registry manifest item type",
    })
  }

  return {
    document: input,
    item,
    items: rawItems,
  }
})

const assertRegularContainedFile = Effect.fn("registry.manifests.assertRegularFile")(function* (
  sourcePath: string
) {
  yield* trySyncOperation("Inspecting registry source entry", sourcePath, () => {
    const segments = sourcePath.split("/")
    let currentPath = repoRoot

    for (const segment of segments) {
      currentPath = path.join(currentPath, segment)
      const stat = fs.lstatSync(currentPath)

      if (stat.isSymbolicLink()) {
        throw new Error("symbolic links are forbidden")
      }
    }

    const sourceStat = fs.lstatSync(path.join(repoRoot, sourcePath))

    if (!sourceStat.isFile()) {
      throw new Error("source entry is not a regular file")
    }
  })
})

const assertSafeWorkspaceTree = Effect.fn("registry.manifests.assertSafeWorkspaceTree")(function* (
  workspacePath: string
) {
  yield* trySyncOperation("Inspecting registry source tree", workspacePath, () => {
    const visit = (relativeDirectory: string): void => {
      const entries = fs.readdirSync(path.join(repoRoot, relativeDirectory), {
        withFileTypes: true,
      })

      for (const entry of entries) {
        const relativePath = `${relativeDirectory}/${entry.name}`
        const workspaceRelativePath = relativePath.slice(workspacePath.length + 1)

        if (
          isGeneratedRegistrySourcePath(workspaceRelativePath) ||
          relativePath === `${workspacePath}/registry.json`
        ) {
          continue
        }
        if (entry.isSymbolicLink() || isForbiddenRegistrySourcePath(workspaceRelativePath)) {
          throw new Error(`forbidden registry source path: ${relativePath}`)
        }
        if (entry.isDirectory()) {
          visit(relativePath)
        } else if (!entry.isFile()) {
          throw new Error(`non-regular registry source path: ${relativePath}`)
        }
      }
    }

    visit(workspacePath)
  })
})

function normalizeRepositoryPath(input: string) {
  if (!isSafeRegistryRelativePath(input)) {
    return failSync({
      filePath: input,
      message: "Registry source paths must be normalized repository-relative paths.",
      operation: "Normalizing registry source path",
    })
  }

  return Effect.succeed(input)
}

function isJsonObject(input: unknown): input is JsonObject {
  return typeof input === "object" && input !== null && !Array.isArray(input)
}

function registryFilesAreCurrent(input: unknown, expected: readonly RegistryFile[]): boolean {
  return (
    Array.isArray(input) &&
    input.length === expected.length &&
    input.every((candidate, index) => {
      const expectedFile = expected[index]

      return (
        expectedFile !== undefined &&
        isJsonObject(candidate) &&
        Object.keys(candidate).sort(compareText).join(",") === "path,target,type" &&
        candidate.path === expectedFile.path &&
        candidate.target === expectedFile.target &&
        candidate.type === expectedFile.type
      )
    })
  )
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

function trySyncOperation<A>(
  operation: string,
  filePath: string,
  run: () => A
): Effect.Effect<A, RegistryManifestSyncError> {
  return Effect.try({
    try: run,
    catch: (cause) =>
      new RegistryManifestSyncError({
        cause,
        filePath,
        message: `${operation} failed for ${filePath}: ${
          cause instanceof Error ? cause.message : String(cause)
        }`,
        operation,
      }),
  })
}

function failSync(input: {
  readonly cause?: unknown
  readonly filePath?: string | null
  readonly message: string
  readonly operation: string
}) {
  return Effect.fail(new RegistryManifestSyncError(input))
}

void Effect.runPromise(main()).catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
