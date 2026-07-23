import { Effect } from "effect"

import type { AuditService } from "@repo/audit"
import type { ToolDescriptor } from "@repo/tools"

import { agentToolAccessResource, requireAgentActionAccessEffect } from "../access.js"
import {
  agentToolInvocationResourceType,
  type AgentJsonObject,
  type AgentJsonValue,
  type AgentOrganizationContext,
} from "../agents.js"
import { recordAgentToolInvokedAuditEffect } from "../audit/index.js"
import { AgentsInputError, AgentsNotFoundError, AgentsStateError } from "../errors.js"
import type { AgentsRepository, AgentToolInvocationRecord } from "../repository/index.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import { getNonTerminalRunRecordEffect } from "./records.js"
import { assertContextEffect, assertNonEmptyStringEffect } from "./scope.js"
import {
  isTerminalToolInvocationStatus,
  normalizeToolInvocationTimestampsEffect,
} from "./status.js"
import {
  assertToolAllowedEffect,
  assertToolNameMatchesDescriptorEffect,
  assertToolPermissionsEffect,
  createInvocationHash,
  createSanitizedToolErrorSummary,
  getRunPermissionSnapshotEffect,
  getToolDescriptorEffect,
  resolveToolApprovalRequiredEffect,
  resolveToolInvocationStatusEffect,
} from "./tool-policy.js"
import type {
  AgentsService,
  PreflightAgentToolInvocationInput,
  RecordAgentToolInvocationInput,
} from "./types.js"

export function createAgentToolInvocationOperations(
  dependencies: AgentsServiceDependencies
): Pick<AgentsService, "preflightAgentToolInvocationEffect" | "recordAgentToolInvocationEffect"> {
  const preflightAgentToolInvocationEffect = Effect.fn("agents.service.preflightToolInvocation")(
    function* (context: AgentOrganizationContext, input: PreflightAgentToolInvocationInput) {
      yield* assertContextEffect(context)
      yield* assertNonEmptyStringEffect(input.toolId, "toolId")

      const descriptor = yield* getToolDescriptorEffect(dependencies.toolsService, input.toolId)
      const repository = yield* dependencies.resolveRepositoryEffect()

      yield* resolveToolInvocationPolicyEffect({
        context,
        descriptor,
        input,
        repository,
      })
    }
  )

  const recordAgentToolInvocationEffect = Effect.fn("agents.service.recordToolInvocation")(
    function* (context: AgentOrganizationContext, input: RecordAgentToolInvocationInput) {
      yield* assertContextEffect(context)
      yield* assertNonEmptyStringEffect(input.toolId, "toolId")

      const descriptor = yield* getToolDescriptorEffect(dependencies.toolsService, input.toolId)
      yield* validateToolInvocationExecutionLinkEffect(dependencies, {
        context,
        descriptor,
        input,
      })

      return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
        recordAgentToolInvocationWithRepositoriesEffect(dependencies, {
          auditService,
          context,
          descriptor,
          input,
          repository,
        })
      )
    }
  )

  return {
    preflightAgentToolInvocationEffect,
    recordAgentToolInvocationEffect,
  }
}

export const validateToolInvocationExecutionLinkEffect = Effect.fn(
  "agents.service.validateToolInvocationExecutionLink"
)(function* (
  dependencies: AgentsServiceDependencies,
  input: {
    readonly context: AgentOrganizationContext
    readonly descriptor: ToolDescriptor
    readonly input: Pick<
      RecordAgentToolInvocationInput,
      "agentRunId" | "aiGenerationId" | "toolCallId" | "toolName"
    >
  }
) {
  if (!input.input.aiGenerationId) {
    return
  }

  const repository = yield* dependencies.resolveRepositoryEffect()
  const policy = yield* resolveToolInvocationPolicyEffect({
    context: input.context,
    descriptor: input.descriptor,
    input: input.input,
    repository,
  })
  yield* dependencies.executionLinks.validateAiGenerationEffect({
    aiGenerationId: input.input.aiGenerationId,
    organizationId: policy.run.organizationId,
    workspaceId: policy.run.workspaceId,
  })
})

