import { Effect } from "effect"

import type { AgentOrganizationContext } from "../agents.js"
import {
  agentApprovalRequestResourceType,
  agentProfileResourceType,
  agentRunResourceType,
  agentToolInvocationResourceType,
} from "../agents.js"
import { AgentsLinkMismatchError, AgentsNotFoundError, AgentsStateError } from "../errors.js"
import type { AgentsRepository, AgentToolInvocationRecord } from "../repository/index.js"
import { assertContextEffect, assertRecordWorkspaceScopeEffect } from "./scope.js"
import { isTerminalRunStatus } from "./status.js"

type AgentsRecordRepository = Pick<
  AgentsRepository,
  | "findAgentApprovalRequestByIdEffect"
  | "findAgentProfileByIdEffect"
  | "findAgentRunByIdEffect"
  | "findAgentToolInvocationByIdEffect"
>

export const getOptionalProfileEffect = Effect.fn("agents.service.getOptionalProfile")(function* (
  repository: AgentsRecordRepository,
  context: AgentOrganizationContext,
  agentProfileId: string | null
) {
  if (agentProfileId === null || agentProfileId.length === 0) {
    return null
  }

  const profile = yield* repository.findAgentProfileByIdEffect({
    agentProfileId,
    organizationId: context.organizationId,
  })

  if (!profile) {
    return yield* Effect.fail(
      new AgentsNotFoundError({
        resourceId: agentProfileId,
        resourceType: agentProfileResourceType,
      })
    )
  }

  return profile
})

export const getRunRecordEffect = Effect.fn("agents.service.getRunRecord")(function* (
  repository: AgentsRecordRepository,
  context: AgentOrganizationContext,
  agentRunId: string
) {
  yield* assertContextEffect(context)

  const run = yield* repository.findAgentRunByIdEffect({
    agentRunId,
    organizationId: context.organizationId,
  })

  if (!run) {
    return yield* Effect.fail(
      new AgentsNotFoundError({
        resourceId: agentRunId,
        resourceType: agentRunResourceType,
      })
    )
  }

  yield* assertRecordWorkspaceScopeEffect(context, {
    resourceId: run.id,
    resourceType: agentRunResourceType,
    workspaceId: run.workspaceId,
  })

  return run
})

export const getNonTerminalRunRecordEffect = Effect.fn("agents.service.getNonTerminalRun")(
  function* (
    repository: AgentsRecordRepository,
    context: AgentOrganizationContext,
    agentRunId: string,
    action: string
  ) {
    const run = yield* getRunRecordEffect(repository, context, agentRunId)

    if (isTerminalRunStatus(run.status)) {
      return yield* Effect.fail(
        new AgentsStateError({
          action,
          resourceId: run.id,
          resourceType: agentRunResourceType,
          status: run.status,
        })
      )
    }

    return run
  }
)

export const getOptionalToolInvocationEffect = Effect.fn(
  "agents.service.getOptionalToolInvocation"
)(function* (
  repository: AgentsRecordRepository,
  context: AgentOrganizationContext,
  toolInvocationId: string | null
) {
  if (toolInvocationId === null || toolInvocationId.length === 0) {
    return null
  }

  const toolInvocation = yield* repository.findAgentToolInvocationByIdEffect({
    organizationId: context.organizationId,
    toolInvocationId,
  })

  if (!toolInvocation) {
    return yield* Effect.fail(
      new AgentsNotFoundError({
        resourceId: toolInvocationId,
        resourceType: agentToolInvocationResourceType,
      })
    )
  }

  yield* assertRecordWorkspaceScopeEffect(context, {
    resourceId: toolInvocation.id,
    resourceType: agentToolInvocationResourceType,
    workspaceId: toolInvocation.workspaceId,
  })

  return toolInvocation
})

export const getApprovalRecordEffect = Effect.fn("agents.service.getApproval")(function* (
  repository: AgentsRecordRepository,
  context: AgentOrganizationContext,
  approvalRequestId: string
) {
  const approval = yield* repository.findAgentApprovalRequestByIdEffect({
    approvalRequestId,
    organizationId: context.organizationId,
  })

  if (!approval) {
    return yield* Effect.fail(
      new AgentsNotFoundError({
        resourceId: approvalRequestId,
        resourceType: agentApprovalRequestResourceType,
      })
    )
  }

  yield* assertRecordWorkspaceScopeEffect(context, {
    resourceId: approval.id,
    resourceType: agentApprovalRequestResourceType,
    workspaceId: approval.workspaceId,
  })

  return approval
})

export const assertToolInvocationBelongsToRunEffect = Effect.fn(
  "agents.service.assertToolInvocationBelongsToRun"
)(function* (
  repository: AgentsRecordRepository,
  context: AgentOrganizationContext,
  toolInvocationId: string | null,
  agentRunId: string
) {
  const toolInvocation = yield* getOptionalToolInvocationEffect(
    repository,
    context,
    toolInvocationId
  )

  if (toolInvocation && toolInvocation.agentRunId !== agentRunId) {
    return yield* Effect.fail(
      new AgentsLinkMismatchError({
        leftResourceId: toolInvocation.id,
        leftResourceType: agentToolInvocationResourceType,
        rightResourceId: agentRunId,
        rightResourceType: agentRunResourceType,
      })
    )
  }
})

export const assertToolInvocationCanRequestApprovalEffect = Effect.fn(
  "agents.service.assertToolInvocationCanRequestApproval"
)(function* (toolInvocation: AgentToolInvocationRecord) {
  if (
    toolInvocation.status === "completed" ||
    toolInvocation.status === "failed" ||
    toolInvocation.status === "denied" ||
    toolInvocation.status === "canceled"
  ) {
    return yield* Effect.fail(
      new AgentsStateError({
        action: "request approval for",
        resourceId: toolInvocation.id,
        resourceType: agentToolInvocationResourceType,
        status: toolInvocation.status,
      })
    )
  }
})

export const assertApprovalBelongsToRunEffect = Effect.fn(
  "agents.service.assertApprovalBelongsToRun"
)(function* (
  repository: AgentsRecordRepository,
  context: AgentOrganizationContext,
  approvalRequestId: string | null,
  agentRunId: string
) {
  if (approvalRequestId === null || approvalRequestId.length === 0) {
    return
  }

  const approval = yield* getApprovalRecordEffect(repository, context, approvalRequestId)

  if (approval.agentRunId !== agentRunId) {
    return yield* Effect.fail(
      new AgentsLinkMismatchError({
        leftResourceId: approval.id,
        leftResourceType: agentApprovalRequestResourceType,
        rightResourceId: agentRunId,
        rightResourceType: agentRunResourceType,
      })
    )
  }
})
