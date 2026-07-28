import { Effect } from "effect"

import { AccessInputError } from "./errors.js"

export const accessActorTypes = ["user", "api_key", "agent", "workflow", "system"] as const

export type AccessActorType = (typeof accessActorTypes)[number]

export const accessTrustedActorTypes = ["workflow", "system"] as const

export type AccessTrustedActorType = (typeof accessTrustedActorTypes)[number]

export const accessDenialReasonCodes = [
  "action_metadata_missing",
  "action_not_found",
  "action_permission_missing",
  "action_visibility_denied",
  "actor_organization_missing",
  "actor_type_unsupported",
  "agent_action_denied",
  "agent_permission_denied",
  "api_key_scope_denied",
  "membership_missing",
  "permission_missing",
  "resource_not_found",
  "resource_tenant_mismatch",
  "trusted_actor_required",
  "workspace_out_of_scope",
] as const

export type AccessDenialReasonCode = (typeof accessDenialReasonCodes)[number]

export type AccessPermissionRequirementInput = {
  readonly permissions: readonly string[]
  readonly resource: string
}

export type AccessPermissionRequirement = {
  readonly permissions: readonly string[]
  readonly resource: string
}

export type AccessResourceInput = {
  readonly id?: string | null
  readonly organizationId?: string | null
  readonly type: string
  readonly workspaceId?: string | null
}

export type AccessResource = {
  readonly id: string | null
  readonly organizationId: string | null
  readonly type: string
  readonly workspaceId: string | null
}

type AccessActorScope = {
  readonly organizationId: string | null
  readonly workspaceId: string | null
}

export type UserAccessActor = AccessActorScope & {
  readonly type: "user"
  readonly userId: string
}

export type ApiKeyAccessActor = AccessActorScope & {
  readonly apiKeyId: string
  readonly configId: string | null
  readonly environment: string | null
  readonly type: "api_key"
}

export type AgentAccessActor = AccessActorScope & {
  readonly agentProfileId: string | null
  readonly agentRunId: string
  readonly type: "agent"
}

export type WorkflowAccessActor = AccessActorScope & {
  readonly type: "workflow"
  readonly workflowId: string
  readonly workflowRunId: string | null
}

export type SystemAccessActor = AccessActorScope & {
  readonly systemId: string
  readonly type: "system"
}

export type AccessActor =
  | UserAccessActor
  | ApiKeyAccessActor
  | AgentAccessActor
  | WorkflowAccessActor
  | SystemAccessActor

export type AccessActorInput = {
  readonly agentProfileId?: string | null
  readonly agentRunId?: string | null
  readonly apiKeyId?: string | null
  readonly configId?: string | null
  readonly environment?: string | null
  readonly organizationId?: string | null
  readonly systemId?: string | null
  readonly type: string
  readonly userId?: string | null
  readonly workflowId?: string | null
  readonly workflowRunId?: string | null
  readonly workspaceId?: string | null
}

export type AccessRequestInput = {
  readonly actionId?: string | null
  readonly actor: AccessActorInput
  readonly organizationId: string
  readonly requiredPermissions?: readonly AccessPermissionRequirementInput[]
  readonly resource?: AccessResourceInput | null
  readonly workspaceId?: string | null
}

export type AccessRequest = {
  readonly actionId: string | null
  readonly actor: AccessActor
  readonly organizationId: string
  readonly requiredPermissions: readonly AccessPermissionRequirement[]
  readonly resource: AccessResource | null
  readonly workspaceId: string | null
}

export type AccessDecisionContext = {
  readonly actionId: string | null
  readonly actorType: AccessActorType
  readonly organizationId: string
  readonly resourceId: string | null
  readonly resourceType: string | null
  readonly workspaceId: string | null
}

export type AccessAllowedDecision = AccessDecisionContext & {
  readonly allowed: true
  readonly reasonCode: "allowed"
  readonly safeSummary: string
}

export type AccessDeniedDecision = AccessDecisionContext & {
  readonly allowed: false
  readonly reasonCode: AccessDenialReasonCode
  readonly safeSummary: string
}

