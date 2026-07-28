import { Effect } from "effect"

import type { AgentOrganizationContext } from "../agents.js"
import { AgentsInputError, AgentsScopeMismatchError } from "../errors.js"

export function snapshotAgentOrganizationContext(
  context: AgentOrganizationContext
): AgentOrganizationContext {
  const authorizationActor = context.authorization.actor

  return {
    actor: {
      id: context.actor.id,
      type: context.actor.type,
    },
    authorization: {
      actor: {
        agentProfileId: authorizationActor.agentProfileId,
        agentRunId: authorizationActor.agentRunId,
        apiKeyId: authorizationActor.apiKeyId,
        configId: authorizationActor.configId,
        environment: authorizationActor.environment,
        organizationId: authorizationActor.organizationId,
        systemId: authorizationActor.systemId,
        type: authorizationActor.type,
        userId: authorizationActor.userId,
        workflowId: authorizationActor.workflowId,
        workflowRunId: authorizationActor.workflowRunId,
        workspaceId: authorizationActor.workspaceId,
      },
      allowedActionIds: context.authorization.allowedActionIds
        ? [...context.authorization.allowedActionIds]
        : undefined,
      permissionGrants: context.authorization.permissionGrants?.map((grant) => ({
        permissions: [...grant.permissions],
        resource: grant.resource,
      })),
    },
    correlationId: context.correlationId,
    organizationId: context.organizationId,
    requestId: context.requestId,
    workspaceId: context.workspaceId,
  }
}

export const assertContextEffect = Effect.fn("agents.service.assertContext")(function* (
  context: AgentOrganizationContext
) {
  yield* assertNonEmptyStringEffect(context.organizationId, "organizationId")
  yield* assertNonEmptyStringEffect(context.actor.type, "actor.type")

  if (context.actor.id !== undefined && context.actor.id !== null) {
    yield* assertNonEmptyStringEffect(context.actor.id, "actor.id")
  }
})

export const assertNonEmptyStringEffect = Effect.fn("agents.service.assertNonEmptyString")(
  function* (value: string, field: string) {
    if (value.trim().length === 0) {
      return yield* Effect.fail(
        new AgentsInputError({
          field,
          message: `${field} is required.`,
        })
      )
    }
  }
)

export const assertWorkspaceInputMatchesContextEffect = Effect.fn(
  "agents.service.assertWorkspaceInput"
)(function* (context: AgentOrganizationContext, workspaceId: string | null) {
  if (
    workspaceId !== null &&
    workspaceId.length > 0 &&
    context.workspaceId !== null &&
    context.workspaceId !== undefined &&
    context.workspaceId.length > 0 &&
    workspaceId !== context.workspaceId
  ) {
    return yield* Effect.fail(
      new AgentsScopeMismatchError({
        actualOrganizationId: context.organizationId,
        actualWorkspaceId: workspaceId,
        expectedOrganizationId: context.organizationId,
        expectedWorkspaceId: context.workspaceId,
        resourceId: workspaceId,
        resourceType: "workspace",
      })
    )
  }
})

export const assertChatLinkScopeEffect = Effect.fn("agents.service.assertChatScope")(function* (
  context: AgentOrganizationContext,
  record: {
    readonly organizationId: string
    readonly resourceId: string
    readonly resourceType: string
    readonly workspaceId: string | null
  }
) {
  if (record.organizationId !== context.organizationId) {
    return yield* Effect.fail(
      new AgentsScopeMismatchError({
        actualOrganizationId: record.organizationId,
        actualWorkspaceId: record.workspaceId,
        expectedOrganizationId: context.organizationId,
        expectedWorkspaceId: context.workspaceId ?? null,
        resourceId: record.resourceId,
        resourceType: record.resourceType,
      })
    )
  }

  yield* assertRecordWorkspaceScopeEffect(context, record)
})

export const assertRecordWorkspaceScopeEffect = Effect.fn("agents.service.assertWorkspaceScope")(
  function* (
    context: AgentOrganizationContext,
    record: {
      readonly resourceId: string
      readonly resourceType: string
      readonly workspaceId: string | null
    }
  ) {
    if (
      context.workspaceId !== null &&
      context.workspaceId !== undefined &&
      context.workspaceId.length > 0 &&
      record.workspaceId !== null &&
      record.workspaceId.length > 0 &&
      context.workspaceId !== record.workspaceId
    ) {
      return yield* Effect.fail(
        new AgentsScopeMismatchError({
          actualOrganizationId: context.organizationId,
          actualWorkspaceId: record.workspaceId,
          expectedOrganizationId: context.organizationId,
          expectedWorkspaceId: context.workspaceId,
          resourceId: record.resourceId,
          resourceType: record.resourceType,
        })
      )
    }
  }
)
