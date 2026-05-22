import { Effect } from "effect"

import { type AuditService } from "@repo/audit"
import type { AiGenerationMetadata } from "@repo/db/schema"

import type { AiAuditContext } from "./audit/index.js"
import {
  recordAiGenerationCompletedAuditEffect,
  recordAiGenerationFailedAuditEffect,
  recordAiGenerationStartedAuditEffect,
} from "./audit/index.js"
import { AiGenerationNotFoundError, AiRepositoryError, type AiServiceError } from "./errors.js"
import type { AiOperationKind } from "./operations.js"
import type { AiProvider, AiTokenUsage } from "./provider.js"
import type { AiGenerationRecord, AiGenerationRepository } from "./repository.js"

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
  readonly providerMetadata: AiGenerationMetadata | null
  readonly usage: AiTokenUsage | undefined
}

type ExecuteAiGenerationLifecycleArgs<TResult, TProviderResult> = {
  readonly auditContext: AiAuditContext
  readonly auditService: AuditService
  readonly createCompletionEffect: (
    providerResult: TProviderResult
  ) => Effect.Effect<AiGenerationLifecycleCompletion<TResult>, AiServiceError>
  readonly generationId: string
  readonly getProviderMetadata: (providerResult: TProviderResult) => AiGenerationMetadata | null
  readonly input: NormalizedGenerationInput
  readonly model: string
  readonly now: () => Date
  readonly operationKind: AiOperationKind
  readonly provider: AiProvider
  readonly repository: AiGenerationRepository
  readonly runProviderEffect: (input: {
    readonly generation: AiGenerationRecord
  }) => Effect.Effect<TProviderResult, AiServiceError>
}

export function executeAiGenerationLifecycleEffect<TResult, TProviderResult>(
  args: ExecuteAiGenerationLifecycleArgs<TResult, TProviderResult>
): Effect.Effect<TResult, AiServiceError> {
  return Effect.gen(function* () {
    const startedAt = args.now()
    const pendingGeneration = yield* args.repository.createGenerationEffect({
      ...createBaseGenerationRecordInput({
        generationId: args.generationId,
        input: args.input,
        model: args.model,
        provider: args.provider,
        startedAt,
      }),
      operationKind: args.operationKind,
    })

    yield* recordAiGenerationStartedAuditEffect(args.auditService, {
      actor: args.auditContext.actor,
      context: args.auditContext.context,
      generation: pendingGeneration,
    })

    const providerResult = yield* args
      .runProviderEffect({
        generation: pendingGeneration,
      })
      .pipe(
        Effect.catch((error) =>
          markGenerationFailedEffect(args.repository, {
            auditContext: args.auditContext,
            auditService: args.auditService,
            error,
            generationId: pendingGeneration.id,
            organizationId: args.input.organizationId,
            now: args.now,
            providerMetadata: null,
          })
        )
      )

    const completion = yield* args.createCompletionEffect(providerResult).pipe(
      Effect.catch((error) =>
        markGenerationFailedEffect(args.repository, {
          auditContext: args.auditContext,
          auditService: args.auditService,
          error,
          generationId: pendingGeneration.id,
          organizationId: args.input.organizationId,
          now: args.now,
          providerMetadata: args.getProviderMetadata(providerResult),
        })
      )
    )

    const completedGeneration = yield* completeGenerationEffect(args.repository, {
      generationId: pendingGeneration.id,
      organizationId: args.input.organizationId,
      outputHash: completion.outputHash,
      outputMetadata: completion.outputMetadata,
      providerMetadata: completion.providerMetadata,
      startedAt,
      now: args.now,
      usage: completion.usage,
    })

    yield* recordAiGenerationCompletedAuditEffect(args.auditService, {
      actor: args.auditContext.actor,
      context: args.auditContext.context,
      generation: completedGeneration,
    })

    return completion.createResult(completedGeneration)
  })
}

function createBaseGenerationRecordInput(args: {
  readonly generationId: string
  readonly input: NormalizedGenerationInput
  readonly model: string
  readonly provider: AiProvider
  readonly startedAt: Date
}) {
  return {
    correlationId: args.input.correlationId,
    createdAt: args.startedAt,
    createdByUserId: args.input.createdByUserId,
    id: args.generationId,
    idempotencyKey: args.input.idempotencyKey,
    inputHash: args.input.inputHash,
    mode: args.provider.mode,
    model: args.model,
    modelProfile: args.input.modelProfile,
    organizationId: args.input.organizationId,
    promptId: args.input.promptId,
    promptVersion: args.input.promptVersion,
    provider: args.provider.name,
    redactedInputJson: args.input.redactedInputJson,
    requestId: args.input.requestId,
    startedAt: args.startedAt,
    status: "pending",
    updatedAt: args.startedAt,
    workflowRunId: args.input.workflowRunId,
    workspaceId: args.input.workspaceId,
  } satisfies Omit<Parameters<AiGenerationRepository["createGenerationEffect"]>[0], "operationKind">
}

function completeGenerationEffect(
  repository: AiGenerationRepository,
  args: {
    readonly generationId: string
    readonly now: () => Date
    readonly organizationId: string
    readonly outputHash: string
    readonly outputMetadata: AiGenerationMetadata
    readonly providerMetadata: AiGenerationMetadata | null
    readonly startedAt: Date
    readonly usage: AiTokenUsage | undefined
  }
): Effect.Effect<AiGenerationRecord, AiGenerationNotFoundError | AiRepositoryError> {
  const completedAt = args.now()

  return repository
    .completeGenerationEffect({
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
    })
    .pipe(
      Effect.flatMap((generation) =>
        generation
          ? Effect.succeed(generation)
          : Effect.fail(new AiGenerationNotFoundError({ generationId: args.generationId }))
      )
    )
}

function markGenerationFailedEffect(
  repository: AiGenerationRepository,
  args: {
    readonly auditContext: AiAuditContext
    readonly auditService: AuditService
    readonly error: AiServiceError
    readonly generationId: string
    readonly now: () => Date
    readonly organizationId: string
    readonly providerMetadata: AiGenerationMetadata | null
  }
): Effect.Effect<never, AiGenerationNotFoundError | AiRepositoryError | AiServiceError> {
  return repository
    .failGenerationEffect({
      generationId: args.generationId,
      organizationId: args.organizationId,
      values: {
        errorCode: args.error._tag,
        errorMessage: args.error.message,
        failedAt: args.now(),
        providerMetadataJson: args.providerMetadata,
      },
    })
    .pipe(
      Effect.flatMap((generation) =>
        generation
          ? recordAiGenerationFailedAuditEffect(args.auditService, {
              actor: args.auditContext.actor,
              context: args.auditContext.context,
              generation,
            }).pipe(Effect.flatMap(() => Effect.fail(args.error)))
          : Effect.fail(new AiGenerationNotFoundError({ generationId: args.generationId }))
      )
    )
}
