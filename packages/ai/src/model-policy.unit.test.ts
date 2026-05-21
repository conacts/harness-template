import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createAiEnv } from "./env.js"
import { AiConfigurationError } from "./errors.js"
import {
  requireAiGatewayAuthenticationEffect,
  resolveAiGatewayModelEffect,
} from "./model-policy.js"

describe("AI model policy", () => {
  it.effect("selects a profile-specific AI Gateway model before the default", () =>
    Effect.gen(function* () {
      const aiEnv = createAiEnv({
        AI_GATEWAY_DEFAULT_MODEL: "openai/gpt-5.4",
        AI_GATEWAY_MODEL_PROFILES: JSON.stringify({
          "document-ocr": "anthropic/claude-sonnet-4.6",
        }),
      })
      const result = yield* resolveAiGatewayModelEffect({
        aiEnv,
        modelProfile: "document-ocr",
      })

      assert.deepStrictEqual(result, {
        model: "anthropic/claude-sonnet-4.6",
        source: "profile",
      })
    })
  )

  it.effect("falls back to the default AI Gateway model", () =>
    Effect.gen(function* () {
      const aiEnv = createAiEnv({
        AI_GATEWAY_DEFAULT_MODEL: "openai/gpt-5.4",
      })
      const result = yield* resolveAiGatewayModelEffect({
        aiEnv,
        modelProfile: "default",
      })

      assert.deepStrictEqual(result, {
        model: "openai/gpt-5.4",
        source: "default",
      })
    })
  )

  it.effect("fails loudly when no model matches the requested profile", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        resolveAiGatewayModelEffect({
          aiEnv: createAiEnv({}),
          modelProfile: "document-ocr",
        })
      )

      assert.instanceOf(error, AiConfigurationError)
      assert.match(error.reason, /document-ocr/)
    })
  )

  it.effect("accepts AI Gateway API key authentication", () =>
    Effect.gen(function* () {
      const result = yield* requireAiGatewayAuthenticationEffect(
        createAiEnv({
          AI_GATEWAY_API_KEY: "ai_gateway_key",
        })
      )

      assert.strictEqual(result, "api_key")
    })
  )

  it.effect("accepts Vercel OIDC authentication", () =>
    Effect.gen(function* () {
      const result = yield* requireAiGatewayAuthenticationEffect(
        createAiEnv({
          VERCEL_OIDC_TOKEN: "oidc_token",
        })
      )

      assert.strictEqual(result, "oidc")
    })
  )

  it.effect("fails loudly without AI Gateway credentials", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(requireAiGatewayAuthenticationEffect(createAiEnv({})))

      assert.instanceOf(error, AiConfigurationError)
      assert.match(error.reason, /AI_GATEWAY_API_KEY or VERCEL_OIDC_TOKEN/)
    })
  )
})
