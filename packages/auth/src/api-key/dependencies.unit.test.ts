import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  createAuthServerDependenciesLayer,
  ManagedApiKeyAuthApiService,
  VerifyApiKeyAuthApiService,
} from "./dependencies.js"

describe("auth server dependencies", () => {
  it.effect("provides Better Auth API dependencies through a layer", () =>
    Effect.gen(function* () {
      const managedApiKeyAuthApi = {
        createApiKey: async () => {
          throw new Error("createApiKey should not be called.")
        },
        getApiKey: async () => {
          throw new Error("getApiKey should not be called.")
        },
        listApiKeys: async () => {
          throw new Error("listApiKeys should not be called.")
        },
        updateApiKey: async () => {
          throw new Error("updateApiKey should not be called.")
        },
      }
      const verifyApiKeyAuthApi = {
        verifyApiKey: async () => ({
          key: null,
          valid: false,
        }),
      }
      const dependenciesLayer = createAuthServerDependenciesLayer({
        managedApiKeyAuthApi,
        verifyApiKeyAuthApi,
      })

      const resolved = yield* Effect.gen(function* () {
        return {
          managedApiKeyAuthApi: yield* ManagedApiKeyAuthApiService,
          verifyApiKeyAuthApi: yield* VerifyApiKeyAuthApiService,
        }
      }).pipe(Effect.provide(dependenciesLayer))

      assert.strictEqual(resolved.managedApiKeyAuthApi, managedApiKeyAuthApi)
      assert.strictEqual(resolved.verifyApiKeyAuthApi, verifyApiKeyAuthApi)
    })
  )
})
