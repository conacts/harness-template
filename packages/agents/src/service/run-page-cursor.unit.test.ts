import { createHash, createHmac } from "node:crypto"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AgentsInvalidCursorError } from "../errors.js"
import { decodeAgentRunCursorEffect, encodeAgentRunCursor } from "./run-page-cursor.js"

const scope = {
  organizationId: "org_1",
  status: "running" as const,
  workspaceId: "workspace_1",
}
const anchor = {
  createdAt: "2026-01-02T03:04:05.000123Z",
  id: "run_2",
}
const signingKey = "agent-run-cursor-test-signing-key-1234567890"

describe("agent run page cursors", () => {
  it.effect("round trips a versioned URL-safe cursor", () =>
    Effect.gen(function* () {
      const cursor = encodeAgentRunCursor(anchor, scope, signingKey)
      const decoded = yield* decodeAgentRunCursorEffect(cursor, scope, signingKey)

      assert.match(cursor, /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)
      assert.deepStrictEqual(decoded, anchor)
    })
  )

  it.effect("rejects malformed and tampered cursors with a safe typed error", () =>
    Effect.gen(function* () {
      const cursor = encodeAgentRunCursor(anchor, scope, signingKey)
      const malformedError = yield* Effect.flip(
        decodeAgentRunCursorEffect("not-a-cursor", scope, signingKey)
      )
      const replacement = cursor.endsWith("a") ? "b" : "a"
      const tamperedError = yield* Effect.flip(
        decodeAgentRunCursorEffect(`${cursor.slice(0, -1)}${replacement}`, scope, signingKey)
      )

      assert.instanceOf(malformedError, AgentsInvalidCursorError)
      assert.strictEqual(malformedError.reason, "malformed_or_tampered")
      assert.instanceOf(tamperedError, AgentsInvalidCursorError)
      assert.strictEqual(tamperedError.reason, "malformed_or_tampered")
    })
  )

  it.effect("rejects a changed payload with a recomputed public digest", () =>
    Effect.gen(function* () {
      const cursor = encodeAgentRunCursor(anchor, scope, signingKey)
      const [encodedPayload] = cursor.split(".")
      const payload = Buffer.from(encodedPayload ?? "", "base64url").toString("utf8")
      const changedPayload = Buffer.from(
        payload.replace(`"id":"${anchor.id}"`, `"id":"run_attacker_selected"`),
        "utf8"
      ).toString("base64url")

      assert.notStrictEqual(changedPayload, encodedPayload)
      const forgedCursor = `${changedPayload}.${digestPayloadPublicly(changedPayload)}`
      const error = yield* Effect.flip(decodeAgentRunCursorEffect(forgedCursor, scope, signingKey))

      assert.instanceOf(error, AgentsInvalidCursorError)
      assert.strictEqual(error.reason, "malformed_or_tampered")
    })
  )

  it.effect("rejects unsupported versions and changed query scope", () =>
    Effect.gen(function* () {
      const cursor = encodeAgentRunCursor(anchor, scope, signingKey)
      const unsupportedPayload = Buffer.from(
        JSON.stringify({
          anchor: {
            createdAt: anchor.createdAt,
            id: anchor.id,
          },
          order: "created_at_desc_id_desc",
          scope: {
            organizationId: scope.organizationId,
            status: scope.status,
            workspaceId: scope.workspaceId,
            workspaceMode: "exact",
          },
          version: 2,
        }),
        "utf8"
      ).toString("base64url")
      const unsupportedCursor = `${unsupportedPayload}.${signPayload(unsupportedPayload)}`
      const versionError = yield* Effect.flip(
        decodeAgentRunCursorEffect(unsupportedCursor, scope, signingKey)
      )
      const organizationError = yield* Effect.flip(
        decodeAgentRunCursorEffect(
          cursor,
          {
            ...scope,
            organizationId: "org_2",
          },
          signingKey
        )
      )
      const workspaceError = yield* Effect.flip(
        decodeAgentRunCursorEffect(
          cursor,
          {
            ...scope,
            workspaceId: "workspace_2",
          },
          signingKey
        )
      )
      const statusError = yield* Effect.flip(
        decodeAgentRunCursorEffect(
          cursor,
          {
            ...scope,
            status: "completed",
          },
          signingKey
        )
      )

      assert.strictEqual(versionError.reason, "malformed_or_tampered")
      assert.strictEqual(organizationError.reason, "query_mismatch")
      assert.strictEqual(workspaceError.reason, "query_mismatch")
      assert.strictEqual(statusError.reason, "query_mismatch")
    })
  )
})

function digestPayloadPublicly(encodedPayload: string): string {
  return createHash("sha256")
    .update(`agents.run.cursor.v1\0${encodedPayload}`, "utf8")
    .digest("base64url")
}

function signPayload(encodedPayload: string): string {
  return createHmac("sha256", signingKey)
    .update(`agents.run.cursor.v1\0${encodedPayload}`, "utf8")
    .digest("base64url")
}
