import { Effect } from "effect"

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
import type { AgentsService, RecordAgentToolInvocationInput } from "./types.js"

export function createAgentToolInvocationOperations(
  dependencies: AgentsServiceDependencies
): Pick<AgentsService, "recordAgentToolInvocationEffect"> {
  const recordAgentToolInvocationEffect = Effect.fn("agents.service.recordToolInvocation")(
    function* (context: AgentOrganizationContext, input: RecordAgentToolInvocationInput) {
      yield* assertContextEffect(context)
      yield* assertNonEmptyStringEffect(input.toolId, "toolId")

      const repository = yield* dependencies.resolveRepositoryEffect()
      const run = yield* getNonTerminalRunRecordEffect(
        repository,
        context,
        input.agentRunId,
        "record tool invocation"
      )
      const permissionSnapshot = yield* getRunPermissionSnapshotEffect(repository, context, run.id)
      const descriptor = yield* getToolDescriptorEffect(dependencies.toolsService, input.toolId)

      yield* assertToolNameMatchesDescriptorEffect(descriptor, input.toolName ?? null)
      yield* assertToolAllowedEffect(run, descriptor.id)
      yield* assertToolPermissionsEffect(permissionSnapshot, descriptor)

      if (input.toolCallId !== undefined && input.toolCallId !== null) {
        yield* assertNonEmptyStringEffect(input.toolCallId, "toolCallId")
        const existing = yield* repository.findAgentToolInvocationByToolCallIdEffect({
          agentRunId: run.id,
          organizationId: context.organizationId,
          toolCallId: input.toolCallId,
        })

        if (existing) {
          if (existing.toolId !== descriptor.id || existing.toolName !== descriptor.toolName) {
            return yield* Effect.fail(
              new AgentsInputError({
                field: "toolCallId",
                message: "toolCallId already belongs to a different tool invocation.",
              })
            )
          }

          return yield* updateExistingAgentToolInvocationEffect(dependencies, {
            context,
            existing,
            input,
            repository,
          })
        }
      }

      const approvalRequired = yield* resolveToolApprovalRequiredEffect(
        descriptor,
        input.approvalRequired,
        input.status
      )
      const status = yield* resolveToolInvocationStatusEffect(
        descriptor,
        input.status,
        approvalRequired
      )
      const errorMessage = createSanitizedToolErrorSummary(input.errorMessage ?? null, input.error)
      const timestamps = yield* normalizeToolInvocationTimestampsEffect(
        {
          canceledAt: input.canceledAt ?? null,
          completedAt: input.completedAt ?? null,
          deniedAt: input.deniedAt ?? null,
          errorMessage,
          failedAt: input.failedAt ?? null,
          startedAt: input.startedAt ?? null,
          status,
        },
        dependencies.now
      )

      const toolInvocation = yield* repository.createAgentToolInvocationEffect({
        agentRunId: run.id,
        aiGenerationId: input.aiGenerationId ?? null,
        approvalRequired,
        canceledAt: timestamps.canceledAt,
        completedAt: timestamps.completedAt,
        deniedAt: timestamps.deniedAt,
        errorCode: input.errorCode ?? null,
        errorMessage,
        failedAt: timestamps.failedAt,
        id: dependencies.createToolInvocationId(),
        inputHash: input.inputHash ?? createInvocationHash(input, "input", input.redactedInputJson),
        organizationId: run.organizationId,
        outputHash:
          input.outputHash ?? createInvocationHash(input, "output", input.redactedOutputJson),
        redactedInputJson: input.redactedInputJson ?? null,
        redactedOutputJson: input.redactedOutputJson ?? null,
        startedAt: timestamps.startedAt,
        status,
        toolCallId: input.toolCallId ?? null,
        toolId: descriptor.id,
        toolName: descriptor.toolName,
        workspaceId: run.workspaceId,
      })

      yield* recordAgentToolInvokedAuditEffect(dependencies.auditService, {
        actor: context.actor,
        toolInvocation,
      })

      return toolInvocation
    }
  )

  return {
    recordAgentToolInvocationEffect,
  }
}

const updateExistingAgentToolInvocationEffect = Effect.fn(
  "agents.service.updateExistingToolInvocation"
)(function* (
  dependencies: AgentsServiceDependencies,
  input: {
    readonly context: AgentOrganizationContext
    readonly existing: AgentToolInvocationRecord
    readonly input: RecordAgentToolInvocationInput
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

  yield* recordAgentToolInvokedAuditEffect(dependencies.auditService, {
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
