import { createExampleEffect, type ResolvedExample } from "@repo/examples"
import {
  materializeArtifactWorkflowExampleEffect,
  type DbClientModule,
} from "@repo/examples/testing"
import { Data, Effect } from "effect"

import { createCliMaterializerEnv, type CliMaterializerEnv } from "../env.js"
import { success, type CliResult } from "../output.js"
import { commandFailure, type CommandOptions } from "./shared.js"

export type ExamplesMaterializeArtifactWorkflowOptions = CommandOptions & {
  readonly examplesMaterializer?: ExamplesMaterializer
  readonly runId?: string
}

type ExamplesMaterializer = {
  readonly createSourceExampleEffect?: () => Effect.Effect<ExampleSource, unknown, never>
  readonly loadDbClientEffect?: () => Effect.Effect<unknown, unknown, never>
  readonly materializeEffect?: (
    input: ExamplesMaterializerInput
  ) => Effect.Effect<MaterializedArtifactWorkflowReceiptSource, unknown, never>
}

type ExamplesMaterializerInput = {
  readonly dbClient: unknown
  readonly onCreatedOrganizationId?: (organizationId: string) => void
  readonly onCreatedUserId?: (userId: string) => void
  readonly runId: string
  readonly sourceResolvedExample: ResolvedExample
}

export type ExampleMaterializationReceipt = {
  readonly cleanupHints: ResolvedExample["metadata"]["cleanupHints"]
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
  readonly resources: {
    readonly agentRunId: string
    readonly chatId: string
    readonly documentChunkIds: readonly string[]
    readonly documentId: string
    readonly evidenceClaimId: string
    readonly exportArtifactId: string
    readonly organizationId: string
    readonly storageObjectIds: readonly string[]
    readonly userId: string
    readonly workspaceId: string
  }
  readonly runId: string
}

type ExampleSource = {
  readonly resolvedExample: ResolvedExample
}

type MaterializedArtifactWorkflowReceiptSource = {
  readonly agentRun: { readonly id: string }
  readonly chat: { readonly id: string }
  readonly document: { readonly id: string }
  readonly documentChunks: readonly { readonly id: string }[]
  readonly evidenceClaim: { readonly id: string }
  readonly exportArtifact: { readonly id: string }
  readonly exportStorageObject: { readonly id: string }
  readonly organization: { readonly id: string }
  readonly resolvedExample: ResolvedExample
  readonly sourceStorageObject: { readonly id: string }
  readonly user: { readonly id: string }
  readonly workspace: { readonly id: string }
}

class ExamplesMaterializerCommandError extends Data.TaggedError(
  "ExamplesMaterializerCommandError"
)<{
  readonly cause?: unknown
  readonly code: string
  readonly message: string
}> {}

export function runExamplesMaterializeArtifactWorkflow(
  options: ExamplesMaterializeArtifactWorkflowOptions = {}
): Promise<CliResult<ExampleMaterializationReceipt>> {
  return Effect.runPromise(runExamplesMaterializeArtifactWorkflowEffect(options))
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

const materializeArtifactWorkflowEffect = Effect.fn(
  "cli.commands.examples.materializeArtifactWorkflow.run"
)(function* (options: ExamplesMaterializeArtifactWorkflowOptions) {
  const env = yield* resolveMaterializerEnvEffect(options.env)
  yield* requireSafeMaterializerEnvironmentEffect(env)

  const runId = yield* resolveRunIdEffect(options.runId)
  const sourceExample = yield* (
    options.examplesMaterializer?.createSourceExampleEffect?.() ??
      createExampleEffect({
        name: "artifact-workflow",
      })
  )
  const customMaterializeEffect = options.examplesMaterializer?.materializeEffect
  const materialized = customMaterializeEffect
    ? yield* customMaterializeEffect({
        dbClient: yield* (
          options.examplesMaterializer?.loadDbClientEffect?.() ?? loadDbClientEffect()
        ),
        runId,
        sourceResolvedExample: sourceExample.resolvedExample,
      })
    : yield* materializeArtifactWorkflowExampleEffect({
        dbClient: yield* loadDbClientEffect(),
        runId,
        sourceResolvedExample: sourceExample.resolvedExample,
      })

  return createReceipt({
    env,
    materialized,
    runId,
    sourceResolvedExample: sourceExample.resolvedExample,
  })
})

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

function requireSafeMaterializerEnvironmentEffect(
  env: CliMaterializerEnv
): Effect.Effect<void, ExamplesMaterializerCommandError> {
  if (
    env.NODE_ENV === "production" ||
    env.VERCEL_ENV === "preview" ||
    env.VERCEL_ENV === "production"
  ) {
    return Effect.fail(
      new ExamplesMaterializerCommandError({
        code: "EXAMPLES_MATERIALIZER_ENV_UNSAFE",
        message:
          "Refusing to materialize examples in a shared deployment environment. Use local, test, or development configuration.",
      })
    )
  }

  return Effect.void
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

function createReceipt(input: {
  readonly env: CliMaterializerEnv
  readonly materialized: MaterializedArtifactWorkflowReceiptSource
  readonly runId: string
  readonly sourceResolvedExample: ResolvedExample
}): ExampleMaterializationReceipt {
  return {
    cleanupHints: input.materialized.resolvedExample.metadata.cleanupHints,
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
    resources: {
      agentRunId: input.materialized.agentRun.id,
      chatId: input.materialized.chat.id,
      documentChunkIds: input.materialized.documentChunks.map((chunk) => chunk.id),
      documentId: input.materialized.document.id,
      evidenceClaimId: input.materialized.evidenceClaim.id,
      exportArtifactId: input.materialized.exportArtifact.id,
      organizationId: input.materialized.organization.id,
      storageObjectIds: [
        input.materialized.sourceStorageObject.id,
        input.materialized.exportStorageObject.id,
      ],
      userId: input.materialized.user.id,
      workspaceId: input.materialized.workspace.id,
    },
    runId: input.runId,
  }
}
