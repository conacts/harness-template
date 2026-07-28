import { and, eq, isNull, type InferSelectModel } from "drizzle-orm"
import { Effect } from "effect"

import { aiGeneration, workspace } from "@repo/db/schema"
import type { DatabaseRepositoryExecutor, DefaultDatabaseExecutor } from "@repo/db/transaction"

import { AiRepositoryError } from "./errors.js"

export type AiGenerationRecord = InferSelectModel<typeof aiGeneration>

type AiDatabase = DatabaseRepositoryExecutor | DefaultDatabaseExecutor

export type CreateAiGenerationRecordInput = {
  readonly correlationId?: string | null
  readonly createdAt?: Date
  readonly createdByUserId?: string | null
  readonly id: string
  readonly idempotencyKey?: string | null
  readonly inputHash?: string | null
  readonly mode: AiGenerationRecord["mode"]
  readonly model: string
  readonly modelProfile: string
  readonly operationKind: AiGenerationRecord["operationKind"]
  readonly organizationId: string
  readonly promptId?: string | null
  readonly promptVersion?: string | null
  readonly provider: string
  readonly providerMetadataJson?: AiGenerationRecord["providerMetadataJson"]
  readonly redactedInputJson?: AiGenerationRecord["redactedInputJson"]
  readonly requestId?: string | null
  readonly startedAt?: Date | null
  readonly status?: AiGenerationRecord["status"]
  readonly updatedAt?: Date
  readonly workflowRunId?: string | null
  readonly workspaceId?: string | null
}

export type CompleteAiGenerationRecordInput = {
  readonly generationId: string
  readonly organizationId: string
  readonly values: {
    readonly completedAt: Date
    readonly inputTokens?: number | null
    readonly latencyMs?: number | null
    readonly outputHash?: string | null
    readonly outputTokens?: number | null
    readonly providerMetadataJson?: AiGenerationRecord["providerMetadataJson"]
    readonly redactedOutputJson?: AiGenerationRecord["redactedOutputJson"]
    readonly totalTokens?: number | null
  }
}

export type FailAiGenerationRecordInput = {
  readonly generationId: string
  readonly organizationId: string
  readonly values: {
    readonly errorCode?: string | null
    readonly errorMessage: string
    readonly failedAt: Date
    readonly providerMetadataJson?: AiGenerationRecord["providerMetadataJson"]
  }
}

export type AiWorkspaceOrganizationLinkInput = {
  readonly id: string
  readonly organizationId: string
}

export type AiGenerationScopeInput = {
  readonly generationId: string
  readonly organizationId: string
  readonly workspaceId: string | null
}

export type AiGenerationRepository = {
  readonly aiGenerationBelongsToScopeEffect: (
    input: AiGenerationScopeInput
  ) => Effect.Effect<boolean, AiRepositoryError>
  readonly aiWorkspaceBelongsToOrganizationEffect: (
    input: AiWorkspaceOrganizationLinkInput
  ) => Effect.Effect<boolean, AiRepositoryError>
  readonly completeGenerationEffect: (
    input: CompleteAiGenerationRecordInput
  ) => Effect.Effect<AiGenerationRecord | null, AiRepositoryError>
  readonly createGenerationEffect: (
    input: CreateAiGenerationRecordInput
  ) => Effect.Effect<AiGenerationRecord, AiRepositoryError>
  readonly failGenerationEffect: (
    input: FailAiGenerationRecordInput
  ) => Effect.Effect<AiGenerationRecord | null, AiRepositoryError>
}

export function createDrizzleAiGenerationRepository(database: AiDatabase): AiGenerationRepository {
  const aiGenerationBelongsToScopeEffect = Effect.fn("ai.repository.generationBelongsToScope")(
    function* (input: AiGenerationScopeInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .select({ id: aiGeneration.id })
            .from(aiGeneration)
            .where(
              and(
                eq(aiGeneration.id, input.generationId),
                eq(aiGeneration.organizationId, input.organizationId),
                input.workspaceId === null
                  ? isNull(aiGeneration.workspaceId)
                  : eq(aiGeneration.workspaceId, input.workspaceId)
              )
            )
            .limit(1),
        catch: (cause) =>
          new AiRepositoryError({
            cause,
            operation: "generationBelongsToScope",
          }),
      })

      return rows.length > 0
    }
  )

  const aiWorkspaceBelongsToOrganizationEffect = Effect.fn(
    "ai.repository.workspaceBelongsToOrganization"
  )(function* (input: AiWorkspaceOrganizationLinkInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select({
            id: workspace.id,
          })
          .from(workspace)
          .where(
            and(eq(workspace.id, input.id), eq(workspace.organizationId, input.organizationId))
          )
          .limit(1),
      catch: (cause) =>
        new AiRepositoryError({
          cause,
          operation: "workspaceBelongsToOrganization",
        }),
    })

    return rows.length > 0
  })

  const createGenerationEffect = Effect.fn("ai.repository.createGeneration")(function* (
    input: CreateAiGenerationRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(aiGeneration).values(input).returning(),
      catch: (cause) =>
        new AiRepositoryError({
          cause,
          operation: "createGeneration",
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "AI generation insert did not return a row.",
      operation: "createGeneration",
    })
  })

  const completeGenerationEffect = Effect.fn("ai.repository.completeGeneration")(function* (
    input: CompleteAiGenerationRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(aiGeneration)
          .set({
            ...input.values,
            failedAt: null,
            status: "completed",
          })
          .where(
            and(
              eq(aiGeneration.id, input.generationId),
              eq(aiGeneration.organizationId, input.organizationId)
            )
          )
          .returning(),
      catch: (cause) =>
        new AiRepositoryError({
          cause,
          operation: "completeGeneration",
        }),
    })

    return rows[0] ?? null
  })

  const failGenerationEffect = Effect.fn("ai.repository.failGeneration")(function* (
    input: FailAiGenerationRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(aiGeneration)
          .set({
            ...input.values,
            completedAt: null,
            status: "failed",
          })
          .where(
            and(
              eq(aiGeneration.id, input.generationId),
              eq(aiGeneration.organizationId, input.organizationId)
            )
          )
          .returning(),
      catch: (cause) =>
        new AiRepositoryError({
          cause,
          operation: "failGeneration",
        }),
    })

    return rows[0] ?? null
  })

  return {
    aiGenerationBelongsToScopeEffect,
    aiWorkspaceBelongsToOrganizationEffect,
    completeGenerationEffect,
    createGenerationEffect,
    failGenerationEffect,
  }
}

export const createDefaultAiGenerationRepositoryEffect = Effect.fn("ai.repository.createDefault")(
  function* () {
    const { db } = yield* Effect.tryPromise({
      try: () => import("@repo/db/client"),
      catch: (cause) =>
        new AiRepositoryError({
          cause,
          operation: "createDefaultAiGenerationRepository",
        }),
    })

    return createDrizzleAiGenerationRepository(db)
  }
)

function requireSingleRecord<T>(
  rows: readonly T[],
  args: {
    readonly message: string
    readonly operation: string
  }
): Effect.Effect<T, AiRepositoryError> {
  const row = rows[0]

  if (row === undefined) {
    return Effect.fail(
      new AiRepositoryError({
        cause: new Error(args.message),
        operation: args.operation,
      })
    )
  }

  return Effect.succeed(row)
}
