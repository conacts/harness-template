import type { AuditActor, AuditContext, AuditService } from "@repo/audit"
import { Effect } from "effect"

import { AiAuditRecordError } from "../errors.js"
import type { AiGenerationRecord } from "../repository.js"
import { aiAuditActions } from "./actions.js"

export type AiAuditContext = {
  readonly actor?: AuditActor
  readonly context?: AuditContext
}

export type ResolveAiAuditActorInput = AiAuditContext & {
  readonly createdByUserId?: string | null
}

export function resolveAiAuditActor(input: ResolveAiAuditActorInput): AuditActor {
  if (input.actor) {
    return input.actor
  }

  if (
    input.createdByUserId !== null &&
    input.createdByUserId !== undefined &&
    input.createdByUserId.length > 0
  ) {
    return {
      id: input.createdByUserId,
      type: "user",
    }
  }

  return {
    type: "system",
  }
}

export function recordAiGenerationStartedAuditEffect(
  auditService: AuditService,
  input: AiAuditContext & {
    readonly generation: AiGenerationRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: aiAuditActions.generationStarted,
      actor: resolveAiAuditActor({
        actor: input.actor,
        createdByUserId: input.generation.createdByUserId,
      }),
      context: resolveAiAuditContext(input),
      metadata: createBaseGenerationMetadata(input.generation),
      occurredAt: input.generation.startedAt ?? input.generation.createdAt,
      organizationId: input.generation.organizationId,
      outcome: "success",
      resource: {
        id: input.generation.id,
        type: "ai_generation",
      },
    })
    .pipe(Effect.mapError((cause) => new AiAuditRecordError({ cause })))
}

export function recordAiGenerationCompletedAuditEffect(
  auditService: AuditService,
  input: AiAuditContext & {
    readonly generation: AiGenerationRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: aiAuditActions.generationCompleted,
      actor: resolveAiAuditActor({
        actor: input.actor,
        createdByUserId: input.generation.createdByUserId,
      }),
      context: resolveAiAuditContext(input),
      metadata: {
        ...createBaseGenerationMetadata(input.generation),
        inputTokens: input.generation.inputTokens,
        latencyMs: input.generation.latencyMs,
        outputHash: input.generation.outputHash,
        outputTokens: input.generation.outputTokens,
        totalTokens: input.generation.totalTokens,
      },
      occurredAt: input.generation.completedAt ?? input.generation.updatedAt,
      organizationId: input.generation.organizationId,
      outcome: "success",
      resource: {
        id: input.generation.id,
        type: "ai_generation",
      },
    })
    .pipe(Effect.mapError((cause) => new AiAuditRecordError({ cause })))
}

export function recordAiGenerationFailedAuditEffect(
  auditService: AuditService,
  input: AiAuditContext & {
    readonly generation: AiGenerationRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: aiAuditActions.generationFailed,
      actor: resolveAiAuditActor({
        actor: input.actor,
        createdByUserId: input.generation.createdByUserId,
      }),
      context: resolveAiAuditContext(input),
      message: "AI generation failed.",
      metadata: {
        ...createBaseGenerationMetadata(input.generation),
        errorCode: input.generation.errorCode,
      },
      occurredAt: input.generation.failedAt ?? input.generation.updatedAt,
      organizationId: input.generation.organizationId,
      outcome: "failure",
      resource: {
        id: input.generation.id,
        type: "ai_generation",
      },
    })
    .pipe(Effect.mapError((cause) => new AiAuditRecordError({ cause })))
}

function resolveAiAuditContext(
  input: AiAuditContext & { readonly generation: AiGenerationRecord }
) {
  const context = {
    correlationId: input.context?.correlationId ?? input.generation.correlationId,
    idempotencyKey: input.context?.idempotencyKey ?? input.generation.idempotencyKey,
    requestId: input.context?.requestId ?? input.generation.requestId,
    workflowRunId: input.context?.workflowRunId ?? input.generation.workflowRunId,
  } satisfies AuditContext

  if (
    (context.correlationId === null || context.correlationId.length === 0) &&
    (context.idempotencyKey === null || context.idempotencyKey.length === 0) &&
    (context.requestId === null || context.requestId.length === 0) &&
    (context.workflowRunId === null || context.workflowRunId.length === 0)
  ) {
    return undefined
  }

  return context
}

function createBaseGenerationMetadata(generation: AiGenerationRecord) {
  return {
    inputHash: generation.inputHash,
    mode: generation.mode,
    model: generation.model,
    modelProfile: generation.modelProfile,
    operationKind: generation.operationKind,
    promptId: generation.promptId,
    promptVersion: generation.promptVersion,
    provider: generation.provider,
    status: generation.status,
    workspaceId: generation.workspaceId,
  }
}