export const recordAgentToolInvocationWithRepositoriesEffect = Effect.fn(
  "agents.service.recordToolInvocationWithRepositories"
)(function* (
  dependencies: AgentsServiceDependencies,
  input: {
    readonly auditService: AuditService
    readonly context: AgentOrganizationContext
    readonly descriptor: ToolDescriptor
    readonly input: RecordAgentToolInvocationInput
    readonly repository: AgentsRepository
  }
) {
  const policy = yield* resolveToolInvocationPolicyEffect({
    context: input.context,
    descriptor: input.descriptor,
    input: input.input,
    repository: input.repository,
  })

  if (policy.existing) {
    return yield* updateExistingAgentToolInvocationEffect(dependencies, {
      auditService: input.auditService,
      context: input.context,
      existing: policy.existing,
      input: input.input,
      repository: input.repository,
    })
  }

  const approvalRequired = yield* resolveToolApprovalRequiredEffect(
    input.descriptor,
    input.input.approvalRequired,
    input.input.status
  )
  const status = yield* resolveToolInvocationStatusEffect(
    input.descriptor,
    input.input.status,
    approvalRequired
  )
  const errorMessage = createSanitizedToolErrorSummary(
    input.input.errorMessage ?? null,
    input.input.error
  )
  const timestamps = yield* normalizeToolInvocationTimestampsEffect(
    {
      canceledAt: input.input.canceledAt ?? null,
      completedAt: input.input.completedAt ?? null,
      deniedAt: input.input.deniedAt ?? null,
      errorMessage,
      failedAt: input.input.failedAt ?? null,
      startedAt: input.input.startedAt ?? null,
      status,
    },
    dependencies.now
  )

  const toolInvocation = yield* input.repository.createAgentToolInvocationEffect({
    agentRunId: policy.run.id,
    aiGenerationId: input.input.aiGenerationId ?? null,
    approvalRequired,
    canceledAt: timestamps.canceledAt,
    completedAt: timestamps.completedAt,
    deniedAt: timestamps.deniedAt,
    errorCode: input.input.errorCode ?? null,
    errorMessage,
    failedAt: timestamps.failedAt,
    id: dependencies.createToolInvocationId(),
    inputHash:
      input.input.inputHash ??
      createInvocationHash(input.input, "input", input.input.redactedInputJson),
    organizationId: policy.run.organizationId,
    outputHash:
      input.input.outputHash ??
      createInvocationHash(input.input, "output", input.input.redactedOutputJson),
    redactedInputJson: input.input.redactedInputJson ?? null,
    redactedOutputJson: input.input.redactedOutputJson ?? null,
    startedAt: timestamps.startedAt,
    status,
    toolCallId: input.input.toolCallId ?? null,
    toolId: input.descriptor.id,
    toolName: input.descriptor.toolName,
    workspaceId: policy.run.workspaceId,
  })

  yield* recordAgentToolInvokedAuditEffect(input.auditService, {
    actor: input.context.actor,
    toolInvocation,
  })

  return toolInvocation
})

const resolveToolInvocationPolicyEffect = Effect.fn("agents.service.resolveToolInvocationPolicy")(
  function* (input: {
    readonly context: AgentOrganizationContext
    readonly descriptor: ToolDescriptor
    readonly input: Pick<RecordAgentToolInvocationInput, "agentRunId" | "toolCallId" | "toolName">
    readonly repository: AgentsRepository
  }) {
    const run = yield* getNonTerminalRunRecordEffect(
      input.repository,
      input.context,
      input.input.agentRunId,
      "record tool invocation"
    )
    const permissionSnapshot = yield* getRunPermissionSnapshotEffect(
      input.repository,
      input.context,
      run.id
    )

    yield* requireAgentActionAccessEffect({
      actionId: "agents.tool.invoke",
      context: input.context,
      repository: input.repository,
      resource: agentToolAccessResource({
        organizationId: run.organizationId,
        workspaceId: run.workspaceId,
      }),
      workspaceId: run.workspaceId,
    })

    yield* assertToolNameMatchesDescriptorEffect(input.descriptor, input.input.toolName ?? null)
    yield* assertToolAllowedEffect(run, input.descriptor.id)
    yield* assertToolPermissionsEffect(permissionSnapshot, input.descriptor)

    if (input.input.toolCallId === undefined || input.input.toolCallId === null) {
      return {
        existing: null,
        run,
      }
    }

    yield* assertNonEmptyStringEffect(input.input.toolCallId, "toolCallId")

    const existing = yield* input.repository.findAgentToolInvocationByToolCallIdEffect({
      agentRunId: run.id,
      organizationId: input.context.organizationId,
      toolCallId: input.input.toolCallId,
    })

    if (
      existing &&
      (existing.toolId !== input.descriptor.id || existing.toolName !== input.descriptor.toolName)
    ) {
      return yield* Effect.fail(
        new AgentsInputError({
          field: "toolCallId",
          message: "toolCallId already belongs to a different tool invocation.",
        })
      )
    }

    return {
      existing,
      run,
    }
  }
)