export type AccessDecision = AccessAllowedDecision | AccessDeniedDecision

export type CreateAccessAllowedDecisionInput = {
  readonly request: AccessRequest
  readonly safeSummary?: string
}

export type CreateAccessDeniedDecisionInput = {
  readonly reasonCode: AccessDenialReasonCode
  readonly request: AccessRequest
  readonly safeSummary: string
}

export function isAccessActorType(value: string): value is AccessActorType {
  return accessActorTypes.some((actorType) => actorType === value)
}

export function isAccessTrustedActorType(value: string): value is AccessTrustedActorType {
  return accessTrustedActorTypes.some((actorType) => actorType === value)
}

export function isAccessDenialReasonCode(value: string): value is AccessDenialReasonCode {
  return accessDenialReasonCodes.some((reasonCode) => reasonCode === value)
}

export function createAccessPermissionKey(input: {
  readonly permission: string
  readonly resource: string
}): string {
  return `${input.resource}:${input.permission}`
}

export const normalizeAccessActorTypeEffect = Effect.fn("access.vocabulary.normalizeActorType")(
  function* (value: string) {
    const normalized = yield* normalizeRequiredTextEffect("actor.type", value)

    if (isAccessActorType(normalized)) {
      return normalized
    }

    return yield* Effect.fail(
      new AccessInputError({
        field: "actor.type",
        message: `Unsupported access actor type: ${normalized}.`,
      })
    )
  }
)

export const normalizeAccessActorEffect = Effect.fn("access.vocabulary.normalizeActor")(function* (
  input: AccessActorInput
) {
  const type = yield* normalizeAccessActorTypeEffect(input.type)
  const organizationId = yield* normalizeOptionalTextEffect(
    "actor.organizationId",
    input.organizationId
  )
  const workspaceId = yield* normalizeOptionalTextEffect("actor.workspaceId", input.workspaceId)

  switch (type) {
    case "agent":
      return {
        agentProfileId: yield* normalizeOptionalTextEffect(
          "actor.agentProfileId",
          input.agentProfileId
        ),
        agentRunId: yield* normalizeRequiredTextEffect("actor.agentRunId", input.agentRunId),
        organizationId,
        type,
        workspaceId,
      } satisfies AgentAccessActor
    case "api_key":
      return {
        apiKeyId: yield* normalizeRequiredTextEffect("actor.apiKeyId", input.apiKeyId),
        configId: yield* normalizeOptionalTextEffect("actor.configId", input.configId),
        environment: yield* normalizeOptionalTextEffect("actor.environment", input.environment),
        organizationId,
        type,
        workspaceId,
      } satisfies ApiKeyAccessActor
    case "system":
      return {
        organizationId,
        systemId: yield* normalizeRequiredTextEffect("actor.systemId", input.systemId),
        type,
        workspaceId,
      } satisfies SystemAccessActor
    case "user":
      return {
        organizationId,
        type,
        userId: yield* normalizeRequiredTextEffect("actor.userId", input.userId),
        workspaceId,
      } satisfies UserAccessActor
    case "workflow":
      return {
        organizationId,
        type,
        workflowId: yield* normalizeRequiredTextEffect("actor.workflowId", input.workflowId),
        workflowRunId: yield* normalizeOptionalTextEffect(
          "actor.workflowRunId",
          input.workflowRunId
        ),
        workspaceId,
      } satisfies WorkflowAccessActor
  }
})

export const normalizeAccessResourceEffect = Effect.fn("access.vocabulary.normalizeResource")(
  function* (input: AccessResourceInput) {
    return {
      id: yield* normalizeOptionalTextEffect("resource.id", input.id),
      organizationId: yield* normalizeOptionalTextEffect(
        "resource.organizationId",
        input.organizationId
      ),
      type: yield* normalizeRequiredTextEffect("resource.type", input.type),
      workspaceId: yield* normalizeOptionalTextEffect("resource.workspaceId", input.workspaceId),
    } satisfies AccessResource
  }
)

