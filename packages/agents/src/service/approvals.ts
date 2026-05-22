import { Effect } from "effect"

import {
  agentApprovalRequestResourceType,
  agentRunResourceType,
  agentToolInvocationResourceType,
  type AgentOrganizationContext,
} from "../agents.js"
import {
  recordAgentApprovalRequestedAuditEffect,
  recordAgentApprovalResolvedAuditEffect,
} from "../audit/index.js"
import { AgentsLinkMismatchError, AgentsNotFoundError, AgentsStateError } from "../errors.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import {
  assertToolInvocationCanRequestApprovalEffect,
  getApprovalRecordEffect,
  getNonTerminalRunRecordEffect,
  getOptionalToolInvocationEffect,
} from "./records.js"
import { assertContextEffect, assertNonEmptyStringEffect } from "./scope.js"
import { approvalResolutionToolStatusValues } from "./status.js"
import type {
  AgentsService,
  RequestAgentApprovalInput,
  RequestAgentToolApprovalInput,
  ResolveAgentApprovalInput,
} from "./types.js"

type AgentToolInvocationOperations = Pick<AgentsService, "recordAgentToolInvocationEffect">

export function createAgentApprovalOperations(
  dependencies: AgentsServiceDependencies,
  toolInvocationOperations: AgentToolInvocationOperations
): Pick<
  AgentsService,
  "requestAgentApprovalEffect" | "requestAgentToolApprovalEffect" | "resolveAgentApprovalEffect"
