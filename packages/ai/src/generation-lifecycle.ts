import { Effect } from "effect"

import type { AiGenerationMetadata } from "@repo/db/schema"

import type { AiAuditContext } from "./audit/index.js"
import {
  recordAiGenerationCompletedAuditEffect,
  recordAiGenerationFailedAuditEffect,
  recordAiGenerationStartedAuditEffect,
} from "./audit/index.js"
import {
  AiGenerationNotFoundError,
  AiInputError,
  AiProviderError,
  type AiRepositoryError,
  type AiServiceError,
} from "./errors.js"
import { snapshotAiGenerationMetadata } from "./metadata.js"
import type { AiOperationKind, AiOperationMode } from "./operations.js"
import type { AiTokenUsage } from "./provider.js"
import type { AiGenerationRecord, AiGenerationRepository } from "./repository.js"
import type { RunAiLifecycleTransactionEffect } from "./service/transactions/index.js"

export type NormalizedGenerationInput = {
  readonly correlationId: string | null
  readonly createdByUserId: string | null
  readonly idempotencyKey: string | null
  readonly inputHash: string
  readonly modelProfile: string
  readonly organizationId: string
  readonly prompt: string
  readonly promptId: string | null
  readonly promptVersion: string | null
  readonly redactedInputJson: AiGenerationMetadata
  readonly requestId: string | null
  readonly workflowRunId: string | null
  readonly workspaceId: string | null
}

export type AiGenerationLifecycleCompletion<TResult> = {
  readonly createResult: (generation: AiGenerationRecord) => TResult
  readonly outputHash: string
  readonly outputMetadata: AiGenerationMetadata
  readonly usage: AiTokenUsage | undefined
}

type ExecuteAiGenerationLifecycleArgs<TResult, TProviderResult> = {
  readonly auditContext: AiAuditContext
  readonly createCompletionEffect: (
    providerResult: TProviderResult
  ) => Effect.Effect<AiGenerationLifecycleCompletion<TResult>, AiServiceError>
  readonly generationId: string
  readonly getProviderMetadata: (providerResult: TProviderResult) => AiGenerationMetadata | null
  readonly input: NormalizedGenerationInput
  readonly model: string
  readonly now: () => Date
  readonly operationKind: AiOperationKind
  readonly providerIdentity: {
    readonly mode: AiOperationMode
    readonly name: string
  }
  readonly runLifecycleTransactionEffect: RunAiLifecycleTransactionEffect
  readonly runProviderEffect: (input: {
    readonly generation: AiGenerationRecord
  }) => Effect.Effect<TProviderResult, AiServiceError>
}

type StartedAiGeneration = {
  readonly generation: AiGenerationRecord
  readonly startedAt: Date
}

export function executeAiGenerationLifecycleEffect<TResult, TProviderResult>(
  args: ExecuteAiGenerationLifecycleArgs<TResult, TProviderResult>
): Effect.Effect<TResult, AiServiceError> {
  return Effect.gen(function* () {
    const auditContext = args.auditContext
    const started = yield* startGenerationEffect(args)
    const pendingGeneration = started.generation

    const providerResult = yield* args
      .runProviderEffect({
        generation: pendingGeneration,
      })
      .pipe(
        Effect.catch((error) =>
          markGenerationFailedEffect({
            auditContext,
            error,
            generationId: pendingGeneration.id,
            organizationId: args.input.organizationId,
            now: args.now,
            providerMetadata: null,
            runLifecycleTransactionEffect: args.runLifecycleTransactionEffect,
          })
        )
      )

    const providerMetadata = yield* snapshotProviderMetadataEffect({
      getProviderMetadata: args.getProviderMetadata,
      providerName: args.providerIdentity.name,
      providerResult,
    }).pipe(
      Effect.catch((error) =>
        markGenerationFailedEffect({
          auditContext,
          error,
          generationId: pendingGeneration.id,
          organizationId: args.input.organizationId,
          now: args.now,
          providerMetadata: null,
          runLifecycleTransactionEffect: args.runLifecycleTransactionEffect,
        })
      )
    )

    const completion = yield* args.createCompletionEffect(providerResult).pipe(
      Effect.catch((error) =>
        markGenerationFailedEffect({
          auditContext,
          error,
          generationId: pendingGeneration.id,
          organizationId: args.input.organizationId,
          now: args.now,
          providerMetadata,
          runLifecycleTransactionEffect: args.runLifecycleTransactionEffect,
        })
      )
    )

    const completedGeneration = yield* completeGenerationEffect({
      auditContext,
      generationId: pendingGeneration.id,
      organizationId: args.input.organizationId,
      outputHash: completion.outputHash,
      outputMetadata: completion.outputMetadata,
      providerMetadata,
      runLifecycleTransactionEffect: args.runLifecycleTransactionEffect,
      startedAt: started.startedAt,
      now: args.now,
      usage: completion.usage,
    })

    return completion.createResult(completedGeneration)
  })
}

