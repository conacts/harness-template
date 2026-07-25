import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { APIError } from "better-auth"

import { isAuthError } from "./errors.js"
import {
  createManagedApiKeyEffect,
  listManagedApiKeysEffect,
  getManagedApiKeyEffect,
  revokeManagedApiKeyEffect,
  updateManagedApiKeyEffect,
  type BetterAuthApiKey,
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
            getApiKey: async () => {
              throw new Error("Auth API get should not be called.")
            },
            listApiKeys: async () => {
              throw new Error("Auth API list should not be called.")
            },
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

  it.effect("rejects a created secret whose prefix does not match its configuration", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createManagedApiKeyEffect(
          {
            configId: apiKeyConfigIds.orgTest,
            name: "Mismatched key",
            organizationId: "org_test",
            userId: "user_test",
          },
          {
            authApi: {
              ...createFailingAuthApi(),
              createApiKey: async () => ({
                ...betterAuthApiKey,
                key: "usr_dev_secret",
              }),
            },
          }
        )
      )

      assert.strictEqual(error.code, "AUTH_API_KEY_OPERATION_FAILED")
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

  it.effect("rejects owner filters that conflict with the selected configuration", () =>
    Effect.gen(function* () {
      const organizationError = yield* Effect.flip(
        listManagedApiKeysEffect({
          configId: apiKeyConfigIds.userDev,
          organizationId: "org_test",
        })
      )
      const userError = yield* Effect.flip(
        listManagedApiKeysEffect({
          configId: apiKeyConfigIds.orgTest,
          userId: "user_test",
        })
      )

      assert.strictEqual(organizationError.code, "AUTH_API_KEY_OWNER_TYPE_MISMATCH")
      assert.strictEqual(userError.code, "AUTH_API_KEY_OWNER_TYPE_MISMATCH")
    })
  )

  it.effect("lists organization keys through Better Auth when session headers are present", () =>
    Effect.gen(function* () {
      const headers = new Headers({ cookie: "better-auth.session_token=test" })
      let receivedInput: Parameters<ManagedApiKeyAuthApi["listApiKeys"]>[0] | undefined
      const listed = yield* listManagedApiKeysEffect(
        {
          configId: apiKeyConfigIds.orgTest,
          limit: 20,
          offset: 10,
          organizationId: "org_test",
        },
        {
          authApi: {
            ...createFailingAuthApi(),
            listApiKeys: async (input) => {
              receivedInput = input
              return {
                apiKeys: [betterAuthApiKey],
                limit: 20,
                offset: 10,
                total: 31,
              }
            },
          },
          headers,
        }
      )

      assert.strictEqual(receivedInput?.headers, headers)
      assert.deepStrictEqual(receivedInput?.query, {
        configId: apiKeyConfigIds.orgTest,
        limit: 20,
        offset: 10,
        organizationId: "org_test",
        sortBy: "createdAt",
        sortDirection: "desc",
      })
      assert.strictEqual(listed.total, 31)
      const firstApiKey = listed.apiKeys[0]
      assert.isDefined(firstApiKey)
      if (firstApiKey) {
        assert.isFalse("key" in firstApiKey)
      }
    })
  )

  it.effect("fails closed when Better Auth returns another organization's key", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        listManagedApiKeysEffect(
          {
            configId: apiKeyConfigIds.orgTest,
            organizationId: "org_test",
          },
          {
            authApi: {
              ...createFailingAuthApi(),
              listApiKeys: async () => ({
                apiKeys: [{ ...betterAuthApiKey, referenceId: "org_other" }],
                total: 1,
              }),
            },
            headers: new Headers({ cookie: "better-auth.session_token=test" }),
          }
        )
      )

      assert.strictEqual(error.code, "AUTH_API_KEY_OPERATION_FAILED")
    })
  )

  it.effect("gets organization keys through the matching Better Auth configuration", () =>
    Effect.gen(function* () {
      const attemptedConfigIds: string[] = []
      const headers = new Headers({ cookie: "better-auth.session_token=test" })
      const found = yield* getManagedApiKeyEffect(
        { keyId: "key_test", organizationId: "org_test" },
        {
          authApi: {
            ...createFailingAuthApi(),
            getApiKey: async (input) => {
              attemptedConfigIds.push(input.query.configId)

              if (input.query.configId === apiKeyConfigIds.orgLive) {
                throw APIError.from("NOT_FOUND", {
                  code: "KEY_NOT_FOUND",
                  message: "API key not found.",
                })
              }

              return betterAuthApiKey
            },
          },
          headers,
        }
      )

      assert.deepStrictEqual(attemptedConfigIds, [apiKeyConfigIds.orgLive, apiKeyConfigIds.orgTest])
      assert.strictEqual(found.id, "key_test")
      assert.strictEqual(found.referenceId, "org_test")
    })
  )

  it.effect("hides Better Auth organization lookup denials as not found", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        getManagedApiKeyEffect(
          { keyId: "key_other", organizationId: "org_test" },
          {
            authApi: {
              ...createFailingAuthApi(),
              getApiKey: async () => {
                throw APIError.from("FORBIDDEN", {
                  code: "USER_NOT_MEMBER_OF_ORGANIZATION",
                  message: "User is not a member of the organization.",
                })
              },
            },
            headers: new Headers({ cookie: "better-auth.session_token=test" }),
          }
        )
      )

      assert.isTrue(isAuthError(error))
      assert.strictEqual(error.code, "AUTH_API_KEY_NOT_FOUND")
    })
  )

  it.effect("fails closed when a lookup returns a different configuration", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        getManagedApiKeyEffect(
          { keyId: "key_test", organizationId: "org_test" },
          {
            authApi: {
              ...createFailingAuthApi(),
              getApiKey: async () => betterAuthApiKey,
            },
            headers: new Headers({ cookie: "better-auth.session_token=test" }),
          }
        )
      )

      assert.strictEqual(error.code, "AUTH_API_KEY_OPERATION_FAILED")
    })
  )

  it.effect("revokes keys through an explicit API key config", () =>
    Effect.gen(function* () {
      let updateBody: Parameters<ManagedApiKeyAuthApi["updateApiKey"]>[0]["body"] | undefined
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
            getApiKey: async () => {
              throw new Error("Auth API get should not be called.")
            },
            listApiKeys: async () => {
              throw new Error("Auth API list should not be called.")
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

  it.effect("updates key settings through Better Auth with explicit actor context", () =>
    Effect.gen(function* () {
      let updateBody: Parameters<ManagedApiKeyAuthApi["updateApiKey"]>[0]["body"] | undefined
      const updated = yield* updateManagedApiKeyEffect(
        {
          configId: apiKeyConfigIds.orgTest,
          expiresIn: 172_800,
          keyId: "key_test",
          name: "Renamed key",
          permissions: { organization: ["read", "write"], workspace: ["read"] },
          userId: "user_test",
        },
        {
          authApi: {
            ...createFailingAuthApi(),
            updateApiKey: async (input) => {
              updateBody = input.body
              return {
                ...betterAuthApiKey,
                expiresAt: "2026-05-21T00:00:00.000Z",
                name: input.body.name ?? null,
                permissions: input.body.permissions ?? null,
              }
            },
          },
        }
      )

      assert.deepStrictEqual(updateBody, {
        configId: apiKeyConfigIds.orgTest,
        expiresIn: 172_800,
        keyId: "key_test",
        name: "Renamed key",
        permissions: { organization: ["read", "write"], workspace: ["read"] },
        userId: "user_test",
      })
      assert.strictEqual(updated.name, "Renamed key")
      assert.deepStrictEqual(updated.permissions, {
        organization: ["read", "write"],
        workspace: ["read"],
      })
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
            configId: undefined,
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
      if (error.code === "AUTH_API_KEY_CONFIG_UNKNOWN") {
        assert.strictEqual(error.configId, "<missing>")
      }
    })
  )
})

function createFailingAuthApi(): ManagedApiKeyAuthApi {
  return {
    createApiKey: async () => {
      throw new Error("Auth API should not be called.")
    },
    getApiKey: async () => {
      throw new Error("Auth API should not be called.")
    },
    listApiKeys: async () => {
      throw new Error("Auth API should not be called.")
    },
    updateApiKey: async () => {
      throw new Error("Auth API should not be called.")
    },
  }
}

const betterAuthApiKey: BetterAuthApiKey = {
  configId: apiKeyConfigIds.orgTest,
  createdAt: "2026-05-19T00:00:00.000Z",
  enabled: true,
  expiresAt: null,
  id: "key_test",
  lastRequest: null,
  metadata: null,
  name: "Injected API key",
  permissions: { organization: ["read"] },
  prefix: "org_test",
  rateLimitMax: 300,
  rateLimitTimeWindow: 60_000,
  referenceId: "org_test",
  remaining: null,
  requestCount: null,
  start: "org_test_ab1",
  updatedAt: "2026-05-19T00:00:00.000Z",
}
