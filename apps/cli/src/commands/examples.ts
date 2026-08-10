import crypto from "node:crypto"

import { createExampleEffect, type ResolvedExample } from "@repo/examples"
import {
  cleanupArtifactWorkflowExampleEffect,
  cleanupReferenceOrganizationExampleEffect,
  createArtifactWorkflowMaterializerTargetEffect,
  exampleMaterializationProjectionSchema,
  exampleMaterializationProjectionLimits,
  materializeArtifactWorkflowExampleEffect,
  materializeReferenceOrganizationExampleEffect,
  projectResolvedExampleForMaterializationEffect,
  type ArtifactWorkflowMaterializerTarget,
  type DbClientModule,
  type ExampleCleanupSummary,
  type ExampleMaterializationProjection,
} from "@repo/examples/local"
import { assertCurrentWorktreeDatabaseTarget } from "@repo/harness"
import { Data, Effect, Schema } from "effect"

import { createCliMaterializerEnv, type CliMaterializerEnv } from "../env.js"
import { failure, success, type CliResult } from "../output.js"
import { commandFailure, type CommandOptions } from "./shared.js"

export type ExamplesMaterializeArtifactWorkflowOptions = CommandOptions & {
  readonly examplesLocalAdapter?: ExamplesLocalAdapter
  readonly runId?: string
}

export type ExamplesCleanupArtifactWorkflowOptions = CommandOptions & {
  readonly examplesLocalAdapter?: ExamplesLocalAdapter
  readonly receiptJson?: string
}

export type ExamplesMaterializeReferenceOrganizationOptions = CommandOptions & {
  readonly allowLocalPassword?: boolean
  readonly examplesLocalAdapter?: ReferenceExamplesLocalAdapter
  readonly replaceExisting?: boolean
  readonly runId?: string
}

export type ExamplesCleanupReferenceOrganizationOptions = CommandOptions & {
  readonly examplesLocalAdapter?: ReferenceExamplesLocalAdapter
  readonly receiptJson?: string
}

type ExamplesLocalAdapter = {
  readonly cleanupEffect?: (
    input: ExamplesCleanupInput
  ) => Effect.Effect<ExampleCleanupSummary, unknown>
  readonly createSourceExampleEffect?: () => Effect.Effect<ExampleSource, unknown>
  readonly loadDbClientEffect?: () => Effect.Effect<unknown, unknown>
  readonly materializeEffect?: (
    input: ExamplesMaterializerInput
  ) => Effect.Effect<MaterializedArtifactWorkflowReceiptSource, unknown>
}

type ReferenceExamplesLocalAdapter = {
  readonly cleanupEffect?: (
    input: ExamplesCleanupInput
  ) => Effect.Effect<ExampleCleanupSummary, unknown>
  readonly loadDbClientEffect?: () => Effect.Effect<unknown, unknown>
  readonly materializeEffect?: (
    input: Omit<Parameters<typeof materializeReferenceOrganizationExampleEffect>[0], "dbClient"> & {
      readonly dbClient: unknown
    }
  ) => Effect.Effect<
    {
      readonly actors: Readonly<Record<"admin" | "member" | "outsider" | "owner", string>>
      readonly organizationId: string
      readonly resolvedExample: ResolvedExample
      readonly workspaceId: string
    },
    unknown
  >
}

type ExamplesCleanupInput = {
  readonly dbClient: unknown
  readonly projection: ExampleMaterializationProjection
  readonly runId: string
  readonly target: ArtifactWorkflowMaterializerTarget
}

type ExamplesMaterializerInput = {
  readonly dbClient: unknown
  readonly onCreatedOrganizationId?: (organizationId: string) => void
  readonly onCreatedUserId?: (userId: string) => void
  readonly runId: string
  readonly sourceResolvedExample: ResolvedExample
  readonly target: ArtifactWorkflowMaterializerTarget
}

export type ExampleMaterializationReceipt = {
  readonly contractVersion: 1
  readonly cleanup: ExampleMaterializationProjection
  readonly environment: {
    readonly harnessWorkspace: string
    readonly nodeEnv: string | null
    readonly safety: "local-development-only"
    readonly vercelEnv: string | null
  }
  readonly example: {
    readonly materializedResolvedExampleId: string
    readonly name: ResolvedExample["name"]
    readonly sourceResolvedExampleId: string
  }
  readonly runId: string
}

