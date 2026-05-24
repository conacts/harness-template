import fs from "node:fs"
import path from "node:path"

import { Effect } from "effect"
import { z } from "zod"

import {
  ExampleInputError,
  ExampleManifestError,
  ExampleScenarioNotFoundError,
  ExampleSeedEnvironmentError,
  ExampleSeedFileError,
} from "./errors.js"
import {
  createArtifactWorkflowExampleScenarioEffect,
  type ArtifactWorkflowExampleScenario,
  type ArtifactWorkflowExampleScenarioError,
} from "./scenarios/index.js"
import type { ExampleScenarioManifest } from "./manifests/index.js"
import {
  exampleScenarioNames,
  isExampleScenarioName,
  type ExampleScenarioName,
} from "./examples.js"

export type RunExampleSeedOptions = {
  readonly env: NodeJS.ProcessEnv
  readonly runKey: string
  readonly scenarioName: string
  readonly stateDir: string
}

export type CleanupExampleSeedOptions = {
  readonly env: NodeJS.ProcessEnv
  readonly runKey: string
  readonly stateDir: string
}

export type ExampleSeedRunResult = {
  readonly manifest: SerializableExampleScenarioManifest
  readonly manifestPath: string
  readonly runKey: string
  readonly scenarioName: ExampleScenarioName
  readonly status: "created" | "existing"
}

export type ExampleSeedCleanupResult = {
  readonly cleanupHints: readonly SerializableExampleScenarioCleanupHint[]
  readonly manifestPath: string
  readonly runKey: string
  readonly status: "cleaned" | "missing"
}

export type ExampleSeedError =
  | ArtifactWorkflowExampleScenarioError
  | ExampleInputError
  | ExampleManifestError
  | ExampleScenarioNotFoundError
  | ExampleSeedEnvironmentError
  | ExampleSeedFileError

type ExampleSeedRunFile = z.infer<typeof exampleSeedRunFileSchema>
type SerializableExampleScenarioManifest = z.infer<typeof exampleScenarioManifestSchema>
type SerializableExampleScenarioCleanupHint = z.infer<typeof exampleScenarioCleanupHintSchema>

const exampleRunKeyPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/
const exampleSeedDirectoryName = "examples"

const exampleScenarioCleanupHintSchema = z.object({
  operation: z.enum(["archive", "delete", "manual", "reset"]),
  order: z.number().int().nonnegative(),
  reason: z.string().nullable().optional(),
  resourceId: z.string().min(1),
  resourceType: z.string().min(1),
})

const exampleScenarioResourceReferenceSchema = z.object({
  label: z.string().nullable().optional(),
  resourceId: z.string().min(1),
  resourceType: z.string().min(1),
})

const exampleScenarioManifestSchema = z.object({
  agentRunIds: z.array(z.string()),
  chatIds: z.array(z.string()),
  cleanupHints: z.array(exampleScenarioCleanupHintSchema),
  createdAt: z.iso.datetime(),
  documentIds: z.array(z.string()),
  evidenceClaimIds: z.array(z.string()),
  exportArtifactIds: z.array(z.string()),
  id: z.string().min(1),
  metadataJson: z.record(z.string(), z.unknown()),
  name: z.enum(exampleScenarioNames),
  organizationId: z.string().min(1),
  resources: z.array(exampleScenarioResourceReferenceSchema),
  storageObjectIds: z.array(z.string()),
  userIds: z.array(z.string()),
  workspaceId: z.string().min(1),
})

const exampleSeedRunFileSchema = z.object({
  createdAt: z.iso.datetime(),
  manifest: exampleScenarioManifestSchema,
  runKey: z.string().min(1),
  scenarioName: z.enum(exampleScenarioNames),
})

export function runExampleSeedEffect(
  options: RunExampleSeedOptions
): Effect.Effect<ExampleSeedRunResult, ExampleSeedError> {
  return runExampleSeedUnsafeEffect(options)
}

export function cleanupExampleSeedEffect(
  options: CleanupExampleSeedOptions
): Effect.Effect<ExampleSeedCleanupResult, ExampleSeedError> {
  return cleanupExampleSeedUnsafeEffect(options)
}

