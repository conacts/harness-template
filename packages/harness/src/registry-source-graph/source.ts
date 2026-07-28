import { lstat, readdir, readFile } from "node:fs/promises"
import { isBuiltin } from "node:module"
import path from "node:path"

import { Effect, Schema } from "effect"
import ts from "typescript"

import { createRepositoryInvariantReportEffect } from "../repository-invariants/report.js"
import {
  isForbiddenRegistryImportSpecifier,
  isGeneratedRegistrySourcePath,
  isSafeRegistryRelativePath,
  normalizeRegistryRelativePath,
} from "./safety.js"
import { compareCodeUnits, REGISTRY_ITEM_NAME_PATTERN } from "./utils.js"
import {
  type JsonValue,
  type RegistryCandidatePolicyInput,
  type RegistryClassificationInput,
  type RegistryDistributionInput,
  type RegistryFileKind,
  type RegistryItemDefinition,
  type RegistryManifestInput,
  type RegistryProvenanceInput,
  RegistrySourceGraphError,
  type RegistrySourceInputs,
  type RegistryWorkspaceDependencyInput,
  type RegistryWorkspaceManifestInput,
} from "./schema.js"

const nonEmptyString = Schema.String.check(Schema.isNonEmpty())
const registryItemNameString = Schema.String.check(Schema.isPattern(REGISTRY_ITEM_NAME_PATTERN))
const workspacePathString = nonEmptyString.check(Schema.isPattern(/^(apps|packages)\/[a-z0-9-]+$/))
const stringRecord = Schema.Record(Schema.String, Schema.String)
const jsonPrimitiveSchema = Schema.Union([
  Schema.Boolean,
  Schema.Number,
  Schema.String,
  Schema.Null,
])
const jsonValueSchema: Schema.Codec<JsonValue> = Schema.suspend(() =>
  Schema.Union([
    jsonPrimitiveSchema,
    Schema.Array(jsonValueSchema),
    Schema.Record(Schema.String, jsonValueSchema),
  ])
)

const RegistryFileDocument = Schema.Struct({
  content: Schema.optionalKey(Schema.String),
  path: nonEmptyString,
  target: Schema.optionalKey(nonEmptyString),
  type: nonEmptyString,
})

const RegistryItemDocument = Schema.Struct({
  author: Schema.optionalKey(nonEmptyString),
  categories: Schema.optionalKey(Schema.Array(nonEmptyString)),
  css: Schema.optionalKey(jsonValueSchema),
  cssVars: Schema.optionalKey(jsonValueSchema),
  dependencies: Schema.optionalKey(Schema.Array(nonEmptyString)),
  description: Schema.optionalKey(nonEmptyString),
  devDependencies: Schema.optionalKey(Schema.Array(nonEmptyString)),
  docs: Schema.optionalKey(Schema.String),
  envVars: Schema.optionalKey(stringRecord),
  extends: Schema.optionalKey(nonEmptyString),
  files: Schema.optionalKey(Schema.Array(RegistryFileDocument)),
  meta: Schema.optionalKey(jsonValueSchema),
  name: registryItemNameString,
  registryDependencies: Schema.optionalKey(Schema.Array(nonEmptyString)),
  tailwind: Schema.optionalKey(jsonValueSchema),
  title: Schema.optionalKey(nonEmptyString),
  type: nonEmptyString,
})

const RegistryManifestDocument = Schema.Struct({
  $schema: Schema.optionalKey(nonEmptyString),
  homepage: Schema.optionalKey(nonEmptyString),
  include: Schema.optionalKey(Schema.Array(nonEmptyString)),
  items: Schema.optionalKey(Schema.Array(RegistryItemDocument)),
  name: Schema.optionalKey(nonEmptyString),
})

