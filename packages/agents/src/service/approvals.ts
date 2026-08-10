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
  type AgentJsonObject,
  type AgentOrganizationContext,
} from "../agents.js"
import {
  recordAgentApprovalRequestedAuditEffect,
  recordAgentApprovalResolvedAuditEffect,
} from "../audit/index.js"
import { AgentsLinkMismatchError, AgentsNotFoundError, AgentsStateError } from "../errors.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import { snapshotAgentJsonObject } from "./json.js"
import {
  assertToolInvocationCanRequestApprovalEffect,
  getApprovalRecordEffect,
  getNonTerminalRunRecordEffect,
  getOptionalToolInvocationEffect,
} from "./records.js"
import {
  assertContextEffect,
  assertNonEmptyStringEffect,
  snapshotAgentOrganizationContext,
} from "./scope.js"
import { approvalResolutionToolStatusValues, updateRunStatusOrNotFoundEffect } from "./status.js"
import {
  prepareAgentToolInvocationInput,
  preflightAgentToolInvocationAccessEffect,
  recordAgentToolInvocationWithRepositoriesEffect,
  validateToolInvocationExecutionLinkEffect,
} from "./tool-invocations.js"
import { getToolDescriptorEffect, isPreparedToolInputHash } from "./tool-policy.js"
import type { AgentsLifecycleRepository } from "./transactions/types.js"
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
    const preparedContext = snapshotAgentOrganizationContext(context)
    const preparedApprovalInput = prepareAgentApprovalRequestInput(input)

    yield* assertContextEffect(preparedContext)
    yield* assertNonEmptyStringEffect(preparedApprovalInput.reason, "reason")

    return yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, createApprovalRequestIdentity, repository }) =>
        createAgentApprovalRequestWithRepositoriesEffect({
          auditService,
          actionId: "agents.approval.request",
          context: preparedContext,
          createApprovalRequestIdentity,
          input: preparedApprovalInput,
          repository,
        })
    )
  })

  const requestAgentToolApprovalEffect = Effect.fn("agents.service.requestToolApproval")(function* (
    context: AgentOrganizationContext,
    input: RequestAgentToolApprovalInput
  ) {
    const preparedContext = snapshotAgentOrganizationContext(context)
    const hasToolInput = Object.prototype.hasOwnProperty.call(input, "input")
    const preparedInput = {
      agentRunId: input.agentRunId,
      aiGenerationId: input.aiGenerationId ?? null,
      expiresAt: snapshotOptionalDate(input.expiresAt),
      ...(hasToolInput ? { input: Reflect.get(input, "input") } : {}),
      inputHash: input.inputHash ?? null,
      metadataJson: snapshotAgentJsonObject(input.metadataJson ?? null),
      reason: input.reason,
      redactedInputJson: snapshotAgentJsonObject(input.redactedInputJson ?? null),
      toolCallId: input.toolCallId,
      toolId: input.toolId,
      toolName: input.toolName,
    } satisfies RequestAgentToolApprovalInput

    yield* assertContextEffect(preparedContext)
    yield* assertNonEmptyStringEffect(preparedInput.reason, "reason")
    yield* assertNonEmptyStringEffect(preparedInput.toolCallId, "toolCallId")

    const rootRepository = yield* dependencies.resolveRepositoryEffect()
    yield* preflightAgentToolInvocationAccessEffect(
      rootRepository,
      preparedContext,
      preparedInput.agentRunId
    )
    const descriptor = yield* getToolDescriptorEffect(
      dependencies.toolsService,
      preparedInput.toolId
    )
    const existingToolInvocation = yield* rootRepository.findAgentToolInvocationByToolCallIdEffect({
      agentRunId: preparedInput.agentRunId,
      organizationId: preparedContext.organizationId,
      toolCallId: preparedInput.toolCallId,
    })
    const preservesPreparedInputBinding = isPreparedToolInputHash(existingToolInvocation?.inputHash)
    yield* validateToolInvocationExecutionLinkEffect(dependencies, {
      context: preparedContext,
      descriptor,
      input: preparedInput,
    })
    const preparedApprovalInput = prepareAgentApprovalRequestInput({
      agentRunId: preparedInput.agentRunId,
      expiresAt: preparedInput.expiresAt,
      metadataJson: preparedInput.metadataJson,
      reason: preparedInput.reason,
    })
    const preparedToolInvocationInput = prepareAgentToolInvocationInput(dependencies, {
      agentRunId: preparedInput.agentRunId,
      aiGenerationId: preparedInput.aiGenerationId ?? null,
      approvalRequired: true,
      ...(hasToolInput && !preservesPreparedInputBinding ? { input: preparedInput.input } : {}),
      inputHash: preservesPreparedInputBinding
        ? existingToolInvocation?.inputHash
        : (preparedInput.inputHash ?? null),
      redactedInputJson: preparedInput.redactedInputJson ?? null,
      status: "waiting_for_approval",
      toolCallId: preparedInput.toolCallId,
      toolId: preparedInput.toolId,
      toolName: preparedInput.toolName,
    })

    return yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, createApprovalRequestIdentity, createToolInvocationId, repository }) =>
        Effect.gen(function* () {
          const toolInvocation = yield* recordAgentToolInvocationWithRepositoriesEffect({
            auditService,
            context: preparedContext,
            createToolInvocationId,
            descriptor,
            input: preparedToolInvocationInput,
            repository,
          })
          const existingApproval =
            yield* repository.findLatestAgentApprovalRequestByToolInvocationIdEffect({
              organizationId: preparedContext.organizationId,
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

          const approval = yield* createAgentApprovalRequestWithRepositoriesEffect({
            auditService,
            actionId: "agents.tool.approval.request",
            context: preparedContext,
            createApprovalRequestIdentity,
            input: {
              ...preparedApprovalInput,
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
    const preparedContext = snapshotAgentOrganizationContext(context)
    const preparedResolutionInput = {
      approvalRequestId: input.approvalRequestId,
      resolvedAt: new Date(dependencies.now().getTime()),
      resolvedByUserId: input.resolvedByUserId ?? null,
      status: input.status,
    } satisfies PreparedAgentApprovalResolutionInput

    yield* assertContextEffect(preparedContext)

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const approval = yield* getApprovalRecordEffect(
          repository,
          preparedContext,
          preparedResolutionInput.approvalRequestId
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
          preparedContext,
          approval.agentRunId,
          "resolve approval"
        )

        yield* requireAgentActionAccessEffect({
          actionId: "agents.approval.resolve",
          context: preparedContext,
          repository,
          resource: agentApprovalAccessResource({
            id: approval.id,
            organizationId: approval.organizationId,
            workspaceId: approval.workspaceId,
          }),
          workspaceId: approval.workspaceId,
        })

        const updated = yield* repository.updateAgentApprovalRequestStatusEffect({
          approvalRequestId: approval.id,
          organizationId: preparedContext.organizationId,
          values: {
            resolvedAt: preparedResolutionInput.resolvedAt,
            resolvedByUserId: preparedResolutionInput.resolvedByUserId,
            status: preparedResolutionInput.status,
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

        if (approval.toolInvocationId !== null && approval.toolInvocationId.length > 0) {
          const updatedToolInvocation = yield* repository.updateAgentToolInvocationStatusEffect({
            organizationId: preparedContext.organizationId,
            toolInvocationId: approval.toolInvocationId,
            values: approvalResolutionToolStatusValues(
              preparedResolutionInput.status,
              preparedResolutionInput.resolvedAt
            ),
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
          organizationId: preparedContext.organizationId,
        })

        yield* updateRunStatusOrNotFoundEffect(repository, preparedContext, {
          agentRunId: run.id,
          values: {
            startedAt: run.startedAt,
            status: hasPendingApprovals ? "waiting_for_approval" : "running",
          },
        })

        yield* recordAgentApprovalResolvedAuditEffect(auditService, {
          actor: preparedContext.actor,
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
)(function* (input: {
  readonly auditService: AuditService
  readonly actionId: AgentActionId
  readonly context: AgentOrganizationContext
  readonly createApprovalRequestIdentity: () => {
    readonly createdAt: Date
    readonly id: string
  }
  readonly input: PreparedAgentApprovalRequestInput
  readonly repository: AgentsLifecycleRepository
}) {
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

  const identity = input.createApprovalRequestIdentity()
  const approval = yield* input.repository.createAgentApprovalRequestEffect({
    agentRunId: run.id,
    createdAt: identity.createdAt,
    expiresAt: input.input.expiresAt,
    id: identity.id,
    metadataJson: input.input.metadataJson,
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

type PreparedAgentApprovalRequestInput = {
  readonly agentRunId: string
  readonly expiresAt: Date | null
  readonly metadataJson: AgentJsonObject | null
  readonly reason: string
  readonly toolInvocationId: string | null
}

type PreparedAgentApprovalResolutionInput = {
  readonly approvalRequestId: string
  readonly resolvedAt: Date
  readonly resolvedByUserId: string | null
  readonly status: ResolveAgentApprovalInput["status"]
}

function prepareAgentApprovalRequestInput(
  input: RequestAgentApprovalInput
): PreparedAgentApprovalRequestInput {
  const expiresAt = snapshotOptionalDate(input.expiresAt)
  const metadataJson = snapshotAgentJsonObject(input.metadataJson ?? null)

  return {
    agentRunId: input.agentRunId,
    expiresAt: expiresAt ?? null,
    metadataJson,
    reason: input.reason,
    toolInvocationId: input.toolInvocationId ?? null,
  }
}

function snapshotOptionalDate(value: Date | null | undefined): Date | null | undefined {
  return value instanceof Date ? new Date(value.getTime()) : value
}
