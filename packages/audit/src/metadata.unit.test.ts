import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AuditMetadataError } from "./errors.js"
import { isSensitiveAuditMetadataKey, redactAuditMetadataEffect } from "./metadata.js"

describe("audit metadata", () => {
  it("redacts known sensitive keys without over-redacting safe raw-derived names", () => {
    assert.strictEqual(isSensitiveAuditMetadataKey("authorization"), true)
    assert.strictEqual(isSensitiveAuditMetadataKey("rawPrompt"), true)
    assert.strictEqual(isSensitiveAuditMetadataKey("api_key"), true)
    assert.strictEqual(isSensitiveAuditMetadataKey("providerResponseBody"), true)
    assert.strictEqual(isSensitiveAuditMetadataKey("rawPromptText"), true)
    assert.strictEqual(isSensitiveAuditMetadataKey("rawCount"), false)
  })

  it.effect("preserves JSON-compatible metadata and redacts nested secrets", () =>
    Effect.gen(function* () {
      const metadata = yield* redactAuditMetadataEffect({
        counts: [1, 2, 3],
        nested: {
          providerResponseBody: "provider payload",
          responseBody: "response payload",
          safe: "value",
          secret: "hidden",
        },
        rawCount: 3,
      })

      assert.deepStrictEqual(metadata, {
        counts: [1, 2, 3],
        nested: {
          providerResponseBody: "[REDACTED]",
          responseBody: "[REDACTED]",
          safe: "value",
          secret: "[REDACTED]",
        },
        rawCount: 3,
      })
    })
  )

  it.effect("rejects non-finite numbers", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        redactAuditMetadataEffect({
          latencyMs: Number.POSITIVE_INFINITY,
        })
      )

      assert.instanceOf(error, AuditMetadataError)
      assert.strictEqual(error.path, "$.latencyMs")
    })
  )
})
