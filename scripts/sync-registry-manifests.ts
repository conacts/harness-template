import fs from "node:fs"
import path from "node:path"

import { Data, Effect, Schema } from "effect"

import { registryItems, type RegistryItemDefinition } from "./registry-items.js"

type RegistrySyncResult = {
  readonly checked: boolean
  readonly items: readonly {
    readonly fileCount: number
    readonly itemName: string
    readonly status: "changed" | "current"
  }[]
  readonly ok: boolean
}

class RegistryManifestSyncError extends Data.TaggedError("RegistryManifestSyncError")<{
  readonly cause: unknown
  readonly message: string
  readonly operation: string
}> {}

const RegistryFile = Schema.Struct({
  path: Schema.String,
  type: Schema.String,
  target: Schema.String,
})
const RegistryItem = Schema.Struct({
  name: Schema.String,
  type: Schema.String,
  title: Schema.String,
  description: Schema.String,
  files: Schema.Array(RegistryFile),
  docs: Schema.String,
})
const RegistryDocument = Schema.Struct({
  $schema: Schema.String,
  items: Schema.Array(RegistryItem),
})

type RegistryDocument = Schema.Schema.Type<typeof RegistryDocument>
type RegistryFile = Schema.Schema.Type<typeof RegistryFile>

const repoRoot = path.resolve(import.meta.dirname, "..")
const ignoredNames = new Set([".turbo", "coverage", "dist", "node_modules", "registry.json"])
const check = process.argv.slice(2).includes("--check")

const main = Effect.fn("registry.manifests.sync")(function* () {
  const items = yield* Effect.forEach(registryItems, (item) => syncRegistryManifest(item, check), {
    concurrency: 1,
  })
  const result: RegistrySyncResult = {
    checked: check,
    items,
    ok: items.every((item) => item.status === "current"),
  }

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)

  if (!result.ok) {
    process.exitCode = 1
  }
})

const syncRegistryManifest = Effect.fn("registry.manifests.syncItem")(function* (
  definition: RegistryItemDefinition,
  checkOnly: boolean
) {
  const sourceRoot = path.join(repoRoot, definition.packageDirectory)
  const manifestPath = path.join(repoRoot, definition.manifestPath)
  const sourceFiles = yield* readRelativeFiles(sourceRoot)
  const document = yield* readRegistryDocument(manifestPath)
  const item = yield* requireSingleRegistryItem(document, definition, manifestPath)
  const expectedFiles = sourceFiles.map(
    (relativePath): RegistryFile => ({
      path: relativePath,
      type: "registry:file",
      target: `~/${definition.packageDirectory}/${relativePath}`,
    })
  )
  const current = JSON.stringify(item.files) === JSON.stringify(expectedFiles)

  if (!current && !checkOnly) {
    const nextDocument: RegistryDocument = {
      ...document,
      items: [{ ...item, files: expectedFiles }],
    }

    yield* tryManifestOperation(`Writing registry manifest ${definition.manifestPath}`, () => {
      fs.writeFileSync(manifestPath, `${JSON.stringify(nextDocument, null, 2)}\n`)
    })
  }

  const status: "changed" | "current" = current || !checkOnly ? "current" : "changed"

  return {
    fileCount: sourceFiles.length,
    itemName: definition.itemName,
    status,
  }
})

const readRegistryDocument = Effect.fn("registry.manifests.readDocument")(function* (
  manifestPath: string
) {
  const input = yield* tryManifestOperation(`Reading registry manifest ${manifestPath}`, () => {
    const source = fs.readFileSync(manifestPath, "utf8")
    const parsed: unknown = JSON.parse(source)
    return parsed
  })

  return yield* Schema.decodeUnknownEffect(RegistryDocument)(input).pipe(
    Effect.mapError(
      (cause) =>
        new RegistryManifestSyncError({
          cause,
          message: `Registry manifest is invalid: ${manifestPath}: ${cause.message}`,
          operation: "Decoding registry manifest",
        })
    )
  )
})

function requireSingleRegistryItem(
  document: RegistryDocument,
  definition: RegistryItemDefinition,
  manifestPath: string
) {
  if (document.items.length !== 1) {
    return Effect.fail(
      new RegistryManifestSyncError({
        cause: { actualItems: document.items.map((candidate) => candidate.name) },
        message: `${definition.manifestPath} must declare exactly ${definition.itemName}.`,
        operation: "Validating registry manifest ownership",
      })
    )
  }

  const item = document.items[0]

  if (item.name !== definition.itemName) {
    return Effect.fail(
      new RegistryManifestSyncError({
        cause: { actualItems: document.items.map((candidate) => candidate.name) },
        message: `${definition.manifestPath} must declare exactly ${definition.itemName}.`,
        operation: "Validating registry manifest ownership",
      })
    )
  }

  if (item.type !== "registry:item") {
    return Effect.fail(
      new RegistryManifestSyncError({
        cause: { actualType: item.type },
        message: `${manifestPath} must declare ${definition.itemName} as registry:item.`,
        operation: "Validating registry manifest item type",
      })
    )
  }

  return Effect.succeed(item)
}

const readRelativeFiles = Effect.fn("registry.manifests.readFiles")(function* (root: string) {
  return yield* tryManifestOperation(`Reading registry source tree ${root}`, () => {
    if (!fs.existsSync(root)) {
      throw new Error(`Registry source directory is missing: ${root}`)
    }

    return readFilesRecursively(root)
  })
})

function readFilesRecursively(root: string, current = root): string[] {
  return fs
    .readdirSync(current, { withFileTypes: true })
    .filter((entry) => !ignoredNames.has(entry.name))
    .flatMap((entry) => {
      const entryPath = path.join(current, entry.name)

      if (entry.isDirectory()) {
        return readFilesRecursively(root, entryPath)
      }

      if (!entry.isFile()) {
        return []
      }

      return [path.relative(root, entryPath).split(path.sep).join("/")]
    })
    .sort()
}

function tryManifestOperation<A>(
  operation: string,
  run: () => A
): Effect.Effect<A, RegistryManifestSyncError> {
  return Effect.try({
    try: run,
    catch: (cause) =>
      new RegistryManifestSyncError({
        cause,
        message: `${operation} failed: ${cause instanceof Error ? cause.message : String(cause)}`,
        operation,
      }),
  })
}

void Effect.runPromise(main()).catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