export type ReferenceOrganizationMaterializationReceipt = ExampleMaterializationReceipt & {
  readonly actors: Readonly<Record<"admin" | "member" | "outsider" | "owner", string>>
  readonly signInUrl: string
}

type ExampleSource = {
  readonly resolvedExample: ResolvedExample
}

type MaterializedArtifactWorkflowReceiptSource = {
  readonly resolvedExample: ResolvedExample
}

class ExamplesMaterializerCommandError extends Data.TaggedError(
  "ExamplesMaterializerCommandError"
)<{
  readonly cause?: unknown
  readonly code: string
  readonly message: string
}> {}

const exampleCleanupReceiptSchema = Schema.Struct({
  cleanup: exampleMaterializationProjectionSchema,
  environment: Schema.optional(
    Schema.Struct({
      harnessWorkspace: Schema.String,
    })
  ),
  runId: Schema.String,
})
const exampleCleanupReceiptMaxSerializedBytes =
  exampleMaterializationProjectionLimits.maxSerializedBytes + 8_192

export function runExamplesMaterializeArtifactWorkflow(
  options: ExamplesMaterializeArtifactWorkflowOptions = {}
): Promise<CliResult<ExampleMaterializationReceipt>> {
  return Effect.runPromise(runExamplesMaterializeArtifactWorkflowEffect(options))
}

export function runExamplesCleanupArtifactWorkflow(
  options: ExamplesCleanupArtifactWorkflowOptions = {}
): Promise<CliResult<ExampleCleanupSummary>> {
  return Effect.runPromise(runExamplesCleanupArtifactWorkflowEffect(options))
}

export function runExamplesMaterializeReferenceOrganization(
  options: ExamplesMaterializeReferenceOrganizationOptions = {}
): Promise<CliResult<ReferenceOrganizationMaterializationReceipt>> {
  return Effect.runPromise(runExamplesMaterializeReferenceOrganizationEffect(options))
}

export function runExamplesCleanupReferenceOrganization(
  options: ExamplesCleanupReferenceOrganizationOptions = {}
): Promise<CliResult<ExampleCleanupSummary>> {
  return Effect.runPromise(runExamplesCleanupReferenceOrganizationEffect(options))
}

const runExamplesMaterializeArtifactWorkflowEffect = Effect.fn(
  "cli.commands.examples.materializeArtifactWorkflow"
)(function* (options: ExamplesMaterializeArtifactWorkflowOptions = {}) {
  return yield* Effect.match(materializeArtifactWorkflowEffect(options), {
    onFailure: (error): CliResult<ExampleMaterializationReceipt> =>
      commandFailure("examples materialize-artifact-workflow", error),
    onSuccess: (receipt): CliResult<ExampleMaterializationReceipt> =>
      success({
        command: "examples materialize-artifact-workflow",
        data: receipt,
      }),
  })
})

const runExamplesCleanupArtifactWorkflowEffect = Effect.fn(
  "cli.commands.examples.cleanupArtifactWorkflow"
)(function* (options: ExamplesCleanupArtifactWorkflowOptions = {}) {
  return yield* Effect.match(cleanupArtifactWorkflowEffect(options), {
    onFailure: (error): CliResult<ExampleCleanupSummary> =>
      commandFailure("examples cleanup-artifact-workflow", error),
    onSuccess: (summary): CliResult<ExampleCleanupSummary> =>
      summary.failed.length > 0
        ? failure({
            command: "examples cleanup-artifact-workflow",
            data: summary,
            error: {
              code: "EXAMPLES_CLEANUP_PARTIAL_FAILURE",
              message: "One or more materialized example resources could not be cleaned up.",
            },
          })
        : success({
            command: "examples cleanup-artifact-workflow",
            data: summary,
          }),
  })
})

