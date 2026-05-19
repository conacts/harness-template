import type { ApiActorContext } from "@repo/auth"
import { Hono } from "hono"
import { describe, expect, it, vi } from "vitest"

import { errorHandler } from "./error-handler.js"
import {
  type ApiKeyVerifier,
  apiKeyHeaderName,
  getApiActor,
  requireApiKey,
} from "./api-key-auth.js"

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

describe("requireApiKey", () => {
  it("reads x-api-key, forwards configId, and stores actor context", async () => {
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = new Hono()

    app.onError(errorHandler)
    app.get(
      "/protected",
      requireApiKey({
        configId: "org_test",
        permissions: {
          organization: ["read"],
        },
        verifyApiKey,
      }),
      (c) => c.json(getApiActor(c))
    )

    const response = await app.request("/protected", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual(validActor)
    expect(response.status).toBe(200)
    expect(verifyApiKey).toHaveBeenCalledWith({
      configId: "org_test",
      key: "valid-key",
    })
  })

  it("rejects missing, invalid, and under-permissioned API keys", async () => {
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async ({ key }) =>
      key === "valid-key" ? validActor : null
    )
    const app = new Hono()

    app.onError(errorHandler)
    app.get(
      "/protected",
      requireApiKey({
        permissions: {
          organization: ["write"],
        },
        verifyApiKey,
      }),
      (c) => c.json(getApiActor(c))
    )

    const missingResponse = await app.request("/protected")
    const invalidResponse = await app.request("/protected", {
      headers: {
        [apiKeyHeaderName]: "invalid-key",
      },
    })
    const underPermissionedResponse = await app.request("/protected", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(missingResponse.json()).resolves.toEqual({
      error: "Missing API key.",
    })
    expect(missingResponse.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalledWith(
      expect.objectContaining({
        key: "",
      })
    )

    await expect(invalidResponse.json()).resolves.toEqual({
      error: "Invalid API key.",
    })
    expect(invalidResponse.status).toBe(401)

    await expect(underPermissionedResponse.json()).resolves.toEqual({
      error: "API key is missing required permissions.",
    })
    expect(underPermissionedResponse.status).toBe(403)
  })
})