const runExampleSeedUnsafeEffect = Effect.fn("examples.seed.run")(function* (
  options: RunExampleSeedOptions
) {
  yield* assertExampleSeedAllowedEffect(options.env)
  const runKey = yield* normalizeExampleRunKeyEffect(options.runKey)
  const scenarioName = yield* normalizeExampleScenarioNameEffect(options.scenarioName)
  const manifestPath = getExampleSeedManifestPath(options.stateDir, runKey)
  const existingManifest = yield* fileExistsEffect(manifestPath)

  if (existingManifest) {
    const runFile = yield* readExampleSeedRunFileEffect(manifestPath)
    yield* assertExistingSeedScenarioMatchesEffect({
      requestedScenarioName: scenarioName,
      runFile,
      runKey,
    })

    return {
      manifest: runFile.manifest,
      manifestPath,
      runKey,
      scenarioName: runFile.scenarioName,
      status: "existing",
    } satisfies ExampleSeedRunResult
  }

  const scenario = yield* runExampleScenarioEffect(scenarioName, runKey)
  const runFile = createExampleSeedRunFile({
    manifest: scenario.manifest,
    runKey,
    scenarioName,
  })

  yield* makeDirectoryEffect(path.dirname(manifestPath), "Creating example seed directory")
  yield* writeTextEffect(
    manifestPath,
    `${JSON.stringify(runFile, null, 2)}\n`,
    "Writing example seed manifest"
  )

  return {
    manifest: runFile.manifest,
    manifestPath,
    runKey,
    scenarioName,
    status: "created",
  } satisfies ExampleSeedRunResult
})

const cleanupExampleSeedUnsafeEffect = Effect.fn("examples.seed.cleanup")(function* (
  options: CleanupExampleSeedOptions
) {
  yield* assertExampleSeedAllowedEffect(options.env)
  const runKey = yield* normalizeExampleRunKeyEffect(options.runKey)
  const manifestPath = getExampleSeedManifestPath(options.stateDir, runKey)
  const manifestExists = yield* fileExistsEffect(manifestPath)

  if (!manifestExists) {
    return {
      cleanupHints: [],
      manifestPath,
      runKey,
      status: "missing",
    } satisfies ExampleSeedCleanupResult
  }

  const runFile = yield* readExampleSeedRunFileEffect(manifestPath)

  yield* removeFileEffect(manifestPath, "Removing example seed manifest")

  return {
    cleanupHints: runFile.manifest.cleanupHints,
    manifestPath,
    runKey,
    status: "cleaned",
  } satisfies ExampleSeedCleanupResult
})

function assertExampleSeedAllowedEffect(
  env: NodeJS.ProcessEnv
): Effect.Effect<void, ExampleSeedEnvironmentError> {
  if (env.NODE_ENV === "production" || env.VERCEL_ENV === "production" || isVercelRuntime(env)) {
    return Effect.fail(
      new ExampleSeedEnvironmentError({
        reason:
          "refusing to run when NODE_ENV=production or Vercel deployment variables are present",
      })
    )
  }

  return Effect.void
}

function normalizeExampleRunKeyEffect(runKey: string): Effect.Effect<string, ExampleInputError> {
  const trimmed = runKey.trim()

  if (exampleRunKeyPattern.test(trimmed)) {
    return Effect.succeed(trimmed)
  }

  return Effect.fail(
    new ExampleInputError({
      field: "runKey",
      message:
        "Run key must use 1-80 characters from letters, numbers, dot, underscore, or hyphen and must start with a letter or number.",
    })
  )
}

function normalizeExampleScenarioNameEffect(
  scenarioName: string
): Effect.Effect<ExampleScenarioName, ExampleScenarioNotFoundError> {
  if (isExampleScenarioName(scenarioName)) {
    return Effect.succeed(scenarioName)
  }

  return Effect.fail(new ExampleScenarioNotFoundError({ scenarioName }))
}

function assertExistingSeedScenarioMatchesEffect(input: {
  readonly requestedScenarioName: ExampleScenarioName
  readonly runFile: ExampleSeedRunFile
  readonly runKey: string
}): Effect.Effect<void, ExampleInputError> {
  if (input.runFile.scenarioName === input.requestedScenarioName) {
    return Effect.void
  }

  return Effect.fail(
    new ExampleInputError({
      field: "scenarioName",
      message: `Run key ${input.runKey} already belongs to scenario ${input.runFile.scenarioName}.`,
    })
  )
}

function runExampleScenarioEffect(
  scenarioName: ExampleScenarioName,
  runKey: string
): Effect.Effect<
  ArtifactWorkflowExampleScenario,
  ArtifactWorkflowExampleScenarioError | ExampleScenarioNotFoundError