const runExamplesMaterializeReferenceOrganizationEffect = Effect.fn(
  "cli.commands.examples.materializeReferenceOrganization"
)(function* (options: ExamplesMaterializeReferenceOrganizationOptions = {}) {
  return yield* Effect.match(materializeReferenceOrganizationEffect(options), {
    onFailure: (error): CliResult<ReferenceOrganizationMaterializationReceipt> =>
      commandFailure("examples materialize-reference-organization", error),
    onSuccess: (receipt): CliResult<ReferenceOrganizationMaterializationReceipt> =>
      success({ command: "examples materialize-reference-organization", data: receipt }),
  })
})

const runExamplesCleanupReferenceOrganizationEffect = Effect.fn(
  "cli.commands.examples.cleanupReferenceOrganization"
)(function* (options: ExamplesCleanupReferenceOrganizationOptions = {}) {
  return yield* Effect.match(cleanupReferenceOrganizationEffect(options), {
    onFailure: (error): CliResult<ExampleCleanupSummary> =>
      commandFailure("examples cleanup-reference-organization", error),
    onSuccess: (summary): CliResult<ExampleCleanupSummary> =>
      summary.failed.length > 0
        ? failure({
            command: "examples cleanup-reference-organization",
            data: summary,
            error: {
              code: "EXAMPLES_CLEANUP_PARTIAL_FAILURE",
              message: "One or more materialized example resources could not be cleaned up.",
            },
          })
        : success({ command: "examples cleanup-reference-organization", data: summary }),
  })
})

const materializeArtifactWorkflowEffect = Effect.fn(
  "cli.commands.examples.materializeArtifactWorkflow.run"
)(function* (options: ExamplesMaterializeArtifactWorkflowOptions) {
  const examplesLocalAdapter = options.examplesLocalAdapter
  const env = yield* resolveMaterializerEnvEffect(options.env)
  const target = yield* createArtifactWorkflowMaterializerTargetEffect({
    databaseUrl: env.DATABASE_URL,
    harnessDatabaseName: env.HARNESS_DATABASE_NAME,
    harnessWorkspace: env.HARNESS_WORKSPACE,
    nodeEnv: env.NODE_ENV,
    vercelEnv: env.VERCEL_ENV,
  })

  const runId = yield* resolveRunIdEffect(options.runId)
  yield* validateCurrentWorktreeDatabaseTargetEffect(env.DATABASE_URL, env.HARNESS_WORKSPACE)
  const sourceExample = yield* (
    examplesLocalAdapter?.createSourceExampleEffect?.() ??
      createExampleEffect({
        name: "artifact-workflow",
      })
  )
  const customMaterializeEffect = examplesLocalAdapter?.materializeEffect
  const customLoadDbClientEffect = examplesLocalAdapter?.loadDbClientEffect
  const materialized = customMaterializeEffect
    ? customLoadDbClientEffect
      ? yield* customMaterializeEffect({
          dbClient: yield* customLoadDbClientEffect(),
          runId,
          sourceResolvedExample: sourceExample.resolvedExample,
          target,
        })
      : yield* withOwnedDbClientEffect((dbClient) =>
          customMaterializeEffect({
            dbClient,
            runId,
            sourceResolvedExample: sourceExample.resolvedExample,
            target,
          })
        )
    : yield* withOwnedDbClientEffect((dbClient) =>
        materializeArtifactWorkflowExampleEffect({
          dbClient,
          runId,
          sourceResolvedExample: sourceExample.resolvedExample,
          target,
        })
      )

  const cleanup = yield* projectResolvedExampleForMaterializationEffect(
    materialized.resolvedExample
  )

  const receipt = createReceipt({
    cleanup,
    env,
    materialized,
    runId,
    sourceResolvedExample: sourceExample.resolvedExample,
  })

  yield* validateExampleReceiptSizeEffect(receipt)

  return receipt
})