const updateExistingAgentToolInvocationEffect = Effect.fn(
  "agents.service.updateExistingToolInvocation"
)(function* (
  dependencies: AgentsServiceDependencies,
  input: {
    readonly context: AgentOrganizationContext
    readonly existing: AgentToolInvocationRecord
    readonly input: RecordAgentToolInvocationInput
    readonly auditService: AuditService
    readonly repository: AgentsRepository
  }
) {
  const nextStatus = input.input.status ?? input.existing.status

  if (
    isTerminalToolInvocationStatus(input.existing.status) &&
    nextStatus !== input.existing.status
  ) {
    return yield* Effect.fail(
      new AgentsStateError({
        action: "update",
        resourceId: input.existing.id,
        resourceType: agentToolInvocationResourceType,
        status: input.existing.status,
      })
    )
  }

  if (isTerminalToolInvocationStatus(input.existing.status)) {
    return input.existing
  }

  if (input.existing.status === "waiting_for_approval" && nextStatus !== "waiting_for_approval") {
    return yield* Effect.fail(
      new AgentsStateError({
        action: "execute unapproved",
        resourceId: input.existing.id,
        resourceType: agentToolInvocationResourceType,
        status: input.existing.status,
      })
    )
  }

  if (input.input.approvalRequired === false && input.existing.approvalRequired) {
    return yield* Effect.fail(
      new AgentsInputError({
        field: "approvalRequired",
        message: "Existing approval-required tool invocations cannot be downgraded.",
      })
    )
  }

  if (nextStatus === input.existing.status && !hasToolInvocationPatch(input.input)) {
    return input.existing
  }

  const errorMessage = createSanitizedToolErrorSummary(
    input.input.errorMessage ?? input.existing.errorMessage,
    input.input.error
  )
  const timestamps = yield* normalizeToolInvocationTimestampsEffect(
    {
      canceledAt: input.input.canceledAt ?? input.existing.canceledAt,
      completedAt: input.input.completedAt ?? input.existing.completedAt,
      deniedAt: input.input.deniedAt ?? input.existing.deniedAt,
      errorMessage,
      failedAt: input.input.failedAt ?? input.existing.failedAt,
      startedAt: input.input.startedAt ?? input.existing.startedAt,
      status: nextStatus,
    },
    dependencies.now
  )

  const updated = yield* input.repository.updateAgentToolInvocationStatusEffect({
    organizationId: input.context.organizationId,
    toolInvocationId: input.existing.id,
    values: {
      aiGenerationId: input.input.aiGenerationId ?? input.existing.aiGenerationId,
      approvalRequired: input.input.approvalRequired ?? input.existing.approvalRequired,
      canceledAt: timestamps.canceledAt,
      completedAt: timestamps.completedAt,
      deniedAt: timestamps.deniedAt,
      errorCode: input.input.errorCode ?? input.existing.errorCode,
      errorMessage,
      failedAt: timestamps.failedAt,
      inputHash:
        input.input.inputHash ??
        createInvocationHash(input.input, "input", input.input.redactedInputJson) ??
        input.existing.inputHash,
      outputHash:
        input.input.outputHash ??
        createInvocationHash(input.input, "output", input.input.redactedOutputJson) ??
        input.existing.outputHash,
      redactedInputJson:
        input.input.redactedInputJson ?? normalizeAgentJsonObject(input.existing.redactedInputJson),
      redactedOutputJson:
        input.input.redactedOutputJson ??
        normalizeAgentJsonObject(input.existing.redactedOutputJson),
      startedAt: timestamps.startedAt,
      status: nextStatus,
    },
  })

  if (!updated) {
    return yield* Effect.fail(
      new AgentsNotFoundError({
        resourceId: input.existing.id,
        resourceType: agentToolInvocationResourceType,
      })
    )
  }

  yield* recordAgentToolInvokedAuditEffect(input.auditService, {
    actor: input.context.actor,
    toolInvocation: updated,
  })

  return updated
})

function hasToolInvocationPatch(input: RecordAgentToolInvocationInput): boolean {
  return (
    input.aiGenerationId !== undefined ||
    input.approvalRequired !== undefined ||
    input.canceledAt !== undefined ||
    input.completedAt !== undefined ||
    input.deniedAt !== undefined ||
    input.error !== undefined ||
    input.errorCode !== undefined ||
    input.errorMessage !== undefined ||
    input.failedAt !== undefined ||
    input.input !== undefined ||
    input.inputHash !== undefined ||
    input.output !== undefined ||
    input.outputHash !== undefined ||
    input.redactedInputJson !== undefined ||
    input.redactedOutputJson !== undefined ||
    input.startedAt !== undefined ||
    input.status !== undefined
  )
}

function normalizeAgentJsonObject(
  value: Readonly<Record<string, unknown>> | null
): AgentJsonObject | null {
  if (!value) {
    return null
  }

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
    return normalizeAgentJsonObject(value) ?? {}
  }

  return undefined
}

function isReadonlyRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
