import fs from "node:fs"
import path from "node:path"

import { Effect } from "effect"
import { z } from "zod"

import {
  DemoDataInputError,
  DemoDataManifestError,
  DemoDataScenarioNotFoundError,
  DemoDataSeedEnvironmentError,
  DemoDataSeedFileError,
} from "./errors.js"
import {
  createArtifactWorkflowDemoScenarioEffect,
  type ArtifactWorkflowDemoScenario,
  type ArtifactWorkflowDemoScenarioError,
} from "./scenarios/index.js"
import type { DemoScenarioManifest } from "./manifests/index.js"
import { demoScenarioNames, isDemoScenarioName, type DemoScenarioName } from "./demo-data.js"

export type RunDemoDataSeedOptions = {
  readonly env: NodeJS.ProcessEnv
  readonly runKey: string
  readonly scenarioName: string
  readonly stateDir: string
}

export type CleanupDemoDataSeedOptions = {
  readonly env: NodeJS.ProcessEnv
  readonly runKey: string
  readonly stateDir: string
}

export type DemoDataSeedRunResult = {
  readonly manifest: SerializableDemoScenarioManifest
  readonly manifestPath: string
  readonly runKey: string
  readonly scenarioName: DemoScenarioName
  readonly status: "created" | "existing"
}

export type DemoDataSeedCleanupResult = {
  readonly cleanupHints: readonly SerializableDemoScenarioCleanupHint[]
  readonly manifestPath: string
  readonly runKey: string
  readonly status: "cleaned" | "missing"
}

export type DemoDataSeedError =
  | ArtifactWorkflowDemoScenarioError
  | DemoDataInputError
  | DemoDataManifestError
  | DemoDataScenarioNotFoundError
  | DemoDataSeedEnvironmentError
  | DemoDataSeedFileError

type DemoDataSeedRunFile = z.infer<typeof demoDataSeedRunFileSchema>
type SerializableDemoScenarioManifest = z.infer<typeof demoScenarioManifestSchema>
type SerializableDemoScenarioCleanupHint = z.infer<typeof demoScenarioCleanupHintSchema>

const demoDataRunKeyPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/
const demoDataSeedDirectoryName = "demo-data"

const demoScenarioCleanupHintSchema = z.object({
  operation: z.enum(["archive", "delete", "manual", "reset"]),
  order: z.number().int().nonnegative(),
  reason: z.string().nullable().optional(),
  resourceId: z.string().min(1),
  resourceType: z.string().min(1),
})

const demoScenarioResourceReferenceSchema = z.object({
  label: z.string().nullable().optional(),
  resourceId: z.string().min(1),
  resourceType: z.string().min(1),
})

const demoScenarioManifestSchema = z.object({
  agentRunIds: z.array(z.string()),
  chatIds: z.array(z.string()),
  cleanupHints: z.array(demoScenarioCleanupHintSchema),
  createdAt: z.iso.datetime(),
  documentIds: z.array(z.string()),
  evidenceClaimIds: z.array(z.string()),
  exportArtifactIds: z.array(z.string()),
  id: z.string().min(1),
  metadataJson: z.record(z.string(), z.unknown()),
  name: z.enum(demoScenarioNames),
  organizationId: z.string().min(1),
  resources: z.array(demoScenarioResourceReferenceSchema),
  storageObjectIds: z.array(z.string()),
  userIds: z.array(z.string()),
  workspaceId: z.string().min(1),
})

const demoDataSeedRunFileSchema = z.object({
  createdAt: z.iso.datetime(),
  manifest: demoScenarioManifestSchema,
  runKey: z.string().min(1),
  scenarioName: z.enum(demoScenarioNames),
})

export function runDemoDataSeedEffect(
  options: RunDemoDataSeedOptions
): Effect.Effect<DemoDataSeedRunResult, DemoDataSeedError> {
  return runDemoDataSeedUnsafeEffect(options)
}

