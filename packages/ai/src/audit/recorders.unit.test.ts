import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AuditInputError, createAuditService, type AuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"

import { AiAuditRecordError } from "../errors.js"
import type { AiGenerationRecord } from "../repository.js"
import { aiTestDate } from "../testing/index.js"
import { aiAuditActions } from "./actions.js"
import {
  recordAiGenerationCompletedAuditEffect,
  recordAiGenerationFailedAuditEffect,
  recordAiGenerationStartedAuditEffect,
  resolveAiAuditActor,
} from "./recorders.js"

describe("AI audit recorders", () => {
  it.effect("records ai.generation.started events", () =>
    Effect.gen(function* () {
      const audit = createAiAuditService()
      const generation = buildAiGenerationRecord()

      const event = yield* recordAiGenerationStartedAuditEffect(audit, {
        actor: {
          id: "key_123",
          type: "api_key",
        },
        generation,
      })

      assert.deepStrictEqual(event, {
        action: aiAuditActions.generationStarted,
        actorId: "key_123",
        actorType: "api_key",
        correlationId: generation.correlationId,
        createdAt: aiTestDate,
        id: "audit_ai_event",
        idempotencyKey: generation.idempotencyKey,
        message: null,
        metadataJson: {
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
        },
        occurredAt: aiTestDate,
        organizationId: generation.organizationId,
        outcome: "success",
        requestId: generation.requestId,
        resourceId: generation.id,
        resourceType: "ai_generation",
        targetId: null,
        targetType: null,
        workflowRunId: generation.workflowRunId,
      })
    })
  )

  it.effect("records ai.generation.completed events", () =>
    Effect.gen(function* () {
      const audit = createAiAuditService()
      const generation = buildAiGenerationRecord({
        completedAt: aiTestDate,
        inputTokens: 3,
        latencyMs: 12,
        outputHash: "sha256:output",
        outputTokens: 4,
        status: "completed",
        totalTokens: 7,
      })

      const event = yield* recordAiGenerationCompletedAuditEffect(audit, {
        generation,
      })

      assert.strictEqual(event.action, aiAuditActions.generationCompleted)
      assert.strictEqual(event.outcome, "success")
      assert.deepStrictEqual(event.metadataJson, {
        inputHash: generation.inputHash,
        inputTokens: 3,
        latencyMs: 12,
        mode: generation.mode,
        model: generation.model,
        modelProfile: generation.modelProfile,
        operationKind: generation.operationKind,
        outputHash: "sha256:output",
        outputTokens: 4,
        promptId: generation.promptId,
        promptVersion: generation.promptVersion,
        provider: generation.provider,
        status: "completed",
        totalTokens: 7,
        workspaceId: generation.workspaceId,
      })
    })
  )

  it.effect("records ai.generation.failed events without raw error details", () =>
    Effect.gen(function* () {
      const audit = createAiAuditService()
      const generation = buildAiGenerationRecord({
        errorCode: "AiOutputValidationError",
        errorMessage: "Raw provider detail that should stay out of audit metadata.",
        failedAt: aiTestDate,
        status: "failed",
      })

      const event = yield* recordAiGenerationFailedAuditEffect(audit, {
        generation,
      })

      assert.strictEqual(event.action, aiAuditActions.generationFailed)
      assert.strictEqual(event.outcome, "failure")
      assert.strictEqual(event.message, "AI generation failed.")
      assert.deepStrictEqual(event.metadataJson, {
        errorCode: "AiOutputValidationError",
        inputHash: generation.inputHash,
        mode: generation.mode,
        model: generation.model,
        modelProfile: generation.modelProfile,
        operationKind: generation.operationKind,
        promptId: generation.promptId,
        promptVersion: generation.promptVersion,
        provider: generation.provider,
        status: "failed",
        workspaceId: generation.workspaceId,
      })
    })
  )

  it("resolves actors from explicit input, generation users, and system fallback", () => {
    assert.deepStrictEqual(
      resolveAiAuditActor({
        actor: {
          id: "key_123",
          type: "api_key",
        },
      }),
      {
        id: "key_123",
        type: "api_key",
      }
    )
    assert.deepStrictEqual(resolveAiAuditActor({ createdByUserId: "user_123" }), {
      id: "user_123",
      type: "user",
    })
    assert.deepStrictEqual(resolveAiAuditActor({}), {
      type: "system",
    })
  })

  it.effect("maps audit failures to AI audit failures", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        recordAiGenerationStartedAuditEffect(createFailingAuditService(), {
          generation: buildAiGenerationRecord(),
        })
      )

      assert.instanceOf(error, AiAuditRecordError)
    })
  )
})

function createAiAuditService(): AuditService {
  return createAuditService({
    createId: () => "audit_ai_event",
    getRepository: () =>
      createMemoryAuditEventRepository({
        now: () => aiTestDate,
      }),
    now: () => aiTestDate,
  })
}

function createFailingAuditService(): AuditService {
  const fail = () =>
    Effect.fail(
      new AuditInputError({
        field: "audit",
        message: "Audit is unavailable.",
      })
    )

  return {
    checkHealthEffect: () =>
      Effect.succeed({
        ok: true,
        packageName: "@repo/audit",
      }),
    getResourceTimelineEffect: () => Effect.succeed([]),
    listAuditEventsEffect: () => Effect.succeed([]),
    recordAuditEventEffect: fail,
  } satisfies AuditService
}

function buildAiGenerationRecord(overrides: Partial<AiGenerationRecord> = {}): AiGenerationRecord {
  return {
    completedAt: null,
    correlationId: "corr_123",
    createdAt: aiTestDate,
    createdByUserId: "user_123",
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: "ai_gen_123",
    idempotencyKey: "idem_123",
    inputHash: "sha256:input",
    inputTokens: null,
    latencyMs: null,
    mode: "fake",
    model: "fake-model",
    modelProfile: "default",
    operationKind: "generate_text",
    organizationId: "org_123",
    outputHash: null,
    outputTokens: null,
    promptId: "prompt_123",
    promptVersion: "v1",
    provider: "fake",
    providerMetadataJson: null,
    redactedInputJson: null,
    redactedOutputJson: null,
    requestId: "req_123",
    startedAt: aiTestDate,
    status: "pending",
    totalTokens: null,
    updatedAt: aiTestDate,
    workflowRunId: "workflow_123",
    workspaceId: "workspace_123",
    ...overrides,
  }
}
