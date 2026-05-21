import { assert, describe, it } from "@effect/vitest"

import { createAiEnv } from "./env.js"

describe("createAiEnv", () => {
  it("defaults to fake mode and the default model profile", () => {
    const result = createAiEnv({})

    assert.strictEqual(result.AI_MODE, "fake")
    assert.strictEqual(result.AI_MODEL_PROFILE, "default")
  })

  it("rejects unknown modes", () => {
    assert.throws(
      () =>
        createAiEnv({
          AI_MODE: "sandbox",
        }),
      /Invalid AI environment/
    )
  })

  it("rejects placeholder model profiles", () => {
    assert.throws(
      () =>
        createAiEnv({
          AI_MODEL_PROFILE: "MODEL PROFILE",
        }),
      /Invalid AI environment/
    )
  })

  it("parses AI Gateway model configuration", () => {
    const result = createAiEnv({
      AI_GATEWAY_API_KEY: "ai_gateway_key",
      AI_GATEWAY_DEFAULT_MODEL: "openai/gpt-5.4",
      AI_GATEWAY_MODEL_PROFILES: JSON.stringify({
        "document-ocr": "anthropic/claude-sonnet-4.6",
      }),
      AI_MODE: "live",
      VERCEL_OIDC_TOKEN: "oidc_token",
    })

    assert.strictEqual(result.AI_GATEWAY_API_KEY, "ai_gateway_key")
    assert.strictEqual(result.AI_GATEWAY_DEFAULT_MODEL, "openai/gpt-5.4")
    assert.deepStrictEqual(result.AI_GATEWAY_MODEL_PROFILES, {
      "document-ocr": "anthropic/claude-sonnet-4.6",
    })
    assert.strictEqual(result.AI_MODE, "live")
    assert.strictEqual(result.VERCEL_OIDC_TOKEN, "oidc_token")
  })

  it("rejects gateway models without a provider prefix", () => {
    assert.throws(
      () =>
        createAiEnv({
          AI_GATEWAY_DEFAULT_MODEL: "gpt-5.4",
        }),
      /provider\/model/
    )
  })

  it("rejects invalid gateway model profile JSON", () => {
    assert.throws(
      () =>
        createAiEnv({
          AI_GATEWAY_MODEL_PROFILES: "not-json",
        }),
      /valid JSON/
    )
  })
})