export function cleanupDemoDataSeedEffect(
  options: CleanupDemoDataSeedOptions
): Effect.Effect<DemoDataSeedCleanupResult, DemoDataSeedError> {
  return cleanupDemoDataSeedUnsafeEffect(options)
}

const runDemoDataSeedUnsafeEffect = Effect.fn("demoData.seed.run")(function* (
  options: RunDemoDataSeedOptions
) {
  yield* assertDemoDataSeedAllowedEffect(options.env)
  const runKey = yield* normalizeDemoDataRunKeyEffect(options.runKey)
  const scenarioName = yield* normalizeDemoScenarioNameEffect(options.scenarioName)
  const manifestPath = getDemoDataSeedManifestPath(options.stateDir, runKey)
  const existingManifest = yield* fileExistsEffect(manifestPath)

  if (existingManifest) {
    const runFile = yield* readDemoDataSeedRunFileEffect(manifestPath)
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
    } satisfies DemoDataSeedRunResult
  }

  const scenario = yield* runDemoScenarioEffect(scenarioName, runKey)
  const runFile = createDemoDataSeedRunFile({
    manifest: scenario.manifest,
    runKey,
    scenarioName,
  })

  yield* makeDirectoryEffect(path.dirname(manifestPath), "Creating demo data seed directory")
  yield* writeTextEffect(
    manifestPath,
    `${JSON.stringify(runFile, null, 2)}\n`,
    "Writing demo data seed manifest"
  )

  return {
    manifest: runFile.manifest,
    manifestPath,
    runKey,
    scenarioName,
    status: "created",
  } satisfies DemoDataSeedRunResult
})

const cleanupDemoDataSeedUnsafeEffect = Effect.fn("demoData.seed.cleanup")(function* (
  options: CleanupDemoDataSeedOptions
) {
  yield* assertDemoDataSeedAllowedEffect(options.env)
  const runKey = yield* normalizeDemoDataRunKeyEffect(options.runKey)
  const manifestPath = getDemoDataSeedManifestPath(options.stateDir, runKey)
  const manifestExists = yield* fileExistsEffect(manifestPath)

  if (!manifestExists) {
    return {
      cleanupHints: [],
      manifestPath,
      runKey,
      status: "missing",
    } satisfies DemoDataSeedCleanupResult
  }

  const runFile = yield* readDemoDataSeedRunFileEffect(manifestPath)

  yield* removeFileEffect(manifestPath, "Removing demo data seed manifest")

  return {
    cleanupHints: runFile.manifest.cleanupHints,
    manifestPath,
    runKey,
    status: "cleaned",
  } satisfies DemoDataSeedCleanupResult
})

function assertDemoDataSeedAllowedEffect(
  env: NodeJS.ProcessEnv
): Effect.Effect<void, DemoDataSeedEnvironmentError> {
  if (env.NODE_ENV === "production" || env.VERCEL_ENV === "production" || isVercelRuntime(env)) {
    return Effect.fail(
      new DemoDataSeedEnvironmentError({
        reason:
          "refusing to run when NODE_ENV=production or Vercel deployment variables are present",
      })
    )
  }

  return Effect.void
}

function normalizeDemoDataRunKeyEffect(runKey: string): Effect.Effect<string, DemoDataInputError> {
  const trimmed = runKey.trim()

  if (demoDataRunKeyPattern.test(trimmed)) {
    return Effect.succeed(trimmed)
  }

  return Effect.fail(
    new DemoDataInputError({
      field: "runKey",
      message:
        "Run key must use 1-80 characters from letters, numbers, dot, underscore, or hyphen and must start with a letter or number.",
    })
  )
}

function normalizeDemoScenarioNameEffect(
  scenarioName: string
): Effect.Effect<DemoScenarioName, DemoDataScenarioNotFoundError> {
  if (isDemoScenarioName(scenarioName)) {
    return Effect.succeed(scenarioName)
  }

  return Effect.fail(new DemoDataScenarioNotFoundError({ scenarioName }))
}