const WorkspacePackageDocument = Schema.Struct({
  dependencies: Schema.optionalKey(stringRecord),
  devDependencies: Schema.optionalKey(stringRecord),
  name: nonEmptyString,
  optionalDependencies: Schema.optionalKey(stringRecord),
  peerDependencies: Schema.optionalKey(stringRecord),
  scripts: Schema.optionalKey(stringRecord),
})

const ClassifiedWorkspaceDocument = Schema.Struct({
  classificationStatus: Schema.Literal("classified"),
  distributionRole: nonEmptyString,
  implementationKind: nonEmptyString,
  installationStatus: nonEmptyString,
  intentionallyAbsentSurfaces: Schema.optionalKey(Schema.Array(nonEmptyString)),
  maturity: nonEmptyString,
  registry: Schema.Struct({
    eligible: Schema.Boolean,
    itemName: Schema.optionalKey(registryItemNameString),
  }),
  requiredSurfaces: Schema.optionalKey(Schema.Array(nonEmptyString)),
  workspace: workspacePathString,
})

const ExcludedWorkspaceDocument = Schema.Struct({
  classificationStatus: Schema.Literal("excluded"),
  reason: nonEmptyString,
  workspace: workspacePathString,
})

const ClassificationDocument = Schema.Struct({
  schemaVersion: Schema.Literal(1),
  workspaces: Schema.Array(Schema.Union([ClassifiedWorkspaceDocument, ExcludedWorkspaceDocument])),
})

const DistributionDocument = Schema.Struct({
  catalogVersion: nonEmptyString,
  license: nonEmptyString,
  registryItems: Schema.Array(
    Schema.Struct({
      installedPath: nonEmptyString,
      itemName: registryItemNameString,
      sourcePath: nonEmptyString,
    })
  ),
  releaseTag: nonEmptyString,
  repository: nonEmptyString,
  schemaVersion: Schema.Number,
})

const CandidatePolicyDocument = Schema.Struct({
  candidates: Schema.Array(
    Schema.Struct({
      issue: Schema.optionalKey(nonEmptyString),
      itemName: registryItemNameString,
      qualification: Schema.Literals(["deferred", "reference-only"]),
      reason: nonEmptyString,
    })
  ),
  defaultQualification: Schema.Literal("reference-only"),
  schemaVersion: Schema.Literal(1),
})

const ProvenanceDocument = Schema.Struct({
  catalogVersion: nonEmptyString,
  itemName: registryItemNameString,
  license: nonEmptyString,
  releaseTag: nonEmptyString,
  repository: nonEmptyString,
  schemaVersion: Schema.Number,
})

type RegistryManifestDocument = typeof RegistryManifestDocument.Type
type WorkspacePackageDocument = typeof WorkspacePackageDocument.Type

export interface LoadRegistrySourceInputsOptions {
  readonly root: string
}

const ignoredWorkspaceEntryNames = new Set(["registry.json"])