const materializeReferenceOrganizationEffect = Effect.fn(
  "cli.commands.examples.materializeReferenceOrganization.run"
)(function* (options: ExamplesMaterializeReferenceOrganizationOptions) {
  const env = yield* resolveMaterializerEnvEffect(options.env)
  if (
    options.allowLocalPassword !== true ||
    env.HARNESS_REFERENCE_ORGANIZATION_PASSWORD === undefined ||
    env.HARNESS_REFERENCE_ORGANIZATION_PASSWORD.length === 0
  ) {
    return yield* Effect.fail(
      new ExamplesMaterializerCommandError({
        code: "EXAMPLES_REFERENCE_PASSWORD_OPT_IN_REQUIRED",
        message:
          "Set HARNESS_REFERENCE_ORGANIZATION_PASSWORD and pass --allow-local-password to create local sign-in credentials.",
      })
    )
  }
  const password = env.HARNESS_REFERENCE_ORGANIZATION_PASSWORD
  yield* validateReferenceOrganizationPasswordEffect(password)
  const signInUrl = yield* resolveReferenceOrganizationSignInUrlEffect(env.HARNESS_APP_URL)
  yield* validateExampleReceiptStringEffect("signInUrl", signInUrl)
  const target = yield* createArtifactWorkflowMaterializerTargetEffect({
    databaseUrl: env.DATABASE_URL,
    harnessDatabaseName: env.HARNESS_DATABASE_NAME,
    harnessWorkspace: env.HARNESS_WORKSPACE,
    nodeEnv: env.NODE_ENV,
    vercelEnv: env.VERCEL_ENV,
  })
  const runId = yield* resolveReferenceOrganizationRunIdEffect(options.runId)
  yield* validateCurrentWorktreeDatabaseTargetEffect(
    env.DATABASE_URL,
    env.HARNESS_WORKSPACE,
    env.HARNESS_APP_URL
  )
  const sourceExample = yield* createExampleEffect({
    name: "reference-organization",
    referenceOrganization: { scopeId: runId },
  })
  const materialize = options.examplesLocalAdapter?.materializeEffect
  const loadDb = options.examplesLocalAdapter?.loadDbClientEffect
  const input = (dbClient: unknown) => ({
    dbClient,
    password,
    replaceExisting: options.replaceExisting,
    runId,
    signInUrl,
    sourceResolvedExample: sourceExample.resolvedExample,
    target,
  })
  const materialized = materialize
    ? loadDb
      ? yield* materialize(input(yield* loadDb()))
      : yield* withOwnedDbClientEffect((dbClient) => materialize(input(dbClient)))
    : yield* withOwnedDbClientEffect((dbClient) =>
        materializeReferenceOrganizationExampleEffect({ ...input(dbClient), dbClient })
      )
  const cleanup = yield* projectResolvedExampleForMaterializationEffect(
    materialized.resolvedExample
  )
  const receipt = {
    actors: materialized.actors,
    cleanup,
    contractVersion: 1 as const,
    environment: {
      harnessWorkspace: env.HARNESS_WORKSPACE,
      nodeEnv: env.NODE_ENV ?? null,
      safety: "local-development-only" as const,
      vercelEnv: env.VERCEL_ENV ?? null,
    },
    example: {
      materializedResolvedExampleId: materialized.resolvedExample.id,
      name: sourceExample.resolvedExample.name,
      sourceResolvedExampleId: sourceExample.resolvedExample.id,
    },
    runId,
    signInUrl,
  }
  yield* validateExampleReceiptSizeEffect(receipt)
  return receipt
})

const cleanupArtifactWorkflowEffect = Effect.fn(
  "cli.commands.examples.cleanupArtifactWorkflow.run"
)(function* (options: ExamplesCleanupArtifactWorkflowOptions) {
  const examplesLocalAdapter = options.examplesLocalAdapter
  const env = yield* resolveMaterializerEnvEffect(options.env)
  const target = yield* createArtifactWorkflowMaterializerTargetEffect({
    databaseUrl: env.DATABASE_URL,
    harnessDatabaseName: env.HARNESS_DATABASE_NAME,
    harnessWorkspace: env.HARNESS_WORKSPACE,
    nodeEnv: env.NODE_ENV,
    vercelEnv: env.VERCEL_ENV,
  })
  const receipt = yield* resolveCleanupReceiptEffect(options.receiptJson)
  const runId = yield* resolveRunIdEffect(receipt.runId)
  yield* validateCurrentWorktreeDatabaseTargetEffect(env.DATABASE_URL, env.HARNESS_WORKSPACE)
  const customCleanupEffect = examplesLocalAdapter?.cleanupEffect
  const customLoadDbClientEffect = examplesLocalAdapter?.loadDbClientEffect

  if (customCleanupEffect) {
    if (customLoadDbClientEffect) {
      return yield* customCleanupEffect({
        dbClient: yield* customLoadDbClientEffect(),
        projection: receipt.cleanup,
        runId,
        target,
      })
    }

    return yield* withOwnedDbClientEffect((dbClient) =>
      customCleanupEffect({
        dbClient,
        projection: receipt.cleanup,
        runId,
        target,
      })
    )
  }

  return yield* withOwnedDbClientEffect((dbClient) =>
    cleanupArtifactWorkflowExampleEffect({
      dbClient,
      projection: receipt.cleanup,
      runId,
      target,
    })
  )
})

