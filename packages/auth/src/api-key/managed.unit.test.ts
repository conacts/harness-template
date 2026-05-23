import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { isAuthError } from "./errors.js"
import {
  createManagedApiKeyEffect,
  listManagedApiKeysEffect,
  revokeManagedApiKeyEffect,
  type ManagedApiKeyAuthApi,
} from "./managed.js"
import { apiKeyConfigIds } from "./policy.js"

describe("managed API key Effect API", () => {
  it.effect("creates keys through an injected Better Auth API", () =>
    Effect.gen(function* () {
      const created = yield* createManagedApiKeyEffect(
        {
          configId: apiKeyConfigIds.orgTest,
          name: "Injected API key",
          organizationId: "org_test",
          userId: "user_test",
        },
        {
          authApi: {
            createApiKey: async () => ({
              configId: apiKeyConfigIds.orgTest,
              createdAt: "2026-05-19T00:00:00.000Z",
              enabled: true,
              expiresAt: null,
              id: "key_test",
              key: "org_test_secret",
              lastRequest: null,
              metadata: null,
              name: "Injected API key",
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
              updatedAt: "2026-05-19T00:00:00.000Z",
            }),
            updateApiKey: async () => {
              throw new Error("Auth API update should not be called.")
            },
          },
        }
      )

      assert.deepStrictEqual(created, {
        configId: apiKeyConfigIds.orgTest,
        createdAt: "2026-05-19T00:00:00.000Z",
        enabled: true,
        expiresAt: null,
        id: "key_test",
        key: "org_test_secret",
        lastRequest: null,
        metadata: null,
        name: "Injected API key",
        permissions: {
          organization: ["read"],
        },
        prefix: "org_test",
        rateLimitMax: 300,
        rateLimitTimeWindow: 60_000,
        referenceId: "org_test",
        referenceType: "organization",
        remaining: null,
        requestCount: null,
        start: null,
        updatedAt: "2026-05-19T00:00:00.000Z",
      })
    })
  )

  it.effect("rejects unknown API key configs before provider calls", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createManagedApiKeyEffect(
          {
            configId: "unknown",
            name: "Invalid config key",
            organizationId: "org_test",
            userId: "user_test",
          },
          {
            authApi: createFailingAuthApi(),
          }
        )
      )

      assert.isTrue(isAuthError(error))
      assert.strictEqual(error.code, "AUTH_API_KEY_CONFIG_UNKNOWN")
    })
  )

  it.effect("rejects organization-owned keys without an organization owner", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createManagedApiKeyEffect(
          {
            configId: apiKeyConfigIds.orgTest,
            name: "Missing owner key",
            userId: "user_test",
          },
          {
            authApi: createFailingAuthApi(),
          }
        )
      )

      assert.isTrue(isAuthError(error))
      assert.strictEqual(error.code, "AUTH_API_KEY_OWNER_REQUIRED")
    })
  )

  it.effect("rejects conflicting owner filters before database calls", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        listManagedApiKeysEffect({
          organizationId: "org_test",
          userId: "user_test",
        })
      )

      assert.isTrue(isAuthError(error))
      assert.strictEqual(error.code, "AUTH_API_KEY_OWNER_FILTER_CONFLICT")
    })
  )

  it.effect("revokes keys through an explicit API key config", () =>
    Effect.gen(function* () {
      let updateBody:
        | {
            readonly configId: string
            readonly enabled: boolean
            readonly keyId: string
            readonly userId: string
          }
        | undefined
      const revoked = yield* revokeManagedApiKeyEffect(
        {
          configId: apiKeyConfigIds.orgTest,
          keyId: "key_test",
          userId: "user_test",
        },
        {
          authApi: {
            createApiKey: async () => {
              throw new Error("Auth API create should not be called.")
            },
            updateApiKey: async (input) => {
              updateBody = input.body

              return {
                configId: apiKeyConfigIds.orgTest,
                createdAt: "2026-05-19T00:00:00.000Z",
                enabled: false,
                expiresAt: null,
                id: "key_test",
                lastRequest: null,
                metadata: null,
                name: "Injected API key",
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
                updatedAt: "2026-05-19T00:00:00.000Z",
              }
            },
          },
        }
      )

      assert.deepStrictEqual(updateBody, {
        configId: apiKeyConfigIds.orgTest,
        enabled: false,
        keyId: "key_test",
        userId: "user_test",
      })
      assert.strictEqual(revoked.enabled, false)
      assert.strictEqual(revoked.configId, apiKeyConfigIds.orgTest)
    })
  )

  it.effect("rejects unknown revoke configs before provider calls", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        revokeManagedApiKeyEffect(
          {
            configId: "unknown",
            keyId: "key_test",
            userId: "user_test",
          },
          {
            authApi: createFailingAuthApi(),
          }
        )
      )

      assert.isTrue(isAuthError(error))
      assert.strictEqual(error.code, "AUTH_API_KEY_CONFIG_UNKNOWN")
    })
  )

  it.effect("rejects missing revoke configs before provider calls", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        revokeManagedApiKeyEffect(
          {
            keyId: "key_test",
            userId: "user_test",
          } as Parameters<typeof revokeManagedApiKeyEffect>[0],
          {
            authApi: createFailingAuthApi(),
          }
        )
      )

      assert.isTrue(isAuthError(error))
      assert.strictEqual(error.code, "AUTH_API_KEY_CONFIG_UNKNOWN")
      assert.strictEqual((error as { readonly configId: string }).configId, "<missing>")
    })
  )
})

function createFailingAuthApi(): ManagedApiKeyAuthApi {
  return {
    createApiKey: async () => {
      throw new Error("Auth API should not be called.")
    },
    updateApiKey: async () => {
      throw new Error("Auth API should not be called.")
    },
  }
}
