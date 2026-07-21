import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createAuthServerService } from "./service.js"

describe("auth server service", () => {
  it.effect("wires managed API key operations through injected server dependencies", () =>
    Effect.gen(function* () {
      const service = createAuthServerService({
        managedApiKeyAuthApi: {
          createApiKey: async () => ({
            configId: "org_test",
            createdAt: "2026-05-21T00:00:00.000Z",
            enabled: true,
            expiresAt: null,
            id: "key_test",
            key: "org_test_secret",
            lastRequest: null,
            metadata: null,
            name: "Service API key",
            permissions: {
              organization: ["read"],
            },
            prefix: "org_test",
            rateLimitMax: 300,
            rateLimitTimeWindow: 60_000,
            referenceId: "org_test",
            remaining: null,
            requestCount: null,
            start: null,
            updatedAt: "2026-05-21T00:00:00.000Z",
          }),
          getApiKey: async () => {
            throw new Error("Get should not be called.")
          },
          listApiKeys: async () => {
            throw new Error("List should not be called.")
          },
          updateApiKey: async () => {
            throw new Error("Update should not be called.")
          },
        },
        verifyApiKeyAuthApi: {
          verifyApiKey: async () => {
            throw new Error("Verify should not be called.")
          },
        },
      })

      const created = yield* service.createManagedApiKeyEffect({
        configId: "org_test",
        name: "Service API key",
        organizationId: "org_test",
        userId: "user_test",
      })

      assert.strictEqual(created.id, "key_test")
      assert.strictEqual(created.key, "org_test_secret")
    })
  )

  it.effect("wires API key verification through injected server dependencies", () =>
    Effect.gen(function* () {
      const service = createAuthServerService({
        managedApiKeyAuthApi: {
          createApiKey: async () => {
            throw new Error("Create should not be called.")
          },
          getApiKey: async () => {
            throw new Error("Get should not be called.")
          },
          listApiKeys: async () => {
            throw new Error("List should not be called.")
          },
          updateApiKey: async () => {
            throw new Error("Update should not be called.")
          },
        },
        verifyApiKeyAuthApi: {
          verifyApiKey: async () => ({
            key: {
              configId: "org_test",
              id: "key_test",
              permissions: {
                organization: ["read"],
              },
              referenceId: "org_test",
            },
            valid: true,
          }),
        },
      })

      const actor = yield* service.verifyApiKeyEffect({
        configId: "org_test",
        key: "org_test_secret",
      })

      assert.deepStrictEqual(actor, {
        actorType: "api_key",
        apiKeyId: "key_test",
        configId: "org_test",
        environment: "test",
        organizationId: "org_test",
        permissions: {
          organization: ["read"],
        },
      })
    })
  )
})