export const loadRegistrySourceInputsEffect = Effect.fn("harness.registrySourceGraph.loadInputs")(
  function* (options: LoadRegistrySourceInputsOptions) {
    const root = path.resolve(options.root)
    const manifests = yield* readRegistryManifestsEffect(root)
    const classificationDocument = yield* readJsonDocumentEffect(
      root,
      "repository.classification.json",
      ClassificationDocument
    )
    const distributionDocument = yield* readJsonDocumentEffect(
      root,
      "distribution.json",
      DistributionDocument
    )
    const candidateDocument = yield* readJsonDocumentEffect(
      root,
      "registry/candidates.json",
      CandidatePolicyDocument
    )
    const invariantReport = yield* createRepositoryInvariantReportEffect({ root }).pipe(
      Effect.mapError(
        () =>
          new RegistrySourceGraphError({
            cause: new Error("Repository surface evidence derivation failed."),
            code: "REGISTRY_SOURCE_SCHEMA_DECODE_FAILED",
            filePath: "repository.classification.json",
            message: "Could not derive canonical repository surface evidence.",
          })
      )
    )
    const surfaceEvidenceByWorkspace = new Map(
      invariantReport.workspaces.map((workspace) => [
        workspace.workspace,
        Object.entries(workspace.derived.surfaces).map(([name, surface]) => ({
          evidencePaths: surface.evidence.map((evidencePath) =>
            normalizeEvidencePath(workspace.workspace, evidencePath)
          ),
          name,
          status: surface.status,
        })),
      ])
    )
    const workspaces = yield* discoverWorkspaceManifestsEffect(root, surfaceEvidenceByWorkspace)
    const provenances = yield* Effect.forEach(
      distributionDocument.registryItems,
      (item) =>
        isSafeRegistryRelativePath(item.sourcePath)
          ? readProvenanceEffect(root, item.sourcePath).pipe(Effect.map((value) => [value]))
          : Effect.succeed([]),
      { concurrency: 8 }
    ).pipe(Effect.map((groups) => groups.flat()))

    const classifications: RegistryClassificationInput[] = classificationDocument.workspaces.map(
      (workspace) =>
        workspace.classificationStatus === "classified"
          ? {
              classificationStatus: workspace.classificationStatus,
              distributionRole: workspace.distributionRole,
              implementationKind: workspace.implementationKind,
              installationStatus: workspace.installationStatus,
              intentionallyAbsentSurfaces: [...(workspace.intentionallyAbsentSurfaces ?? [])],
              maturity: workspace.maturity,
              registryEligible: workspace.registry.eligible,
              ...(workspace.registry.itemName === undefined
                ? {}
                : { registryItemName: workspace.registry.itemName }),
              requiredSurfaces: [...(workspace.requiredSurfaces ?? [])],
              workspacePath: workspace.workspace,
            }
          : {
              classificationStatus: workspace.classificationStatus,
              intentionallyAbsentSurfaces: [],
              registryEligible: false,
              requiredSurfaces: [],
              workspacePath: workspace.workspace,
            }
    )
    const distribution: RegistryDistributionInput = {
      catalogVersion: distributionDocument.catalogVersion,
      license: distributionDocument.license,
      registryItems: distributionDocument.registryItems.map((item) => ({
        installedPath: item.installedPath,
        itemName: item.itemName,
        sourcePath: item.sourcePath,
      })),
      releaseTag: distributionDocument.releaseTag,
      repository: distributionDocument.repository,
      schemaVersion: distributionDocument.schemaVersion,
    }
    const candidates: RegistryCandidatePolicyInput = {
      candidates: candidateDocument.candidates.map((candidate) => ({ ...candidate })),
      defaultQualification: candidateDocument.defaultQualification,
      schemaVersion: candidateDocument.schemaVersion,
    }

    return {
      candidates,
      classifications,
      distribution,
      manifests,
      provenances,
      rootManifestPath: "registry.json",
      workspaces,
    } satisfies RegistrySourceInputs
  }
)

const readRegistryManifestsEffect = Effect.fn("harness.registrySourceGraph.readRegistryManifests")(
  function* (root: string) {
    const manifests = new Map<string, RegistryManifestInput>()
    const pending = ["registry.json"]

    while (pending.length > 0) {
      const manifestPath = pending.shift()

      if (manifestPath === undefined || manifests.has(manifestPath)) {
        continue
      }

      const fileKind = yield* readFileKindEffect(root, manifestPath)
      const document = yield* readJsonDocumentEffect(root, manifestPath, RegistryManifestDocument)
      const manifest = toRegistryManifestInput(manifestPath, fileKind, document)

      manifests.set(manifestPath, manifest)

      for (const includePath of manifest.includePaths) {
        if (isSafeRegistryRelativePath(includePath) && !manifests.has(includePath)) {
          pending.push(includePath)
        }
      }
    }

    return [...manifests.values()].sort((left, right) =>
      compareCodeUnits(left.manifestPath, right.manifestPath)
    )
  }
)

