import { Effect } from "effect"

import type { AgentOrganizationContext } from "../agents.js"
import { AgentsInputError, AgentsScopeMismatchError } from "../errors.js"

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
  if (workspaceId && context.workspaceId && workspaceId !== context.workspaceId) {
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

export const assertConversationLinkScopeEffect = Effect.fn(
  "agents.service.assertConversationScope"
)(function* (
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
    if (context.workspaceId && record.workspaceId && context.workspaceId !== record.workspaceId) {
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