export const normalizeAccessPermissionRequirementEffect = Effect.fn(
  "access.vocabulary.normalizePermissionRequirement"
)(function* (input: AccessPermissionRequirementInput) {
  return {
    permissions: yield* normalizeRequiredTextListEffect(
      "permission.permissions",
      input.permissions
    ),
    resource: yield* normalizeRequiredTextEffect("permission.resource", input.resource),
  } satisfies AccessPermissionRequirement
})

export const normalizeAccessRequestEffect = Effect.fn("access.vocabulary.normalizeRequest")(
  function* (input: AccessRequestInput) {
    const requiredPermissions = yield* Effect.all(
      (input.requiredPermissions ?? []).map((requirement) =>
        normalizeAccessPermissionRequirementEffect(requirement)
      )
    )

    return {
      actionId: yield* normalizeOptionalTextEffect("actionId", input.actionId),
      actor: yield* normalizeAccessActorEffect(input.actor),
      organizationId: yield* normalizeRequiredTextEffect("organizationId", input.organizationId),
      requiredPermissions,
      resource:
        input.resource === undefined || input.resource === null
          ? null
          : yield* normalizeAccessResourceEffect(input.resource),
      workspaceId: yield* normalizeOptionalTextEffect("workspaceId", input.workspaceId),
    } satisfies AccessRequest
  }
)

export function createAccessDecisionContext(request: AccessRequest): AccessDecisionContext {
  return {
    actionId: request.actionId,
    actorType: request.actor.type,
    organizationId: request.organizationId,
    resourceId: request.resource?.id ?? null,
    resourceType: request.resource?.type ?? null,
    workspaceId: request.workspaceId,
  }
}

export function createAccessAllowedDecision(
  input: CreateAccessAllowedDecisionInput
): AccessAllowedDecision {
  return {
    ...createAccessDecisionContext(input.request),
    allowed: true,
    reasonCode: "allowed",
    safeSummary: input.safeSummary ?? "Access allowed.",
  }
}

export function createAccessDeniedDecision(
  input: CreateAccessDeniedDecisionInput
): AccessDeniedDecision {
  return {
    ...createAccessDecisionContext(input.request),
    allowed: false,
    reasonCode: input.reasonCode,
    safeSummary: input.safeSummary,
  }
}

const normalizeRequiredTextEffect = Effect.fn("access.vocabulary.normalizeRequiredText")(function* (
  field: string,
  value: unknown
) {
  if (typeof value !== "string") {
    return yield* Effect.fail(
      new AccessInputError({
        field,
        message: `${field} must be a string.`,
      })
    )
  }

  const normalized = value.trim()

  if (!normalized) {
    return yield* Effect.fail(
      new AccessInputError({
        field,
        message: `${field} must be a non-empty string.`,
      })
    )
  }

  return normalized
})

const normalizeOptionalTextEffect = Effect.fn("access.vocabulary.normalizeOptionalText")(function* (
  field: string,
  value: unknown
) {
  if (value === undefined || value === null) {
    return null
  }

  if (typeof value !== "string") {
    return yield* Effect.fail(
      new AccessInputError({
        field,
        message: `${field} must be a string when provided.`,
      })
    )
  }

  const normalized = value.trim()

  return normalized.length > 0 ? normalized : null
})

const normalizeRequiredTextListEffect = Effect.fn("access.vocabulary.normalizeRequiredTextList")(
  function* (field: string, values: readonly string[]) {
    if (!Array.isArray(values)) {
      return yield* Effect.fail(
        new AccessInputError({
          field,
          message: `${field} must be an array of strings.`,
        })
      )
    }

    const normalizedValues: string[] = []

    for (const [index, value] of values.entries()) {
      normalizedValues.push(yield* normalizeRequiredTextEffect(`${field}[${index}]`, value))
    }

    const uniqueValues = [...new Set(normalizedValues)]

    if (uniqueValues.length === 0) {
      return yield* Effect.fail(
        new AccessInputError({
          field,
          message: `${field} must contain at least one value.`,
        })
      )
    }

    return uniqueValues
  }
)
