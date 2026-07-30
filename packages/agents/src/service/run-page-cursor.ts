import { createHmac, timingSafeEqual } from "node:crypto"

import { Effect } from "effect"
import { z } from "zod"

import type { AgentRunStatus } from "../agents.js"
import { AgentsInvalidCursorError } from "../errors.js"
import type { AgentRunPageAnchor } from "../repository/index.js"

const agentRunCursorVersion = 1
const agentRunCursorOrder = "created_at_desc_id_desc"
const cursorSignatureDomain = "agents.run.cursor.v1"

const cursorPayloadSchema = z
  .object({
    anchor: z
      .object({
        createdAt: z.iso.datetime(),
        id: z.string().min(1),
      })
      .strict(),
    order: z.literal(agentRunCursorOrder),
    scope: z
      .object({
        organizationId: z.string().min(1),
        status: z.string().nullable(),
        workspaceId: z.string().nullable(),
        workspaceMode: z.enum(["all", "exact"]),
      })
      .strict(),
    version: z.literal(agentRunCursorVersion),
  })
  .strict()

type AgentRunCursorPayload = z.infer<typeof cursorPayloadSchema>

export type AgentRunCursorScope = {
  readonly organizationId: string
  readonly status?: AgentRunStatus
  readonly workspaceId?: string | null
}

export function encodeAgentRunCursor(
  anchor: AgentRunPageAnchor,
  scope: AgentRunCursorScope,
  signingKey: string
): string {
  const payload: AgentRunCursorPayload = {
    anchor: {
      createdAt: anchor.createdAt,
      id: anchor.id,
    },
    order: agentRunCursorOrder,
    scope: normalizeScope(scope),
    version: agentRunCursorVersion,
  }
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")

  return `${encodedPayload}.${signPayload(encodedPayload, signingKey)}`
}

export const decodeAgentRunCursorEffect = Effect.fn("agents.cursor.decodeRunPage")(function* (
  cursor: string,
  scope: AgentRunCursorScope,
  signingKey: string
) {
  const payload = yield* Effect.try({
    try: () => decodeCursor(cursor, signingKey),
    catch: () => new AgentsInvalidCursorError({ reason: "malformed_or_tampered" }),
  })

  if (!scopesEqual(payload.scope, normalizeScope(scope))) {
    return yield* Effect.fail(new AgentsInvalidCursorError({ reason: "query_mismatch" }))
  }

  return {
    createdAt: payload.anchor.createdAt,
    id: payload.anchor.id,
  } satisfies AgentRunPageAnchor
})

function decodeCursor(cursor: string, signingKey: string): AgentRunCursorPayload {
  const [encodedPayload, encodedSignature, extra] = cursor.split(".")

  if (
    extra !== undefined ||
    encodedPayload === undefined ||
    encodedPayload.length === 0 ||
    encodedSignature === undefined ||
    encodedSignature.length === 0 ||
    Buffer.from(encodedPayload, "base64url").toString("base64url") !== encodedPayload ||
    Buffer.from(encodedSignature, "base64url").toString("base64url") !== encodedSignature
  ) {
    throw new Error("Invalid cursor envelope.")
  }

  const expectedSignature = Buffer.from(signPayload(encodedPayload, signingKey), "base64url")
  const actualSignature = Buffer.from(encodedSignature, "base64url")

  if (
    actualSignature.length !== expectedSignature.length ||
    !timingSafeEqual(actualSignature, expectedSignature)
  ) {
    throw new Error("Invalid cursor signature.")
  }

  return cursorPayloadSchema.parse(
    JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"))
  )
}

function signPayload(encodedPayload: string, signingKey: string): string {
  return createHmac("sha256", signingKey)
    .update(`${cursorSignatureDomain}\0${encodedPayload}`, "utf8")
    .digest("base64url")
}

function normalizeScope(scope: AgentRunCursorScope): AgentRunCursorPayload["scope"] {
  return {
    organizationId: scope.organizationId,
    status: scope.status ?? null,
    workspaceId: scope.workspaceId ?? null,
    workspaceMode: scope.workspaceId === undefined ? "all" : "exact",
  }
}

function scopesEqual(
  left: AgentRunCursorPayload["scope"],
  right: AgentRunCursorPayload["scope"]
): boolean {
  return (
    left.organizationId === right.organizationId &&
    left.status === right.status &&
    left.workspaceId === right.workspaceId &&
    left.workspaceMode === right.workspaceMode
  )
}
