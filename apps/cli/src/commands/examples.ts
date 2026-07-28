import { createExampleEffect, type ResolvedExample } from "@repo/examples"
import {
  cleanupArtifactWorkflowExampleEffect,
  createArtifactWorkflowMaterializerTargetEffect,
  exampleMaterializationProjectionSchema,
  exampleMaterializationProjectionLimits,
  materializeArtifactWorkflowExampleEffect,
  projectResolvedExampleForMaterializationEffect,
  type ArtifactWorkflowMaterializerTarget,
  type DbClientModule,
  type ExampleCleanupSummary,
  type ExampleMaterializationProjection,
} from "@repo/examples/local"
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

const materializeArtifactWorkflowEffect = Effect.fn(
  "cli.commands.examples.materializeArtifactWorkflow.run"
)(function* (options: ExamplesMaterializeArtifactWorkflowOptions) {
  const examplesLocalAdapter = options.examplesLocalAdapter
  const env = yield* resolveMaterializerEnvEffect(options.env)
  const target = yield* createArtifactWorkflowMaterializerTargetEffect({
    databaseUrl: env.DATABASE_URL,
    harnessWorkspace: env.HARNESS_WORKSPACE,
    nodeEnv: env.NODE_ENV,
    vercelEnv: env.VERCEL_ENV,
  })

  const runId = yield* resolveRunIdEffect(options.runId)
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

const cleanupArtifactWorkflowEffect = Effect.fn(
  "cli.commands.examples.cleanupArtifactWorkflow.run"
)(function* (options: ExamplesCleanupArtifactWorkflowOptions) {
  const examplesLocalAdapter = options.examplesLocalAdapter
  const env = yield* resolveMaterializerEnvEffect(options.env)
  const target = yield* createArtifactWorkflowMaterializerTargetEffect({
    databaseUrl: env.DATABASE_URL,
    harnessWorkspace: env.HARNESS_WORKSPACE,
    nodeEnv: env.NODE_ENV,
    vercelEnv: env.VERCEL_ENV,
  })
  const receipt = yield* resolveCleanupReceiptEffect(options.receiptJson)
  const runId = yield* resolveRunIdEffect(receipt.runId)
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

function resolveRunIdEffect(
  runId: string | undefined
): Effect.Effect<string, ExamplesMaterializerCommandError> {
  const resolvedRunId = runId ?? createDefaultRunId()

  return materializerRunIdPattern.test(resolvedRunId)
    ? Effect.succeed(resolvedRunId)
    : Effect.fail(
        new ExamplesMaterializerCommandError({
          code: "EXAMPLES_MATERIALIZER_RUN_ID_INVALID",
          message:
            "Expected --run-id to contain 3-40 lowercase letters, numbers, or dashes, starting with a letter or number.",
        })
      )
}

const materializerRunIdPattern = /^[a-z0-9][a-z0-9-]{2,39}$/

function createDefaultRunId(): string {
  const timestamp = new Date().toISOString().replaceAll(/\D/g, "").slice(0, 14)

  return `run-${timestamp}`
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
