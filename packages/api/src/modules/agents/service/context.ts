import type { ApiActorContext } from "@repo/auth"
import type {
  AgentActor,
  AgentJsonObject,
  AgentJsonValue,
  AgentOrganizationContext,
} from "@repo/agents"
import { Effect } from "effect"

import { createProductActorAccessAuthorization } from "../../../access-authorization.js"
import { AgentsOrganizationRequiredError } from "../errors.js"

export const createAgentContextEffect = Effect.fn("api.agents.service.createAgentContext")(
  function* (actor: ApiActorContext) {
    if (actor.organizationId === null || actor.organizationId.length === 0) {
      return yield* Effect.fail(new AgentsOrganizationRequiredError())
    }

    return {
      actor: createAgentActor(actor),
      authorization: createAgentAuthorization(actor),
      organizationId: actor.organizationId,
    } satisfies AgentOrganizationContext
  }
)

export function parseOptionalDate(value: string | null | undefined): Date | null {
  return value !== null && value !== undefined && value.length > 0 ? new Date(value) : null
}

export function normalizeOptionalAgentJsonObject(
  value: Readonly<Record<string, unknown>> | null | undefined
): AgentJsonObject | null | undefined {
  if (value === undefined) {
    return undefined
  }

  if (value === null) {
    return null
  }

  return normalizeAgentJsonObject(value)
}

function createAgentActor(actor: ApiActorContext): AgentActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

function createAgentAuthorization(
  actor: ApiActorContext
): AgentOrganizationContext["authorization"] {
  return createProductActorAccessAuthorization(actor)
}

function normalizeAgentJsonObject(value: Readonly<Record<string, unknown>>): AgentJsonObject {
  const normalized: Record<string, AgentJsonValue> = {}

  for (const [key, entry] of Object.entries(value)) {
    const jsonValue = normalizeAgentJsonValue(entry)

    if (jsonValue !== undefined) {
      normalized[key] = jsonValue
    }
  }

  return normalized
}

function normalizeAgentJsonValue(value: unknown): AgentJsonValue | undefined {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "number" ||
    typeof value === "string"
  ) {
    return value
  }

  if (Array.isArray(value)) {
    const normalized = value
      .map((entry) => normalizeAgentJsonValue(entry))
      .filter((entry): entry is AgentJsonValue => entry !== undefined)

    return normalized
  }

  if (isReadonlyRecord(value)) {
    return normalizeAgentJsonObject(value)
  }

  return undefined
}

function isReadonlyRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
