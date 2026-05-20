import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AuthError } from "./errors.js"

describe("verify API key Effect API", () => {
  it.effect("rejects unknown explicit API key configs", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        (yield* loadVerifyApiKeyEffect()).verifyApiKeyEffect({
          configId: "unknown",
          key: "unknown_key",
        })
      )

      assert.instanceOf(error, AuthError)
      assert.strictEqual(error.code, "AUTH_API_KEY_CONFIG_UNKNOWN")
    })
  )

  it.effect("returns null when a key prefix does not map to a config", () =>
    Effect.gen(function* () {
      const actor = yield* (yield* loadVerifyApiKeyEffect()).verifyApiKeyEffect({
        key: "unknown_key",
      })

      assert.strictEqual(actor, null)
    })
  )
})

const loadVerifyApiKeyEffect = Effect.fn("auth.tests.loadVerifyApiKeyEffect")(function* () {
  yield* Effect.sync(setAuthUnitTestEnv)

  return yield* Effect.promise(() => import("./verify-api-key.js"))
})

function setAuthUnitTestEnv(): void {
  process.env.DATABASE_URL ??= "postgresql://postgres:postgres@127.0.0.1:5433/harness_template"
  process.env.BETTER_AUTH_SECRET ??= "test-secret-that-is-long-enough-for-better-auth"
  process.env.BETTER_AUTH_URL ??= "https://api.test.localhost"
}