function startGenerationEffect<TResult, TProviderResult>(
  args: ExecuteAiGenerationLifecycleArgs<TResult, TProviderResult>
): Effect.Effect<StartedAiGeneration, AiServiceError> {
  const startedAt = new Date(args.now().getTime())
  const workspaceOwnershipInput =
    args.input.workspaceId !== null && args.input.workspaceId.length > 0
      ? {
          id: args.input.workspaceId,
          organizationId: args.input.organizationId,
        }
      : null
  const auditActor = args.auditContext.actor
  const auditEventContext = args.auditContext.context
  const createGenerationInput = {
    ...createBaseGenerationRecordInput({
      generationId: args.generationId,
      input: args.input,
      model: args.model,
      providerIdentity: args.providerIdentity,
      startedAt,
    }),
    operationKind: args.operationKind,
  } satisfies Parameters<AiGenerationRepository["createGenerationEffect"]>[0]

  return args.runLifecycleTransactionEffect(({ auditService, repository }) =>
    Effect.gen(function* () {
      if (workspaceOwnershipInput) {
        const belongsToOrganization =
          yield* repository.aiWorkspaceBelongsToOrganizationEffect(workspaceOwnershipInput)

        if (!belongsToOrganization) {
          return yield* Effect.fail(
            new AiInputError({
              field: "workspaceId",
              message: "workspaceId must reference a workspace owned by organizationId.",
            })
          )
        }
      }

      const generation = yield* repository.createGenerationEffect(createGenerationInput)

      yield* recordAiGenerationStartedAuditEffect(auditService, {
        actor: auditActor,
        context: auditEventContext,
        generation,
      })

      return {
        generation,
        startedAt,
      } satisfies StartedAiGeneration
    })
  )
}

function createBaseGenerationRecordInput(args: {
  readonly generationId: string
  readonly input: NormalizedGenerationInput
  readonly model: string
  readonly providerIdentity: {
    readonly mode: AiOperationMode
    readonly name: string
  }
  readonly startedAt: Date
}) {
  return {
    correlationId: args.input.correlationId,
    createdAt: args.startedAt,
    createdByUserId: args.input.createdByUserId,
    id: args.generationId,
    idempotencyKey: args.input.idempotencyKey,
    inputHash: args.input.inputHash,
    mode: args.providerIdentity.mode,
    model: args.model,
    modelProfile: args.input.modelProfile,
    organizationId: args.input.organizationId,
    promptId: args.input.promptId,
    promptVersion: args.input.promptVersion,
    provider: args.providerIdentity.name,
    redactedInputJson: args.input.redactedInputJson,
    requestId: args.input.requestId,
    startedAt: args.startedAt,
    status: "pending",
    updatedAt: args.startedAt,
    workflowRunId: args.input.workflowRunId,
    workspaceId: args.input.workspaceId,
  } satisfies Omit<Parameters<AiGenerationRepository["createGenerationEffect"]>[0], "operationKind">
}

