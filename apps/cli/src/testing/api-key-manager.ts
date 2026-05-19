import type { CreatedManagedApiKey, ManagedApiKey } from "@repo/auth/server"

import type { ApiKeyManager } from "../commands.js"

export function createApiKeyRecordFixture(
  overrides: Partial<ManagedApiKey> = {}
): ManagedApiKey {
  return {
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
    referenceType: "organization",
    remaining: null,
    requestCount: 0,
    start: null,
    updatedAt: "2026-05-19T00:00:00.000Z",
    ...overrides,
  }
}

export function createApiKeyManagerFixture(
  options: Partial<ManagedApiKey> & {
    rawKey?: string
  } = {}
): ApiKeyManager {
  const { rawKey = "org_test_secret", ...overrides } = options
  const apiKey = createApiKeyRecordFixture(overrides)
  const createdApiKey: CreatedManagedApiKey = {
    ...apiKey,
    key: rawKey,
  }

  return {
    createApiKey: async () => createdApiKey,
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