> {
  switch (scenarioName) {
    case "artifact-workflow":
      return createArtifactWorkflowExampleScenarioEffect({
        manifestId: runKey,
      })
    case "ai-assistant-workspace":
    case "billing-pilot":
      return Effect.fail(new ExampleScenarioNotFoundError({ scenarioName }))
  }
}

function getExampleSeedManifestPath(stateDir: string, runKey: string): string {
  return path.join(stateDir, "local", exampleSeedDirectoryName, `${runKey}.json`)
}

function createExampleSeedRunFile(input: {
  readonly manifest: ExampleScenarioManifest
  readonly runKey: string
  readonly scenarioName: ExampleScenarioName
}): ExampleSeedRunFile {
  return {
    createdAt: new Date().toISOString(),
    manifest: serializeExampleScenarioManifest(input.manifest),
    runKey: input.runKey,
    scenarioName: input.scenarioName,
  }
}

function serializeExampleScenarioManifest(
  manifest: ExampleScenarioManifest
): SerializableExampleScenarioManifest {
  return {
    ...manifest,
    agentRunIds: [...manifest.agentRunIds],
    chatIds: [...manifest.chatIds],
    cleanupHints: [...manifest.cleanupHints],
    createdAt: manifest.createdAt.toISOString(),
    documentIds: [...manifest.documentIds],
    evidenceClaimIds: [...manifest.evidenceClaimIds],
    exportArtifactIds: [...manifest.exportArtifactIds],
    resources: [...manifest.resources],
    storageObjectIds: [...manifest.storageObjectIds],
    userIds: [...manifest.userIds],
  }
}

function readExampleSeedRunFileEffect(
  manifestPath: string
): Effect.Effect<ExampleSeedRunFile, ExampleManifestError | ExampleSeedFileError> {
  return Effect.gen(function* () {
    const contents = yield* readTextEffect(manifestPath, "Reading example seed manifest")
    const parsed = yield* Effect.try({
      try: () => JSON.parse(contents),
      catch: (cause) =>
        new ExampleManifestError({
          manifestId: null,
          reason: `invalid JSON in ${manifestPath}: ${formatCause(cause)}`,
        }),
    })
    const decoded = exampleSeedRunFileSchema.safeParse(parsed)

    if (decoded.success) {
      return decoded.data
    }

    return yield* Effect.fail(
      new ExampleManifestError({
        manifestId: null,
        reason: `invalid seed run manifest shape in ${manifestPath}: ${z.prettifyError(
          decoded.error
        )}`,
      })
    )
  })
}

function fileExistsEffect(filePath: string): Effect.Effect<boolean> {
  return Effect.sync(() => fs.existsSync(filePath))
}

function makeDirectoryEffect(
  directoryPath: string,
  operation: string
): Effect.Effect<void, ExampleSeedFileError> {
  return Effect.try({
    try: () => {
      fs.mkdirSync(directoryPath, { recursive: true })
    },
    catch: (cause) =>
      new ExampleSeedFileError({
        cause,
        filePath: directoryPath,
        operation,
      }),
  })
}

function readTextEffect(
  filePath: string,
  operation: string
): Effect.Effect<string, ExampleSeedFileError> {
  return Effect.try({
    try: () => fs.readFileSync(filePath, "utf8"),
    catch: (cause) =>
      new ExampleSeedFileError({
        cause,
        filePath,
        operation,
      }),
  })
}

function removeFileEffect(
  filePath: string,
  operation: string
): Effect.Effect<void, ExampleSeedFileError> {
  return Effect.try({
    try: () => {
      fs.rmSync(filePath, { force: true })
    },
    catch: (cause) =>
      new ExampleSeedFileError({
        cause,
        filePath,
        operation,
      }),
  })
}

function writeTextEffect(
  filePath: string,
  contents: string,
  operation: string
): Effect.Effect<void, ExampleSeedFileError> {
  return Effect.try({
    try: () => {
      fs.writeFileSync(filePath, contents)
    },
    catch: (cause) =>
      new ExampleSeedFileError({
        cause,
        filePath,
        operation,
      }),
  })
}

function isVercelRuntime(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.VERCEL || env.VERCEL_ENV || env.VERCEL_RELATED_PROJECTS || env.VERCEL_URL)
}

function formatCause(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}
