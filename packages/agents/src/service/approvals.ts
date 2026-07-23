import type { AuditService } from "@repo/audit"
import { Effect } from "effect"

import {
  type AgentActionId,
  agentApprovalAccessResource,
  requireAgentActionAccessEffect,
} from "../access.js"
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
import type { AgentsRepository } from "../repository/index.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import {
  assertToolInvocationCanRequestApprovalEffect,
  getApprovalRecordEffect,
  getNonTerminalRunRecordEffect,
  getOptionalToolInvocationEffect,
} from "./records.js"
import { assertContextEffect, assertNonEmptyStringEffect } from "./scope.js"
import { approvalResolutionToolStatusValues, updateRunStatusOrNotFoundEffect } from "./status.js"
import {
  recordAgentToolInvocationWithRepositoriesEffect,
  validateToolInvocationExecutionLinkEffect,
} from "./tool-invocations.js"
import { getToolDescriptorEffect } from "./tool-policy.js"
import type {
  AgentsService,
  RequestAgentApprovalInput,
  RequestAgentToolApprovalInput,
  ResolveAgentApprovalInput,
} from "./types.js"

export function createAgentApprovalOperations(
  dependencies: AgentsServiceDependencies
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

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      createAgentApprovalRequestWithRepositoriesEffect(dependencies, {
        auditService,
        actionId: "agents.approval.request",
        context,
        input,
        repository,
      })
    )
  })

  const requestAgentToolApprovalEffect = Effect.fn("agents.service.requestToolApproval")(function* (
    context: AgentOrganizationContext,
    input: RequestAgentToolApprovalInput
  ) {
    yield* assertContextEffect(context)
    yield* assertNonEmptyStringEffect(input.reason, "reason")
    yield* assertNonEmptyStringEffect(input.toolCallId, "toolCallId")

    const descriptor = yield* getToolDescriptorEffect(dependencies.toolsService, input.toolId)
    yield* validateToolInvocationExecutionLinkEffect(dependencies, {
      context,
      descriptor,
      input,
    })

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const toolInvocation = yield* recordAgentToolInvocationWithRepositoriesEffect(
          dependencies,
          {
            auditService,
            context,
            descriptor,
            input: {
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
            },
            repository,
          }
        )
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

        const approval = yield* createAgentApprovalRequestWithRepositoriesEffect(dependencies, {
          auditService,
          actionId: "agents.tool.approval.request",
          context,
          input: {
            agentRunId: input.agentRunId,
            expiresAt: input.expiresAt ?? null,
            metadataJson: input.metadataJson ?? null,
            reason: input.reason,
            toolInvocationId: toolInvocation.id,
          },
          repository,
        })

        return {
          approval,
          toolInvocation,
        }
      })
    )
  })

  const resolveAgentApprovalEffect = Effect.fn("agents.service.resolveApproval")(function* (
    context: AgentOrganizationContext,
    input: ResolveAgentApprovalInput
  ) {
    yield* assertContextEffect(context)

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const approval = yield* getApprovalRecordEffect(
          repository,
          context,
          input.approvalRequestId
        )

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

        yield* requireAgentActionAccessEffect({
          actionId: "agents.approval.resolve",
          context,
          repository,
          resource: agentApprovalAccessResource({
            id: approval.id,
            organizationId: approval.organizationId,
            workspaceId: approval.workspaceId,
          }),
          workspaceId: approval.workspaceId,
        })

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
          const updatedToolInvocation = yield* repository.updateAgentToolInvocationStatusEffect({
            organizationId: context.organizationId,
            toolInvocationId: approval.toolInvocationId,
            values: approvalResolutionToolStatusValues(input.status, resolvedAt),
          })

          if (!updatedToolInvocation) {
            return yield* Effect.fail(
              new AgentsNotFoundError({
                resourceId: approval.toolInvocationId,
                resourceType: agentToolInvocationResourceType,
              })
            )
          }
        }

        const hasPendingApprovals = yield* repository.hasPendingAgentApprovalRequestsByRunIdEffect({
          agentRunId: run.id,
          organizationId: context.organizationId,
        })

        yield* updateRunStatusOrNotFoundEffect(repository, context, {
          agentRunId: run.id,
          values: {
            startedAt: run.startedAt,
            status: hasPendingApprovals ? "waiting_for_approval" : "running",
          },
        })

        yield* recordAgentApprovalResolvedAuditEffect(auditService, {
          actor: context.actor,
          approval: updated,
        })

        return updated
      })
    )
  })

  return {
    requestAgentApprovalEffect,
    requestAgentToolApprovalEffect,
    resolveAgentApprovalEffect,
  }
}

const createAgentApprovalRequestWithRepositoriesEffect = Effect.fn(
  "agents.service.createApprovalRequestWithRepositories"
)(function* (
  dependencies: AgentsServiceDependencies,
  input: {
    readonly auditService: AuditService
    readonly actionId: AgentActionId
    readonly context: AgentOrganizationContext
    readonly input: RequestAgentApprovalInput
    readonly repository: AgentsRepository
  }
) {
  const run = yield* getNonTerminalRunRecordEffect(
    input.repository,
    input.context,
    input.input.agentRunId,
    "request approval"
  )
  const toolInvocation = yield* getOptionalToolInvocationEffect(
    input.repository,
    input.context,
    input.input.toolInvocationId ?? null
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

  yield* requireAgentActionAccessEffect({
    actionId: input.actionId,
    context: input.context,
    repository: input.repository,
    resource: agentApprovalAccessResource({
      organizationId: run.organizationId,
      workspaceId: run.workspaceId,
    }),
    workspaceId: run.workspaceId,
  })

  const approval = yield* input.repository.createAgentApprovalRequestEffect({
    agentRunId: run.id,
    createdAt: dependencies.now(),
    expiresAt: input.input.expiresAt ?? null,
    id: dependencies.createApprovalRequestId(),
    metadataJson: input.input.metadataJson ?? null,
    organizationId: run.organizationId,
    reason: input.input.reason,
    requestedByActorId: input.context.actor.id ?? null,
    requestedByActorType: input.context.actor.type,
    toolInvocationId: toolInvocation?.id ?? null,
    workspaceId: run.workspaceId,
  })

  if (toolInvocation) {
    yield* input.repository.updateAgentToolInvocationStatusEffect({
      organizationId: input.context.organizationId,
      toolInvocationId: toolInvocation.id,
      values: {
        approvalRequired: true,
        status: "waiting_for_approval",
      },
    })
  }

  yield* input.repository.updateAgentRunStatusEffect({
    agentRunId: run.id,
    organizationId: input.context.organizationId,
    values: {
      startedAt: run.startedAt,
      status: "waiting_for_approval",
    },
  })

  yield* recordAgentApprovalRequestedAuditEffect(input.auditService, {
    actor: input.context.actor,
    approval,
  })

  return approval
})
