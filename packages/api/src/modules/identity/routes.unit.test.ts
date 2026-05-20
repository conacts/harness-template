import { OpenAPIHono } from "@hono/zod-openapi"
import type { ApiActorContext } from "@repo/auth"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createIdentityRoutes } from "./routes.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read"],
  },
} satisfies ApiActorContext

describe("identity routes", () => {
  it("returns identity metadata from the identity service", async () => {
    const app = createTestIdentityApp({
      authBasePath: "/api/auth",
      service: {
        getOverview: () => ({
          authBasePath: "/custom/auth",
          module: "identity",
          provider: "better-auth",
          resources: ["user", "organization", "apikey"],
        }),
      },
      verifyApiKey: async () => null,
    })

    const response = await app.request("/")

    await expect(response.json()).resolves.toEqual({
      authBasePath: "/custom/auth",
      module: "identity",
      provider: "better-auth",
      resources: ["user", "organization", "apikey"],
    })
    expect(response.status).toBe(200)
  })

  it("returns normalized actor context for valid API keys", async () => {
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = createTestIdentityApp({
      authBasePath: "/api/auth",
      verifyApiKey,
    })

    const response = await app.request("/api-key/context", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual(validActor)
    expect(response.status).toBe(200)
    expect(verifyApiKey).toHaveBeenCalledWith({
      configId: undefined,
      key: "valid-key",
    })
  })

  it("rejects missing and invalid API keys", async () => {
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => null)
    const app = createTestIdentityApp({
      authBasePath: "/api/auth",
      verifyApiKey,
    })

    const missingResponse = await app.request("/api-key/context")

    await expect(missingResponse.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(missingResponse.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()

    const invalidResponse = await app.request("/api-key/context", {
      headers: {
        [apiKeyHeaderName]: "invalid-key",
      },
    })

    await expect(invalidResponse.json()).resolves.toEqual({
      code: "API_KEY_INVALID",
      error: "Invalid API key.",
    })
    expect(invalidResponse.status).toBe(401)
    expect(verifyApiKey).toHaveBeenCalledWith({
      configId: undefined,
      key: "invalid-key",
    })
  })
})

function createTestIdentityApp(options: Parameters<typeof createIdentityRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createIdentityRoutes(options))

  return app
}
