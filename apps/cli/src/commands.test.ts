import { describe, expect, it } from "vitest"

import {
  runApiKeyContext,
  runApiKeyCreate,
  runApiKeyList,
  runApiKeyRevoke,
  runHealth,
  runReady,
  type ApiKeyManager,
} from "./commands.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

describe("CLI command handlers", () => {
  it("uses the portless API URL by default", async () => {
    const result = await runHealth({
      env,
      fetch: async () =>
        Response.json({
          ok: true,
          service: "api",
        }),
    })

    expect(result).toMatchObject({
      ok: true,
      target: "https://api.example.test/health",
    })
  })

  it("can target the direct API URL", async () => {
    const result = await runReady({
      direct: true,
      env,
      fetch: async () =>
        Response.json({
          database: {
            ok: true,
          },
          ok: true,
        }),
    })

    expect(result).toMatchObject({
      ok: true,
      target: "http://127.0.0.1:4000/ready",
    })
  })

  it("creates API keys through the injected auth manager", async () => {
    const result = await runApiKeyCreate({
      apiKeyManager: createApiKeyManager(),
      configId: "org_test",
      name: "CLI test key",
      organizationId: "org_123",
      permissions: {
        organization: ["read"],
      },
      userId: "user_123",
    })

    expect(result).toMatchObject({
      data: {
        configId: "org_test",
        key: "org_test_secret",
        name: "CLI test key",
        permissions: {
          organization: ["read"],
        },
        referenceId: "org_123",
      },
      ok: true,
    })
  })

  it("lists API keys through the injected auth manager", async () => {
    const result = await runApiKeyList({
      apiKeyManager: createApiKeyManager(),
      configId: "org_test",
      organizationId: "org_123",
    })

    expect(result).toMatchObject({
      data: {
        apiKeys: [
          {
            id: "key_123",
            referenceId: "org_123",
          },
        ],
        total: 1,
      },
      ok: true,
    })
  })

  it("revokes API keys through the injected auth manager", async () => {
    const result = await runApiKeyRevoke({
      apiKeyManager: createApiKeyManager(),
      keyId: "key_123",
      userId: "user_123",
    })

    expect(result).toMatchObject({
      data: {
        enabled: false,
        id: "key_123",
      },
      ok: true,
    })
  })

  it("resolves API key context through the running API", async () => {
    const result = await runApiKeyContext({
      env,
      fetch: async (_input, init) => {
        const headers = init?.headers as Headers

        expect(headers.get("x-api-key")).toBe("test-key")

        return Response.json({
          actorType: "api_key",
          apiKeyId: "key_123",
          configId: "org_test",
          environment: "test",
          organizationId: "org_123",
          permissions: {
            organization: ["read"],
          },
        })
      },
      key: "test-key",
    })

    expect(result).toMatchObject({
      data: {
        apiKeyId: "key_123",
      },
      ok: true,
      target: "https://api.example.test/identity/api-key/context",
    })
  })
})

function createApiKeyManager(): ApiKeyManager {
  const apiKey = {
    configId: "org_test",
    createdAt: "2026-05-19T00:00:00.000Z",
    enabled: true,
    expiresAt: null,
    id: "key_123",
    lastRequest: null,
    metadata: null,
    name: "CLI test key",
    permissions: {
      organization: ["read"],
    },
    prefix: "org_test_",
    rateLimitMax: 300,
    rateLimitTimeWindow: 60_000,
    referenceId: "org_123",
    referenceType: "organization" as const,
    remaining: null,
    requestCount: 0,
    start: null,
    updatedAt: "2026-05-19T00:00:00.000Z",
  }

  return {
    createApiKey: async () => ({
      ...apiKey,
      key: "org_test_secret",
    }),
    listApiKeys: async () => ({
      apiKeys: [apiKey],
      limit: 50,
      offset: 0,
      total: 1,
    }),
    revokeApiKey: async () => ({
      ...apiKey,
      enabled: false,
    }),
  }
}