function assertExistingSeedScenarioMatchesEffect(input: {
  readonly requestedScenarioName: DemoScenarioName
  readonly runFile: DemoDataSeedRunFile
  readonly runKey: string
}): Effect.Effect<void, DemoDataInputError> {
  if (input.runFile.scenarioName === input.requestedScenarioName) {
    return Effect.void
  }

  return Effect.fail(
    new DemoDataInputError({
      field: "scenarioName",
      message: `Run key ${input.runKey} already belongs to scenario ${input.runFile.scenarioName}.`,
    })
  )
}

function runDemoScenarioEffect(
  scenarioName: DemoScenarioName,
  runKey: string
): Effect.Effect<
  ArtifactWorkflowDemoScenario,
  ArtifactWorkflowDemoScenarioError | DemoDataScenarioNotFoundError
> {
  switch (scenarioName) {
    case "artifact-workflow":
      return createArtifactWorkflowDemoScenarioEffect({
        manifestId: runKey,
      })
    case "ai-assistant-workspace":
    case "billing-pilot":
      return Effect.fail(new DemoDataScenarioNotFoundError({ scenarioName }))
  }
}

function getDemoDataSeedManifestPath(stateDir: string, runKey: string): string {
  return path.join(stateDir, "local", demoDataSeedDirectoryName, `${runKey}.json`)
}

function createDemoDataSeedRunFile(input: {
  readonly manifest: DemoScenarioManifest
  readonly runKey: string
  readonly scenarioName: DemoScenarioName
}): DemoDataSeedRunFile {
  return {
    createdAt: new Date().toISOString(),
    manifest: serializeDemoScenarioManifest(input.manifest),
    runKey: input.runKey,
    scenarioName: input.scenarioName,
  }
}

function serializeDemoScenarioManifest(
  manifest: DemoScenarioManifest
): SerializableDemoScenarioManifest {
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

function readDemoDataSeedRunFileEffect(
  manifestPath: string
): Effect.Effect<DemoDataSeedRunFile, DemoDataManifestError | DemoDataSeedFileError> {
  return Effect.gen(function* () {
    const contents = yield* readTextEffect(manifestPath, "Reading demo data seed manifest")
    const parsed = yield* Effect.try({
      try: () => JSON.parse(contents),
      catch: (cause) =>
        new DemoDataManifestError({
          manifestId: null,
          reason: `invalid JSON in ${manifestPath}: ${formatCause(cause)}`,
        }),
    })
    const decoded = demoDataSeedRunFileSchema.safeParse(parsed)

    if (decoded.success) {
      return decoded.data
    }

    return yield* Effect.fail(
      new DemoDataManifestError({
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
): Effect.Effect<void, DemoDataSeedFileError> {
  return Effect.try({
    try: () => {
      fs.mkdirSync(directoryPath, { recursive: true })
    },
    catch: (cause) =>
      new DemoDataSeedFileError({
        cause,
        filePath: directoryPath,
        operation,
      }),
  })
}

function readTextEffect(
  filePath: string,
  operation: string
): Effect.Effect<string, DemoDataSeedFileError> {
  return Effect.try({
    try: () => fs.readFileSync(filePath, "utf8"),
    catch: (cause) =>
      new DemoDataSeedFileError({
        cause,
        filePath,
        operation,
      }),
  })
}

function removeFileEffect(
  filePath: string,
  operation: string
): Effect.Effect<void, DemoDataSeedFileError> {
  return Effect.try({
    try: () => {
      fs.rmSync(filePath, { force: true })
    },
    catch: (cause) =>
      new DemoDataSeedFileError({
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
): Effect.Effect<void, DemoDataSeedFileError> {
  return Effect.try({
    try: () => {
      fs.writeFileSync(filePath, contents)
    },
    catch: (cause) =>
      new DemoDataSeedFileError({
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
