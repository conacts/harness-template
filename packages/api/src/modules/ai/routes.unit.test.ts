import { OpenAPIHono } from "@hono/zod-openapi"
import { AccessDeniedError } from "@repo/access"
import type { ApiActorContext } from "@repo/auth"
import { AiProviderError } from "@repo/ai"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createAiRoutes } from "./routes.js"
import type { GenerateAiTextResponse } from "./schemas.js"
import type { AiApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    ai_generation: ["create"],
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("AI routes", () => {
  it("generates text through the service", async () => {
    const service = createAiServiceStub()
    const app = createTestAiApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/generations/text", {
      body: JSON.stringify({
        correlationId: "corr_123",
        organizationId: "org_123",
        prompt: "Summarize this document.",
        requestId: "req_123",
        workspaceId: "workspace_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(buildGenerateTextResponse())
    expect(response.status).toBe(200)
    expect(service.generateTextEffect).toHaveBeenCalledWith(validActor, {
      correlationId: "corr_123",
      organizationId: "org_123",
      prompt: "Summarize this document.",
      requestId: "req_123",
      workspaceId: "workspace_123",
    })
  })

  it("rejects blank prompts before calling the service", async () => {
    const service = createAiServiceStub()
    const app = createTestAiApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/generations/text", {
      body: JSON.stringify({
        organizationId: "org_123",
        prompt: "   ",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "VALIDATION_FAILED",
      details: [
        {
          message: "Expected a non-empty string.",
          path: ["prompt"],
        },
      ],
      error: "Validation failed",
    })
    expect(response.status).toBe(400)
    expect(service.generateTextEffect).not.toHaveBeenCalled()
  })

  it("maps AI provider errors to JSON responses", async () => {
    const service = createAiServiceStub({
      generateTextEffect: vi.fn<AiApiService["generateTextEffect"]>(() =>
        Effect.fail(
          new AiProviderError({
            cause: new Error("gateway unavailable"),
            operation: "generateText",
            provider: "vercel-ai-gateway",
          })
        )
      ),
    })
    const app = createTestAiApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/generations/text", {
      body: JSON.stringify({
        organizationId: "org_123",
        prompt: "Summarize this document.",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "AI_PROVIDER_FAILED",
      error: "AI provider operation failed: vercel-ai-gateway.generateText.",
    })
    expect(response.status).toBe(502)
  })

  it("maps AI access denials to JSON responses", async () => {
    const service = createAiServiceStub({
      generateTextEffect: vi.fn<AiApiService["generateTextEffect"]>(() =>
        Effect.fail(
          new AccessDeniedError({
            actionId: "ai.generation.text.generate",
            actorType: "api_key",
            organizationId: "org_123",
            reasonCode: "api_key_scope_denied",
            resourceType: "ai_generation",
            safeSummary: "API key is missing required permission ai_generation:create.",
          })
        )
      ),
    })
    const app = createTestAiApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/generations/text", {
      body: JSON.stringify({
        organizationId: "org_123",
        prompt: "Summarize this document.",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "AI_ACCESS_DENIED",
      error: "API key is missing required permission ai_generation:create.",
    })
    expect(response.status).toBe(403)
  })

  it("rejects missing API keys before calling the service", async () => {
    const service = createAiServiceStub()
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = createTestAiApp({
      service,
      verifyApiKey,
    })
    const response = await app.request("/generations/text", {
      body: JSON.stringify({
        organizationId: "org_123",
        prompt: "Summarize this document.",
      }),
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(response.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()
    expect(service.generateTextEffect).not.toHaveBeenCalled()
  })
})

function createTestAiApp(options: Parameters<typeof createAiRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createAiRoutes(options))

  return app
}

function createAiServiceStub(overrides: Partial<AiApiService> = {}): AiApiService {
  return {
    generateTextEffect:
      overrides.generateTextEffect ??
      vi.fn<AiApiService["generateTextEffect"]>(() => Effect.succeed(buildGenerateTextResponse())),
  }
}

function buildGenerateTextResponse(): GenerateAiTextResponse {
  return {
    generation: {
      completedAt: "2026-05-21T00:00:01.000Z",
      createdAt: "2026-05-21T00:00:00.000Z",
      id: "aigen_123",
      inputHash: "input_hash",
      inputTokens: 3,
      latencyMs: 1000,
      mode: "fake",
      model: "fake-model",
      modelProfile: "default",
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
  }
}
