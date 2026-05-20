import type { ApiActorContext } from "@repo/auth"
import { Hono } from "hono"
import { afterEach, describe, expect, it, vi } from "vitest"

import { errorHandler } from "./error-handler.js"
import {
  type ApiAuthVariables,
  type ApiKeyVerifier,
  apiKeyHeaderName,
  getApiActor,
  requireApiKey,
} from "./api-key-auth.js"

const testRoutePath = "/test/requires-api-key"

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
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("reads x-api-key, forwards configId, and stores actor context", async () => {
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = new Hono()

    app.onError(errorHandler)
    app.get(
      testRoutePath,
      requireApiKey({
        configId: "org_test",
        permissions: {
          organization: ["read"],
        },
        verifyApiKey,
      }),
      (c) => c.json(getApiActor(c))
    )

    const response = await app.request(testRoutePath, {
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

  it("normalizes blank and padded API key headers", async () => {
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async ({ key }) =>
      key === "valid-key" ? validActor : null
    )
    const app = new Hono()

    app.onError(errorHandler)
    app.get(
      testRoutePath,
      requireApiKey({
        verifyApiKey,
      }),
      (c) => c.json(getApiActor(c))
    )

    const blankResponse = await app.request(testRoutePath, {
      headers: {
        [apiKeyHeaderName]: "   ",
      },
    })

    await expect(blankResponse.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(blankResponse.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()

    const paddedResponse = await app.request(testRoutePath, {
      headers: {
        [apiKeyHeaderName]: " valid-key ",
      },
    })

    await expect(paddedResponse.json()).resolves.toEqual(validActor)
    expect(paddedResponse.status).toBe(200)
    expect(verifyApiKey).toHaveBeenCalledWith({
      configId: undefined,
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
      testRoutePath,
      requireApiKey({
        permissions: {
          organization: ["write"],
        },
        verifyApiKey,
      }),
      (c) => c.json(getApiActor(c))
    )

    const missingResponse = await app.request(testRoutePath)
    const invalidResponse = await app.request(testRoutePath, {
      headers: {
        [apiKeyHeaderName]: "invalid-key",
      },
    })
    const underPermissionedResponse = await app.request(testRoutePath, {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(missingResponse.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(missingResponse.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalledWith(
      expect.objectContaining({
        key: "",
      })
    )

    await expect(invalidResponse.json()).resolves.toEqual({
      code: "API_KEY_INVALID",
      error: "Invalid API key.",
    })
    expect(invalidResponse.status).toBe(401)

    await expect(underPermissionedResponse.json()).resolves.toEqual({
      code: "API_KEY_FORBIDDEN",
      error: "API key is missing required permissions.",
    })
    expect(underPermissionedResponse.status).toBe(403)
  })

  it("fails loudly when actor context is read without API key middleware", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const app = new Hono<{ Variables: ApiAuthVariables }>()

    app.onError(errorHandler)
    app.get(testRoutePath, (c) => c.json(getApiActor(c)))

    const response = await app.request(testRoutePath)

    await expect(response.json()).resolves.toEqual({
      code: "INTERNAL_SERVER_ERROR",
      error: "Internal server error",
    })
    expect(response.status).toBe(500)
    expect(consoleError).toHaveBeenCalledWith(
      "Unhandled API error:",
      {
        requestId: null,
      },
      expect.any(Error)
    )
  })
})