const cleanupReferenceOrganizationEffect = Effect.fn(
  "cli.commands.examples.cleanupReferenceOrganization.run"
)(function* (options: ExamplesCleanupReferenceOrganizationOptions) {
  const env = yield* resolveMaterializerEnvEffect(options.env)
  const target = yield* createArtifactWorkflowMaterializerTargetEffect({
    databaseUrl: env.DATABASE_URL,
    harnessDatabaseName: env.HARNESS_DATABASE_NAME,
    harnessWorkspace: env.HARNESS_WORKSPACE,
    nodeEnv: env.NODE_ENV,
    vercelEnv: env.VERCEL_ENV,
  })
  const receipt = yield* resolveCleanupReceiptEffect(options.receiptJson)
  const runId = yield* resolveReferenceOrganizationRunIdEffect(receipt.runId)
  yield* validateCurrentWorktreeDatabaseTargetEffect(env.DATABASE_URL, env.HARNESS_WORKSPACE)
  if (receipt.environment?.harnessWorkspace !== env.HARNESS_WORKSPACE) {
    return yield* Effect.fail(
      new ExamplesMaterializerCommandError({
        code: "EXAMPLES_CLEANUP_RECEIPT_WORKSPACE_MISMATCH",
        message:
          "Reference organization cleanup requires a receipt emitted for the current harness workspace.",
      })
    )
  }
  const cleanup = options.examplesLocalAdapter?.cleanupEffect
  const loadDb = options.examplesLocalAdapter?.loadDbClientEffect

  if (cleanup) {
    return loadDb
      ? yield* cleanup({
          dbClient: yield* loadDb(),
          projection: receipt.cleanup,
          runId,
          target,
        })
      : yield* withOwnedDbClientEffect((dbClient) =>
          cleanup({ dbClient, projection: receipt.cleanup, runId, target })
        )
  }

  return yield* withOwnedDbClientEffect((dbClient) =>
    cleanupReferenceOrganizationExampleEffect({
      dbClient,
      projection: receipt.cleanup,
      runId,
      target,
    })
  )
})

const validateCurrentWorktreeDatabaseTargetEffect = Effect.fn(
  "cli.commands.examples.validateCurrentWorktreeDatabaseTarget"
)(function* (databaseUrl: string, harnessWorkspace?: string, appUrl?: string) {
  yield* Effect.try({
    try: () => {
      assertCurrentWorktreeDatabaseTarget({ appUrl, databaseUrl, harnessWorkspace })
    },
    catch: (cause) =>
      new ExamplesMaterializerCommandError({
        cause,
        code: "EXAMPLES_MATERIALIZER_TARGET_NOT_CURRENT_WORKTREE",
        message:
          "Example writes require the harness-selected current-worktree database. Run `pnpm runtime:setup` and `pnpm db:setup`.",
      }),
  })
})

