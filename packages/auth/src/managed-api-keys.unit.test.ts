import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AuthError } from "./errors.js"
import { apiKeyConfigIds } from "./policy.js"

describe("managed API key Effect API", () => {
  it.effect("rejects unknown API key configs before provider calls", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        (yield* loadManagedApiKeyEffects()).createManagedApiKeyEffect({
          configId: "unknown",
          name: "Invalid config key",
          organizationId: "org_test",
          userId: "user_test",
        })
      )

      assert.instanceOf(error, AuthError)
      assert.strictEqual(error.code, "AUTH_API_KEY_CONFIG_UNKNOWN")
    })
  )

  it.effect("rejects organization-owned keys without an organization owner", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        (yield* loadManagedApiKeyEffects()).createManagedApiKeyEffect({
          configId: apiKeyConfigIds.orgTest,
          name: "Missing owner key",
          userId: "user_test",
        })
      )

      assert.instanceOf(error, AuthError)
      assert.strictEqual(error.code, "AUTH_API_KEY_OWNER_REQUIRED")
    })
  )

  it.effect("rejects conflicting owner filters before database calls", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        (yield* loadManagedApiKeyEffects()).listManagedApiKeysEffect({
          organizationId: "org_test",
          userId: "user_test",
        })
      )

      assert.instanceOf(error, AuthError)
      assert.strictEqual(error.code, "AUTH_API_KEY_OWNER_FILTER_CONFLICT")
    })
  )
})

const loadManagedApiKeyEffects = Effect.fn("auth.tests.loadManagedApiKeyEffects")(function* () {
  yield* Effect.sync(setAuthUnitTestEnv)

  return yield* Effect.promise(() => import("./managed-api-keys.js"))
})

function setAuthUnitTestEnv(): void {
  process.env.DATABASE_URL ??= "postgresql://postgres:postgres@127.0.0.1:5433/harness_template"
  process.env.BETTER_AUTH_SECRET ??= "test-secret-that-is-long-enough-for-better-auth"
  process.env.BETTER_AUTH_URL ??= "https://api.test.localhost"
}