function toRegistryManifestInput(
  manifestPath: string,
  fileKind: RegistryFileKind,
  document: RegistryManifestDocument
): RegistryManifestInput {
  const items: RegistryItemDefinition[] = (document.items ?? []).map((item) => ({
    ...(item.author === undefined ? {} : { author: item.author }),
    ...(item.categories === undefined ? {} : { categories: [...item.categories] }),
    ...(item.css === undefined ? {} : { css: item.css }),
    ...(item.cssVars === undefined ? {} : { cssVars: item.cssVars }),
    ...(item.dependencies === undefined ? {} : { dependencies: [...item.dependencies] }),
    ...(item.description === undefined ? {} : { description: item.description }),
    ...(item.devDependencies === undefined ? {} : { devDependencies: [...item.devDependencies] }),
    ...(item.docs === undefined ? {} : { docs: item.docs }),
    ...(item.envVars === undefined
      ? {}
      : {
          envVars: Object.fromEntries(Object.keys(item.envVars).map((key) => [key, "[REDACTED]"])),
        }),
    ...(item.extends === undefined ? {} : { extends: item.extends }),
    files: (item.files ?? []).map((file) => ({
      ...(file.content === undefined ? {} : { content: "[REDACTED]" }),
      path: file.path,
      ...(file.target === undefined ? {} : { target: file.target }),
      type: file.type,
    })),
    ...(item.meta === undefined ? {} : { meta: item.meta }),
    name: item.name,
    registryDependencies: [...(item.registryDependencies ?? [])],
    ...(item.tailwind === undefined ? {} : { tailwind: "[REDACTED]" }),
    ...(item.title === undefined ? {} : { title: item.title }),
    type: item.type,
  }))

  return {
    fileKind,
    ...(document.homepage === undefined ? {} : { homepage: document.homepage }),
    includePaths: [...(document.include ?? [])],
    items,
    manifestPath,
    ...(document.name === undefined ? {} : { name: document.name }),
    ...(document.$schema === undefined ? {} : { schemaUrl: document.$schema }),
  }
}

const discoverWorkspaceManifestsEffect = Effect.fn(
  "harness.registrySourceGraph.discoverWorkspaces"
)(function* (
  root: string,
  surfaceEvidenceByWorkspace: ReadonlyMap<
    string,
    readonly {
      readonly evidencePaths: readonly string[]
      readonly name: string
      readonly status:
        | "missing"
        | "not-declared"
        | "present"
        | "unexpected-present"
        | "valid-absence"
    }[]
  >
) {
  const parentEntries = yield* Effect.forEach(
    ["apps", "packages"] as const,
    (parent) =>
      readDirectoryEffect(root, parent).pipe(Effect.map((entries) => ({ entries, parent }))),
    { concurrency: 2 }
  )
  const workspacePaths = parentEntries
    .flatMap(({ entries, parent }) =>
      entries.filter((entry) => entry.isDirectory()).map((entry) => `${parent}/${entry.name}`)
    )
    .sort(compareCodeUnits)

  const workspaces = yield* Effect.forEach(
    workspacePaths,
    (workspacePath) =>
      readWorkspaceManifestEffect(
        root,
        workspacePath,
        surfaceEvidenceByWorkspace.get(workspacePath) ?? []
      ),
    { concurrency: 8 }
  )

  return workspaces.flatMap((workspace): RegistryWorkspaceManifestInput[] =>
    workspace === null ? [] : [workspace]
  )
})

