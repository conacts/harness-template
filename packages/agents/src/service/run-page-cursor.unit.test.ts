import { createHash } from "node:crypto"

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
  createdAt: new Date("2026-01-02T03:04:05.000Z"),
  id: "run_2",
}

describe("agent run page cursors", () => {
  it.effect("round trips a versioned URL-safe cursor", () =>
    Effect.gen(function* () {
      const cursor = encodeAgentRunCursor(anchor, scope)
      const decoded = yield* decodeAgentRunCursorEffect(cursor, scope)

      assert.match(cursor, /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)
      assert.deepStrictEqual(decoded, anchor)
    })
  )

  it.effect("rejects malformed and tampered cursors with a safe typed error", () =>
    Effect.gen(function* () {
      const cursor = encodeAgentRunCursor(anchor, scope)
      const malformedError = yield* Effect.flip(decodeAgentRunCursorEffect("not-a-cursor", scope))
      const replacement = cursor.endsWith("a") ? "b" : "a"
      const tamperedError = yield* Effect.flip(
        decodeAgentRunCursorEffect(`${cursor.slice(0, -1)}${replacement}`, scope)
      )

      assert.instanceOf(malformedError, AgentsInvalidCursorError)
      assert.strictEqual(malformedError.reason, "malformed_or_tampered")
      assert.instanceOf(tamperedError, AgentsInvalidCursorError)
      assert.strictEqual(tamperedError.reason, "malformed_or_tampered")
    })
  )

  it.effect("rejects unsupported versions and changed query scope", () =>
    Effect.gen(function* () {
      const cursor = encodeAgentRunCursor(anchor, scope)
      const unsupportedPayload = Buffer.from(
        JSON.stringify({
          anchor: {
            createdAt: anchor.createdAt.toISOString(),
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
      const unsupportedCursor = `${unsupportedPayload}.${digestPayload(unsupportedPayload)}`
      const versionError = yield* Effect.flip(decodeAgentRunCursorEffect(unsupportedCursor, scope))
      const organizationError = yield* Effect.flip(
        decodeAgentRunCursorEffect(cursor, {
          ...scope,
          organizationId: "org_2",
        })
      )
      const workspaceError = yield* Effect.flip(
        decodeAgentRunCursorEffect(cursor, {
          ...scope,
          workspaceId: "workspace_2",
        })
      )
      const statusError = yield* Effect.flip(
        decodeAgentRunCursorEffect(cursor, {
          ...scope,
          status: "completed",
        })
      )

      assert.strictEqual(versionError.reason, "malformed_or_tampered")
      assert.strictEqual(organizationError.reason, "query_mismatch")
      assert.strictEqual(workspaceError.reason, "query_mismatch")
      assert.strictEqual(statusError.reason, "query_mismatch")
    })
  )
})

function digestPayload(encodedPayload: string): string {
  return createHash("sha256")
    .update(`agents.run.cursor.v1\0${encodedPayload}`, "utf8")
    .digest("base64url")
}
