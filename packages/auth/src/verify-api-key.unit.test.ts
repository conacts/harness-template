import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { isAuthError } from "./errors.js"
import { verifyApiKeyEffect } from "./verify-api-key.js"

describe("verify API key Effect API", () => {
  it.effect("verifies keys through an injected Better Auth API", () =>
    Effect.gen(function* () {
      const actor = yield* verifyApiKeyEffect(
        {
          configId: "org_test",
          key: "org_test_secret",
          permissions: {
            organization: ["read"],
          },
        },
        {
          authApi: {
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
        }
      )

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

  it.effect("rejects unknown explicit API key configs", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        verifyApiKeyEffect(
          {
            configId: "unknown",
            key: "unknown_key",
          },
          {
            authApi: {
              verifyApiKey: async () => {
                throw new Error("Auth API should not be called.")
              },
            },
          }
        )
      )

      assert.isTrue(isAuthError(error))
      assert.strictEqual(error.code, "AUTH_API_KEY_CONFIG_UNKNOWN")
    })
  )

  it.effect("returns null when a key prefix does not map to a config", () =>
    Effect.gen(function* () {
      const actor = yield* verifyApiKeyEffect({
        key: "unknown_key",
      })

      assert.strictEqual(actor, null)
    })
  )
})