const readWorkspaceManifestEffect = Effect.fn("harness.registrySourceGraph.readWorkspaceManifest")(
  function* (
    root: string,
    workspacePath: string,
    surfaces: RegistryWorkspaceManifestInput["surfaces"]
  ) {
    const manifestPath = `${workspacePath}/package.json`
    const exists = yield* pathExistsEffect(root, manifestPath)

    if (!exists) {
      return null
    }

    const document = yield* readJsonDocumentEffect(root, manifestPath, WorkspacePackageDocument)
    const source = yield* readWorkspaceSourceEntriesEffect(root, workspacePath)

    return {
      dependencies: collectWorkspaceDependencies(document),
      lifecycleScripts: collectWorkspaceLifecycleScripts(document),
      manifestPath,
      packageName: document.name,
      sourceEntries: source.entries,
      sourceImports: source.imports,
      surfaces,
      workspacePath,
    } satisfies RegistryWorkspaceManifestInput
  }
)

function collectWorkspaceLifecycleScripts(
  document: WorkspacePackageDocument
): RegistryWorkspaceManifestInput["lifecycleScripts"] {
  const lifecycleScriptNames = ["install", "postinstall", "preinstall"] as const

  return lifecycleScriptNames.filter((name) => document.scripts?.[name] !== undefined)
}

function collectWorkspaceDependencies(
  document: WorkspacePackageDocument
): RegistryWorkspaceDependencyInput[] {
  const sections = [
    ["runtime", document.dependencies],
    ["optional", document.optionalDependencies],
    ["peer", document.peerDependencies],
    ["development-prerequisite", document.devDependencies],
  ] as const

  return sections
    .flatMap(([scope, dependencies]) =>
      Object.entries(dependencies ?? {}).map(([name, specifier]) => ({
        name,
        scope,
        specifier,
      }))
    )
    .sort(
      (left, right) =>
        compareCodeUnits(left.name, right.name) ||
        compareCodeUnits(left.scope, right.scope) ||
        compareCodeUnits(left.specifier, right.specifier)
    )
}

