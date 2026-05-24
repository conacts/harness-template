import type { ApiActorContext } from "@repo/auth"
import type { AiService, GenerateTextInput, GenerateTextResult } from "@repo/ai"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { AiOrganizationForbiddenError } from "./errors.js"
import { createAiApiService } from "./service.js"

const actor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("AI API service", () => {
  it("passes organization-scoped text generation requests to the AI service", async () => {
    const ai = createAiServiceStub()
    const service = createAiApiService({ ai })

    await expect(
      Effect.runPromise(
        service.generateTextEffect(actor, {
          correlationId: "corr_123",
          modelProfile: "fast",
          organizationId: "org_123",
          prompt: "Summarize this packet.",
          requestId: "req_123",
          workspaceId: "workspace_123",
        })
      )
    ).resolves.toEqual({
      generation: {
        completedAt: "2026-05-21T00:00:01.000Z",
        createdAt: "2026-05-21T00:00:00.000Z",
        id: "aigen_123",
        inputHash: "input_hash",
        inputTokens: 3,
        latencyMs: 1000,
        mode: "fake",
        model: "fake-model",
        modelProfile: "fast",
        operationKind: "generate_text",
        organizationId: "org_123",
        outputHash: "output_hash",
        outputTokens: 4,
        provider: "fake",
        startedAt: "2026-05-21T00:00:00.000Z",
        status: "completed",
        totalTokens: 7,
        workspaceId: "workspace_123",
      },
      text: "Generated response text.",
    })
    expect(ai.generateTextEffect).toHaveBeenCalledWith({
      actor: {
        id: "key_123",
        type: "api_key",
      },
      context: {
        correlationId: "corr_123",
        requestId: "req_123",
      },
      correlationId: "corr_123",
      modelProfile: "fast",
      organizationId: "org_123",
      prompt: "Summarize this packet.",
      requestId: "req_123",
      workspaceId: "workspace_123",
    })
  })

  it("fails before dispatch when the actor belongs to a different organization", async () => {
    const ai = createAiServiceStub()
    const service = createAiApiService({ ai })
    const error = await Effect.runPromise(
      service
        .generateTextEffect(actor, {
          organizationId: "org_other",
          prompt: "Summarize this packet.",
        })
        .pipe(Effect.flip)
    )

    expect(error).toBeInstanceOf(AiOrganizationForbiddenError)
    expect(error).toMatchObject({
      actorOrganizationId: "org_123",
      organizationId: "org_other",
    })
    expect(ai.generateTextEffect).not.toHaveBeenCalled()
  })
})

function createAiServiceStub(): AiService {
  const generateTextEffect = vi.fn<AiService["generateTextEffect"]>((input) =>
    Effect.succeed({
      generation: buildAiGenerationRecord({
        modelProfile: input.modelProfile ?? "default",
        workspaceId: input.workspaceId ?? null,
      }),
      text: "Generated response text.",
      usage: {
        inputTokens: 3,
        outputTokens: 4,
        totalTokens: 7,
      },
    })
  )
  const generateObjectEffect: AiService["generateObjectEffect"] = () =>
    Effect.die("Unexpected object generation call.")
  const startExternalGenerationEffect: AiService["startExternalGenerationEffect"] = () =>
    Effect.die("Unexpected external generation start call.")
  const completeExternalGenerationEffect: AiService["completeExternalGenerationEffect"] = () =>
    Effect.die("Unexpected external generation complete call.")
  const failExternalGenerationEffect: AiService["failExternalGenerationEffect"] = () =>
    Effect.die("Unexpected external generation fail call.")

  return {
    checkHealthEffect: () =>
      Effect.succeed({
        defaultMode: "fake",
        defaultModelProfile: "default",
        ok: true,
        packageName: "@repo/ai",
      }),
    completeExternalGenerationEffect,
    failExternalGenerationEffect,
    generateObjectEffect,
    generateTextEffect,
    getRuntimeConfigEffect: () =>
      Effect.succeed({
        defaultMode: "fake",
        defaultModelProfile: "default",
      }),
    startExternalGenerationEffect,
  }
}

function buildAiGenerationRecord(
  overrides: Pick<GenerateTextInput, "modelProfile" | "workspaceId">
): GenerateTextResult["generation"] {
  const createdAt = new Date("2026-05-21T00:00:00.000Z")
  const completedAt = new Date("2026-05-21T00:00:01.000Z")

  return {
    completedAt,
    correlationId: null,
    createdAt,
    createdByUserId: null,
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: "aigen_123",
    idempotencyKey: null,
    inputHash: "input_hash",
    inputTokens: 3,
    latencyMs: 1000,
    mode: "fake",
    model: "fake-model",
    modelProfile: overrides.modelProfile ?? "default",
    operationKind: "generate_text",
    organizationId: "org_123",
    outputHash: "output_hash",
    outputTokens: 4,
    promptId: null,
    promptVersion: null,
    provider: "fake",
    providerMetadataJson: null,
    redactedInputJson: null,
    redactedOutputJson: null,
    requestId: null,
    startedAt: createdAt,
    status: "completed",
    totalTokens: 7,
    updatedAt: completedAt,
    workflowRunId: null,
    workspaceId: overrides.workspaceId ?? null,
  }
}