const resolveCleanupReceiptEffect = Effect.fn("cli.commands.examples.decodeCleanupReceipt")(
  function* (receiptJson: string | undefined) {
    if (receiptJson === undefined || receiptJson.length === 0) {
      return yield* Effect.fail(
        new ExamplesMaterializerCommandError({
          code: "EXAMPLES_CLEANUP_RECEIPT_REQUIRED",
          message: "Pass the materializer receipt data as --receipt-json.",
        })
      )
    }

    if (getJsonByteLength(receiptJson) > exampleCleanupReceiptMaxSerializedBytes) {
      return yield* Effect.fail(
        new ExamplesMaterializerCommandError({
          code: "EXAMPLES_CLEANUP_RECEIPT_TOO_LARGE",
          message: `Expected --receipt-json to be at most ${exampleCleanupReceiptMaxSerializedBytes} bytes.`,
        })
      )
    }

    const parsed = yield* Effect.try({
      try: (): unknown => JSON.parse(receiptJson),
      catch: (cause) =>
        new ExamplesMaterializerCommandError({
          cause,
          code: "EXAMPLES_CLEANUP_RECEIPT_INVALID",
          message: "Expected --receipt-json to contain valid materializer receipt JSON.",
        }),
    })

    return yield* Schema.decodeUnknownEffect(exampleCleanupReceiptSchema)(parsed).pipe(
      Effect.mapError(
        (cause) =>
          new ExamplesMaterializerCommandError({
            cause,
            code: "EXAMPLES_CLEANUP_RECEIPT_INVALID",
            message: cause.message,
          })
      )
    )
  }
)

const validateExampleReceiptSizeEffect = Effect.fn("cli.commands.examples.validateReceiptSize")(
  function* (receipt: ExampleMaterializationReceipt) {
    if (getJsonByteLength(JSON.stringify(receipt)) > exampleCleanupReceiptMaxSerializedBytes) {
      return yield* Effect.fail(
        new ExamplesMaterializerCommandError({
          code: "EXAMPLES_MATERIALIZER_RECEIPT_TOO_LARGE",
          message: `Materializer receipt exceeds ${exampleCleanupReceiptMaxSerializedBytes} serialized bytes.`,
        })
      )
    }
  }
)

const validateExampleReceiptStringEffect = Effect.fn("cli.commands.examples.validateReceiptString")(
  function* (field: string, value: string) {
    if (value.length > exampleMaterializationProjectionLimits.maxStringLength) {
      return yield* Effect.fail(
        new ExamplesMaterializerCommandError({
          code: "EXAMPLES_MATERIALIZER_RECEIPT_TOO_LARGE",
          message: `Materializer receipt field ${field} exceeds ${exampleMaterializationProjectionLimits.maxStringLength} characters.`,
        })
      )
    }
  }
)

function getJsonByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength
}

function resolveMaterializerEnvEffect(
  env: NodeJS.ProcessEnv | undefined
): Effect.Effect<CliMaterializerEnv, ExamplesMaterializerCommandError> {
  return Effect.try({
    try: () => createCliMaterializerEnv(env),
    catch: (cause) =>
      new ExamplesMaterializerCommandError({
        cause,
        code: "EXAMPLES_MATERIALIZER_ENV_INVALID",
        message: cause instanceof Error ? cause.message : String(cause),
      }),
  })
}

function resolveReferenceOrganizationSignInUrlEffect(
  appUrl: string | undefined
): Effect.Effect<string, ExamplesMaterializerCommandError> {
  return Effect.try({
    try: () => {
      const resolvedAppUrl = new URL(appUrl ?? "")
      if (resolvedAppUrl.protocol !== "http:" && resolvedAppUrl.protocol !== "https:") {
        throw new TypeError("HARNESS_APP_URL must use HTTP or HTTPS.")
      }
      if (resolvedAppUrl.username.length > 0 || resolvedAppUrl.password.length > 0) {
        throw new TypeError("HARNESS_APP_URL must not contain credentials.")
      }

      return new URL("/sign-in", resolvedAppUrl).toString()
    },
    catch: (cause) =>
      new ExamplesMaterializerCommandError({
        cause,
        code: "EXAMPLES_MATERIALIZER_ENV_INVALID",
        message: [
          "Invalid examples materializer environment.",
          "Run `pnpm runtime:setup` and `pnpm db:setup` before materializing examples.",
          "- HARNESS_APP_URL: Expected an HTTP(S) URL without credentials",
        ].join("\n"),
      }),
  })
}