const readWorkspaceSourceEntriesEffect = Effect.fn(
  "harness.registrySourceGraph.readWorkspaceSourceEntries"
)(function* (root: string, workspacePath: string) {
  const entries: { kind: RegistryFileKind; path: string }[] = []
  const imports: {
    path: string
    sourceKind: "runtime" | "test"
    specifier: string
  }[] = []

  const visit = (relativeDirectory: string): Effect.Effect<void, RegistrySourceGraphError> =>
    Effect.gen(function* () {
      const directoryEntries = yield* readDirectoryEffect(root, relativeDirectory)

      for (const entry of [...directoryEntries].sort((left, right) =>
        compareCodeUnits(left.name, right.name)
      )) {
        if (ignoredWorkspaceEntryNames.has(entry.name)) {
          continue
        }

        const relativePath = normalizeRegistryRelativePath(`${relativeDirectory}/${entry.name}`)

        if (isGeneratedRegistrySourcePath(relativePath)) {
          continue
        } else if (entry.isSymbolicLink()) {
          entries.push({ kind: "symlink", path: relativePath })
        } else if (entry.isDirectory()) {
          yield* visit(relativePath)
        } else if (entry.isFile()) {
          entries.push({ kind: "file", path: relativePath })

          if (/\.(?:cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(entry.name)) {
            const source = yield* readTextEffect(root, relativePath)
            const sourceKind =
              !relativePath.startsWith(`${workspacePath}/src/`) ||
              /\.(?:test|spec)\.(?:cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(entry.name)
                ? "test"
                : "runtime"

            for (const specifier of extractPackageImports(source)) {
              imports.push({ path: relativePath, sourceKind, specifier })
            }
          }
        }
      }
    })

  yield* visit(workspacePath)

  return {
    entries: entries.sort(
      (left, right) =>
        compareCodeUnits(left.path, right.path) || compareCodeUnits(left.kind, right.kind)
    ),
    imports: imports.sort(
      (left, right) =>
        compareCodeUnits(left.path, right.path) ||
        compareCodeUnits(left.specifier, right.specifier) ||
        compareCodeUnits(left.sourceKind, right.sourceKind)
    ),
  }
})

const readProvenanceEffect = Effect.fn("harness.registrySourceGraph.readProvenance")(function* (
  root: string,
  sourcePath: string
) {
  const normalizedSourcePath = normalizeRegistryRelativePath(sourcePath)
  const fileKind = yield* readFileKindEffect(root, normalizedSourcePath)
  const document = yield* readJsonDocumentEffect(root, normalizedSourcePath, ProvenanceDocument)

  return {
    catalogVersion: document.catalogVersion,
    fileKind,
    itemName: document.itemName,
    license: document.license,
    releaseTag: document.releaseTag,
    repository: document.repository,
    schemaVersion: document.schemaVersion,
    sourcePath: normalizedSourcePath,
  } satisfies RegistryProvenanceInput
})

function readJsonDocumentEffect<S extends Schema.Top>(
  root: string,
  relativePath: string,
  schema: S
) {
  return readTextEffect(root, relativePath).pipe(
    Effect.flatMap((source) =>
      Effect.try({
        try: (): unknown => JSON.parse(source),
        catch: (cause) =>
          new RegistrySourceGraphError({
            cause,
            code: "REGISTRY_SOURCE_JSON_PARSE_FAILED",
            filePath: relativePath,
            message: `Could not parse registry source JSON ${relativePath}.`,
          }),
      })
    ),
    Effect.flatMap(Schema.decodeUnknownEffect(schema)),
    Effect.mapError((cause) =>
      cause instanceof RegistrySourceGraphError
        ? cause
        : new RegistrySourceGraphError({
            cause: new Error("Registry source schema validation failed."),
            code: "REGISTRY_SOURCE_SCHEMA_DECODE_FAILED",
            filePath: relativePath,
            message: `Registry source document is invalid: ${relativePath}.`,
          })
    )
  )
}

function readTextEffect(root: string, relativePath: string) {
  return Effect.tryPromise({
    try: async () => {
      const absolutePath = await resolveNonSymlinkPath(root, relativePath)
      return readFile(absolutePath, "utf8")
    },
    catch: (cause) =>
      cause instanceof RegistrySourceGraphError
        ? cause
        : new RegistrySourceGraphError({
            cause,
            code: "REGISTRY_SOURCE_FILE_READ_FAILED",
            filePath: relativePath,
            message: `Could not read registry source file ${relativePath}.`,
          }),
  })
}

function readDirectoryEffect(root: string, relativePath: string) {
  return Effect.tryPromise({
    try: async () => {
      const absolutePath = await resolveNonSymlinkPath(root, relativePath)
      return readdir(absolutePath, { withFileTypes: true })
    },
    catch: (cause) =>
      cause instanceof RegistrySourceGraphError
        ? cause
        : new RegistrySourceGraphError({
            cause,
            code: "REGISTRY_SOURCE_DIRECTORY_READ_FAILED",
            filePath: relativePath,
            message: `Could not read registry source directory ${relativePath}.`,
          }),
  })
}

function readFileKindEffect(root: string, relativePath: string) {
  return Effect.tryPromise({
    try: async () => {
      const absolutePath = await resolveNonSymlinkPath(root, relativePath, true)
      return lstat(absolutePath)
    },
    catch: (cause) =>
      cause instanceof RegistrySourceGraphError
        ? cause
        : new RegistrySourceGraphError({
            cause,
            code: "REGISTRY_SOURCE_STAT_FAILED",
            filePath: relativePath,
            message: `Could not inspect registry source path ${relativePath}.`,
          }),
  }).pipe(Effect.map((stat): RegistryFileKind => (stat.isSymbolicLink() ? "symlink" : "file")))
}

function pathExistsEffect(root: string, relativePath: string) {
  return Effect.tryPromise({
    try: async () => {
      try {
        await lstat(resolveContainedPath(root, relativePath))
        return true
      } catch (cause) {
        if (isMissingPathError(cause)) {
          return false
        }

        throw cause
      }
    },
    catch: (cause) =>
      cause instanceof RegistrySourceGraphError
        ? cause
        : new RegistrySourceGraphError({
            cause,
            code: "REGISTRY_SOURCE_STAT_FAILED",
            filePath: relativePath,
            message: `Could not inspect registry source path ${relativePath}.`,
          }),
  })
}

function isMissingPathError(cause: unknown): boolean {
  return (
    cause !== null &&
    typeof cause === "object" &&
    "code" in cause &&
    (cause.code === "ENOENT" || cause.code === "ENOTDIR")
  )
}

function resolveContainedPath(root: string, relativePath: string): string {
  if (!isSafeRegistryRelativePath(relativePath)) {
    throw new RegistrySourceGraphError({
      code: "REGISTRY_SOURCE_PATH_UNSAFE",
      filePath: relativePath,
      message: `Registry source path must be a safe repository-relative path: ${relativePath}.`,
    })
  }

  const resolvedRoot = path.resolve(root)
  const absolutePath = path.resolve(resolvedRoot, relativePath)

  if (!absolutePath.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw new RegistrySourceGraphError({
      code: "REGISTRY_SOURCE_PATH_UNSAFE",
      filePath: relativePath,
      message: `Registry source path escapes the repository root: ${relativePath}.`,
    })
  }

  return absolutePath
}

async function resolveNonSymlinkPath(
  root: string,
  relativePath: string,
  allowFinalSymlink = false
): Promise<string> {
  const absolutePath = resolveContainedPath(root, relativePath)
  const resolvedRoot = path.resolve(root)
  const segments = normalizeRegistryRelativePath(relativePath).split("/")
  let currentPath = resolvedRoot

  for (const [index, segment] of segments.entries()) {
    currentPath = path.join(currentPath, segment)
    const stat = await lstat(currentPath)
    const isFinal = index === segments.length - 1

    if (stat.isSymbolicLink() && !(allowFinalSymlink && isFinal)) {
      throw new RegistrySourceGraphError({
        code: "REGISTRY_SOURCE_PATH_UNSAFE",
        filePath: relativePath,
        message: `Registry source path traverses a symlink component: ${relativePath}.`,
      })
    }
  }

  return absolutePath
}

function normalizeEvidencePath(workspacePath: string, evidencePath: string): string {
  const normalized = normalizeRegistryRelativePath(evidencePath)

  return normalized.startsWith("apps/") || normalized.startsWith("packages/")
    ? normalized
    : `${workspacePath}/${normalized}`
}

export function extractPackageImports(source: string): readonly string[] {
  const matches = new Set<string>()
  const sourceFile = ts.createSourceFile(
    "registry-source.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )

  const recordSpecifier = (specifier: string): void => {
    if (isForbiddenRegistryImportSpecifier(specifier)) {
      matches.add(specifier)
    } else if (
      !specifier.startsWith(".") &&
      !specifier.startsWith("#") &&
      !specifier.startsWith("bun:") &&
      !isBuiltin(specifier)
    ) {
      matches.add(toImportedPackageName(specifier))
    }
  }

  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      recordSpecifier(node.moduleSpecifier.text)
    } else if (ts.isCallExpression(node)) {
      const argument = node.arguments[0]
      const isImportCall = node.expression.kind === ts.SyntaxKind.ImportKeyword
      const isRequireCall = ts.isIdentifier(node.expression) && node.expression.text === "require"
      const isRequireResolveCall =
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === "require" &&
        node.expression.name.text === "resolve"

      if (
        argument !== undefined &&
        ts.isStringLiteralLike(argument) &&
        (isImportCall || isRequireCall || isRequireResolveCall)
      ) {
        recordSpecifier(argument.text)
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return [...matches].sort(compareCodeUnits)
}

function toImportedPackageName(specifier: string): string {
  const segments = specifier.split("/")

  return specifier.startsWith("@") ? segments.slice(0, 2).join("/") : (segments[0] ?? specifier)
}