function completeGenerationEffect(args: {
  readonly auditContext: AiAuditContext
  readonly generationId: string
  readonly now: () => Date
  readonly organizationId: string
  readonly outputHash: string
  readonly outputMetadata: AiGenerationMetadata
  readonly providerMetadata: AiGenerationMetadata | null
  readonly runLifecycleTransactionEffect: RunAiLifecycleTransactionEffect
  readonly startedAt: Date
  readonly usage: AiTokenUsage | undefined
}): Effect.Effect<
  AiGenerationRecord,
  AiGenerationNotFoundError | AiRepositoryError | AiServiceError
> {
  const completedAt = new Date(args.now().getTime())
  const auditActor = args.auditContext.actor
  const auditEventContext = args.auditContext.context
  const generationId = args.generationId
  const completeGenerationInput = {
    generationId: args.generationId,
    organizationId: args.organizationId,
    values: {
      completedAt,
      inputTokens: args.usage?.inputTokens ?? null,
      latencyMs: Math.max(0, completedAt.getTime() - args.startedAt.getTime()),
      outputHash: args.outputHash,
      outputTokens: args.usage?.outputTokens ?? null,
      providerMetadataJson: args.providerMetadata,
      redactedOutputJson: args.outputMetadata,
      totalTokens: args.usage?.totalTokens ?? null,
    },
  } satisfies Parameters<AiGenerationRepository["completeGenerationEffect"]>[0]

  return args.runLifecycleTransactionEffect(({ auditService, repository }) =>
    Effect.gen(function* () {
      const generation = yield* repository.completeGenerationEffect(completeGenerationInput)

      if (!generation) {
        return yield* Effect.fail(new AiGenerationNotFoundError({ generationId }))
      }

      yield* recordAiGenerationCompletedAuditEffect(auditService, {
        actor: auditActor,
        context: auditEventContext,
        generation,
      })

      return generation
    })
  )
}

function markGenerationFailedEffect(args: {
  readonly auditContext: AiAuditContext
  readonly error: AiServiceError
  readonly generationId: string
  readonly now: () => Date
  readonly organizationId: string
  readonly providerMetadata: AiGenerationMetadata | null
  readonly runLifecycleTransactionEffect: RunAiLifecycleTransactionEffect
}): Effect.Effect<never, AiGenerationNotFoundError | AiRepositoryError | AiServiceError> {
  const failedAt = new Date(args.now().getTime())
  const auditActor = args.auditContext.actor
  const auditEventContext = args.auditContext.context
  const generationId = args.generationId
  const serviceError = args.error
  const failGenerationInput = {
    generationId: args.generationId,
    organizationId: args.organizationId,
    values: {
      errorCode: args.error._tag,
      errorMessage: args.error.message,
      failedAt,
      providerMetadataJson: args.providerMetadata,
    },
  } satisfies Parameters<AiGenerationRepository["failGenerationEffect"]>[0]

  return args
    .runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const generation = yield* repository.failGenerationEffect(failGenerationInput)

        if (!generation) {
          return yield* Effect.fail(new AiGenerationNotFoundError({ generationId }))
        }

        yield* recordAiGenerationFailedAuditEffect(auditService, {
          actor: auditActor,
          context: auditEventContext,
          generation,
        })

        return generation
      })
    )
    .pipe(Effect.flatMap(() => Effect.fail(serviceError)))
}

const snapshotProviderMetadataEffect = Effect.fn("ai.lifecycle.snapshotProviderMetadata")(
  function* <TProviderResult>(args: {
    readonly getProviderMetadata: (providerResult: TProviderResult) => AiGenerationMetadata | null
    readonly providerName: string
    readonly providerResult: TProviderResult
  }) {
    return yield* Effect.try({
      try: () => snapshotAiGenerationMetadata(args.getProviderMetadata(args.providerResult)),
      catch: () =>
        new AiProviderError({
          cause: new TypeError("AI provider metadata must contain only JSON-safe values."),
          operation: "snapshotMetadata",
          provider: args.providerName,
        }),
    })
  }
)