function validateReferenceOrganizationPasswordEffect(
  password: string
): Effect.Effect<void, ExamplesMaterializerCommandError> {
  return password.length >= 8 && password.length <= 128
    ? Effect.void
    : Effect.fail(
        new ExamplesMaterializerCommandError({
          code: "EXAMPLES_MATERIALIZER_ENV_INVALID",
          message: [
            "Invalid examples materializer environment.",
            "Run `pnpm runtime:setup` and `pnpm db:setup` before materializing examples.",
            "- HARNESS_REFERENCE_ORGANIZATION_PASSWORD: Expected 8-128 characters",
          ].join("\n"),
        })
      )
}

function resolveRunIdEffect(
  runId: string | undefined,
  maxLength = 40
): Effect.Effect<string, ExamplesMaterializerCommandError> {
  const resolvedRunId = runId ?? createDefaultRunId()

  return materializerRunIdPattern.test(resolvedRunId) && resolvedRunId.length <= maxLength
    ? Effect.succeed(resolvedRunId)
    : Effect.fail(
        new ExamplesMaterializerCommandError({
          code: "EXAMPLES_MATERIALIZER_RUN_ID_INVALID",
          message: `Expected --run-id to contain 3-${maxLength} lowercase letters, numbers, or dashes, starting with a letter or number.`,
        })
      )
}

const materializerRunIdPattern = /^[a-z0-9][a-z0-9-]{2,39}$/

function resolveReferenceOrganizationRunIdEffect(
  runId: string | undefined
): Effect.Effect<string, ExamplesMaterializerCommandError> {
  const resolvedRunId = runId ?? createDefaultReferenceOrganizationRunId()

  return referenceOrganizationRunIdPattern.test(resolvedRunId) &&
    resolvedRunId.length >= 3 &&
    resolvedRunId.length <= 32
    ? Effect.succeed(resolvedRunId)
    : Effect.fail(
        new ExamplesMaterializerCommandError({
          code: "EXAMPLES_MATERIALIZER_RUN_ID_INVALID",
          message:
            "Expected --run-id to contain 3-32 lowercase letters or numbers separated by single dashes, starting and ending with a letter or number.",
        })
      )
}

const referenceOrganizationRunIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function createDefaultRunId(): string {
  const timestamp = new Date().toISOString().replaceAll(/\D/g, "").slice(0, 14)

  return `run-${timestamp}`
}

function createDefaultReferenceOrganizationRunId(): string {
  const timestamp = new Date().toISOString().replaceAll(/\D/g, "").slice(0, 14)
  const entropy = crypto.randomUUID().slice(0, 8)

  return `run-${timestamp}-${entropy}`
}

function loadDbClientEffect(): Effect.Effect<DbClientModule, ExamplesMaterializerCommandError> {
  return Effect.tryPromise({
    try: () => import("@repo/db/client"),
    catch: (cause) =>
      new ExamplesMaterializerCommandError({
        cause,
        code: "EXAMPLES_MATERIALIZER_DB_CLIENT_LOAD_FAILED",
        message: cause instanceof Error ? cause.message : String(cause),
      }),
  })
}

function withOwnedDbClientEffect<A, E>(
  use: (dbClient: DbClientModule) => Effect.Effect<A, E>
): Effect.Effect<A, E | ExamplesMaterializerCommandError> {
  return Effect.scoped(
    Effect.acquireRelease(loadDbClientEffect(), (dbClient) =>
      Effect.promise(() => dbClient.pool.end())
    ).pipe(Effect.flatMap(use))
  )
}

function createReceipt(input: {
  readonly cleanup: ExampleMaterializationProjection
  readonly env: CliMaterializerEnv
  readonly materialized: MaterializedArtifactWorkflowReceiptSource
  readonly runId: string
  readonly sourceResolvedExample: ResolvedExample
}): ExampleMaterializationReceipt {
  return {
    contractVersion: 1,
    cleanup: input.cleanup,
    environment: {
      harnessWorkspace: input.env.HARNESS_WORKSPACE,
      nodeEnv: input.env.NODE_ENV ?? null,
      safety: "local-development-only",
      vercelEnv: input.env.VERCEL_ENV ?? null,
    },
    example: {
      materializedResolvedExampleId: input.materialized.resolvedExample.id,
      name: input.sourceResolvedExample.name,
      sourceResolvedExampleId: input.sourceResolvedExample.id,
    },
    runId: input.runId,
  }
}