> {
  const requestAgentApprovalEffect = Effect.fn("agents.service.requestApproval")(function* (
    context: AgentOrganizationContext,
    input: RequestAgentApprovalInput
  ) {
    yield* assertContextEffect(context)
    yield* assertNonEmptyStringEffect(input.reason, "reason")

    const repository = yield* dependencies.resolveRepositoryEffect()
    const run = yield* getNonTerminalRunRecordEffect(
      repository,
      context,
      input.agentRunId,
      "request approval"
    )
    const toolInvocation = yield* getOptionalToolInvocationEffect(
      repository,
      context,
      input.toolInvocationId ?? null
    )

    if (toolInvocation && toolInvocation.agentRunId !== run.id) {
      return yield* Effect.fail(
        new AgentsLinkMismatchError({
          leftResourceId: toolInvocation.id,
          leftResourceType: agentToolInvocationResourceType,
          rightResourceId: run.id,
          rightResourceType: agentRunResourceType,
        })
      )
    }

    if (toolInvocation) {
      yield* assertToolInvocationCanRequestApprovalEffect(toolInvocation)
    }

    const approval = yield* repository.createAgentApprovalRequestEffect({
      agentRunId: run.id,
      createdAt: dependencies.now(),
      expiresAt: input.expiresAt ?? null,
      id: dependencies.createApprovalRequestId(),
      metadataJson: input.metadataJson ?? null,
      organizationId: run.organizationId,
      reason: input.reason,
      requestedByActorId: context.actor.id ?? null,
      requestedByActorType: context.actor.type,
      toolInvocationId: toolInvocation?.id ?? null,
      workspaceId: run.workspaceId,
    })

    if (toolInvocation) {
      yield* repository.updateAgentToolInvocationStatusEffect({
        organizationId: context.organizationId,
        toolInvocationId: toolInvocation.id,
        values: {
          approvalRequired: true,
          status: "waiting_for_approval",
        },
      })
    }

    yield* repository.updateAgentRunStatusEffect({
      agentRunId: run.id,
      organizationId: context.organizationId,
      values: {
        startedAt: run.startedAt,
        status: "waiting_for_approval",
      },
    })

    yield* recordAgentApprovalRequestedAuditEffect(dependencies.auditService, {
      actor: context.actor,
      approval,
    })

    return approval
  })

  const requestAgentToolApprovalEffect = Effect.fn("agents.service.requestToolApproval")(function* (
    context: AgentOrganizationContext,
    input: RequestAgentToolApprovalInput
  ) {
    yield* assertContextEffect(context)
    yield* assertNonEmptyStringEffect(input.reason, "reason")
    yield* assertNonEmptyStringEffect(input.toolCallId, "toolCallId")

    const toolInvocation = yield* toolInvocationOperations.recordAgentToolInvocationEffect(
      context,
      {
        agentRunId: input.agentRunId,
        aiGenerationId: input.aiGenerationId ?? null,
        approvalRequired: true,
        input: input.input,
        inputHash: input.inputHash ?? null,
        redactedInputJson: input.redactedInputJson ?? null,
        status: "waiting_for_approval",
        toolCallId: input.toolCallId,
        toolId: input.toolId,
        toolName: input.toolName,
      }
    )
    const repository = yield* dependencies.resolveRepositoryEffect()
    const existingApproval =
      yield* repository.findLatestAgentApprovalRequestByToolInvocationIdEffect({
        organizationId: context.organizationId,
        toolInvocationId: toolInvocation.id,
      })

    if (existingApproval) {
      if (existingApproval.status === "pending") {
        return {
          approval: existingApproval,
          toolInvocation,
        }
      }

      return yield* Effect.fail(
        new AgentsStateError({
          action: "request approval for",
          resourceId: existingApproval.id,
          resourceType: agentApprovalRequestResourceType,
          status: existingApproval.status,
        })
      )
    }

    const approval = yield* requestAgentApprovalEffect(context, {
      agentRunId: input.agentRunId,
      expiresAt: input.expiresAt ?? null,
      metadataJson: input.metadataJson ?? null,
      reason: input.reason,
      toolInvocationId: toolInvocation.id,
    })

    return {
      approval,
      toolInvocation,
    }
  })

  const resolveAgentApprovalEffect = Effect.fn("agents.service.resolveApproval")(function* (
    context: AgentOrganizationContext,
    input: ResolveAgentApprovalInput
  ) {
    yield* assertContextEffect(context)

    const repository = yield* dependencies.resolveRepositoryEffect()
    const approval = yield* getApprovalRecordEffect(repository, context, input.approvalRequestId)

    if (approval.status !== "pending") {
      return yield* Effect.fail(
        new AgentsStateError({
          action: "resolve",
          resourceId: approval.id,
          resourceType: agentApprovalRequestResourceType,
          status: approval.status,
        })
      )
    }

    const run = yield* getNonTerminalRunRecordEffect(
      repository,
      context,
      approval.agentRunId,
      "resolve approval"
    )
    const resolvedAt = dependencies.now()
    const updated = yield* repository.updateAgentApprovalRequestStatusEffect({
      approvalRequestId: approval.id,
      organizationId: context.organizationId,
      values: {
        resolvedAt,
        resolvedByUserId: input.resolvedByUserId ?? null,
        status: input.status,
      },
    })

    if (!updated) {
      return yield* Effect.fail(
        new AgentsNotFoundError({
          resourceId: approval.id,
          resourceType: agentApprovalRequestResourceType,
        })
      )
    }

    if (approval.toolInvocationId) {
      yield* repository.updateAgentToolInvocationStatusEffect({
        organizationId: context.organizationId,
        toolInvocationId: approval.toolInvocationId,
        values: approvalResolutionToolStatusValues(input.status, resolvedAt),
      })
    }

    yield* repository.updateAgentRunStatusEffect({
      agentRunId: run.id,
      organizationId: context.organizationId,
      values: {
        startedAt: run.startedAt,
        status: "running",
      },
    })

    yield* recordAgentApprovalResolvedAuditEffect(dependencies.auditService, {
      actor: context.actor,
      approval: updated,
    })

    return updated
  })

  return {
    requestAgentApprovalEffect,
    requestAgentToolApprovalEffect,
    resolveAgentApprovalEffect,
  }
}
