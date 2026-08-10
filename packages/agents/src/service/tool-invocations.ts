import { Effect } from "effect"

import type { AuditService } from "@repo/audit"
import type { RegisteredTool, ToolDescriptor } from "@repo/tools"

import { agentToolAccessResource, requireAgentActionAccessEffect } from "../access.js"
import {
  agentToolInvocationResourceType,
  type AgentJsonObject,
  type AgentOrganizationContext,
  type AgentToolInvocationStatus,
} from "../agents.js"
import { recordAgentToolInvokedAuditEffect } from "../audit/index.js"
import { AgentsInputError, AgentsNotFoundError, AgentsStateError } from "../errors.js"
import type { AgentRunRecord, AgentToolInvocationRecord } from "../repository/index.js"
import type { AgentsServiceDependencies } from "./dependencies.js"
import { snapshotAgentJsonObject } from "./json.js"
import { getNonTerminalRunRecordEffect, getRunRecordEffect } from "./records.js"
import {
  assertContextEffect,
  assertNonEmptyStringEffect,
  snapshotAgentOrganizationContext,
} from "./scope.js"
import type { AgentsLifecycleRepository } from "./transactions/types.js"
import {
  isTerminalRunStatus,
  isTerminalToolInvocationStatus,
  normalizeToolInvocationTimestampsEffect,
} from "./status.js"
import {
  assertToolAllowedEffect,
  assertToolNameMatchesDescriptorEffect,
  assertToolPermissionsEffect,
  createInvocationHash,
  createSanitizedToolErrorSummary,
  getRegisteredToolEffect,
  getRunPermissionSnapshotEffect,
  getToolDescriptorEffect,
  isPreparedToolInputHash,
  registeredToolApprovalPolicyDecision,
  resolveToolApprovalRequiredEffect,
  resolveToolInvocationStatusEffect,
} from "./tool-policy.js"
import type {
  AgentsService,
  ClaimAgentToolInvocationInput,
  PreflightAgentToolInvocationInput,
  RecordAgentToolInvocationInput,
} from "./types.js"

export type PreparedAgentToolInvocationInput = {
  readonly agentRunId: string
  readonly aiGenerationId: string | null | undefined
  readonly approvalRequired: boolean | undefined
  readonly canceledAt: Date | null | undefined
  readonly completedAt: Date | null | undefined
  readonly deniedAt: Date | null | undefined
  readonly errorCode: string | null | undefined
  readonly errorFallback: string | null
  readonly errorMessage: string | null
  readonly failedAt: Date | null | undefined
  readonly hasInput: boolean
  readonly hasPatch: boolean
  readonly inputHash: string | null
  readonly outputHash: string | null
  readonly redactedInputJson: AgentJsonObject | null | undefined
  readonly redactedOutputJson: AgentJsonObject | null | undefined
  readonly startedAt: Date | null | undefined
  readonly status: AgentToolInvocationStatus | undefined
  readonly timestamp: Date
  readonly toolCallId: string | null | undefined
  readonly toolId: string
  readonly toolName: string | null | undefined
}

type AgentToolInvocationPolicyInput = {
  readonly agentRunId: string
  readonly aiGenerationId?: string | null
  readonly status?: AgentToolInvocationStatus
  readonly toolCallId?: string | null
  readonly toolName?: string | null
}

export function createAgentToolInvocationOperations(
  dependencies: AgentsServiceDependencies
): Pick<
  AgentsService,
  | "claimAgentToolInvocationEffect"
  | "preflightAgentToolInvocationEffect"
  | "recordAgentToolInvocationEffect"
> {
  const preflightAgentToolInvocationEffect = Effect.fn("agents.service.preflightToolInvocation")(
    function* <TOutput>(
      context: AgentOrganizationContext,
      input: PreflightAgentToolInvocationInput<TOutput>
    ) {
      const preparedContext = snapshotAgentOrganizationContext(context)
      const preparedInput: AgentToolInvocationPolicyInput & { readonly toolId: string } = {
        agentRunId: input.agentRunId,
        toolCallId: input.toolCallId,
        toolId: input.toolId,
        toolName: input.toolName,
      }

      yield* assertContextEffect(preparedContext)
      yield* assertNonEmptyStringEffect(preparedInput.toolId, "toolId")

      const repository = yield* dependencies.resolveRepositoryEffect()
      const registeredTool = yield* getRegisteredToolEffect(
        dependencies.toolsService,
        preparedInput.toolId
      )

      if (!registeredToolMatchesSchemas(registeredTool, input)) {
        return yield* Effect.fail(
          new AgentsInputError({
            field: "definition",
            message: "Tool definition schemas do not match the registered tool contract.",
          })
        )
      }

      const policy = yield* resolveToolInvocationPolicyEffect({
        context: preparedContext,
        descriptor: registeredTool.descriptor,
        input: preparedInput,
        repository,
      })

      if (
        policy.existing &&
        (policy.existing.status === "running" ||
          isTerminalToolInvocationStatus(policy.existing.status))
      ) {
        return yield* Effect.fail(
          new AgentsStateError({
            action: "execute again",
            resourceId: policy.existing.id,
            resourceType: agentToolInvocationResourceType,
            status: policy.existing.status,
          })
        )
      }

      if (
        policy.existing &&
        !isPreparedToolInputHash(policy.existing.inputHash) &&
        Object.prototype.hasOwnProperty.call(input, "input")
      ) {
        const requestedInputHash = createInvocationHash(
          {
            agentRunId: preparedInput.agentRunId,
            input: Reflect.get(input, "input"),
            toolId: preparedInput.toolId,
          },
          "input",
          undefined
        )

        if (policy.existing.inputHash !== requestedInputHash) {
          return yield* Effect.fail(
            new AgentsInputError({
              field: "input",
              message: "Tool invocation input does not match the input authorized for toolCallId.",
            })
          )
        }
      }

      return {
        permissionSnapshot: policy.permissionSnapshot,
        registeredTool,
        run: policy.run,
        toolInvocation: policy.existing,
      }
    }
  )

  const claimAgentToolInvocationEffect = Effect.fn("agents.service.claimToolInvocation")(function* (
    context: AgentOrganizationContext,
    input: ClaimAgentToolInvocationInput
  ) {
    const preparedContext = snapshotAgentOrganizationContext(context)
    const preparedInput = {
      agentRunId: input.agentRunId,
      toolCallId: input.toolCallId,
      toolId: input.toolId,
      toolName: input.toolName,
    }

    yield* assertContextEffect(preparedContext)
    yield* assertNonEmptyStringEffect(preparedInput.toolId, "toolId")
    yield* assertNonEmptyStringEffect(preparedInput.toolCallId, "toolCallId")

    const rootRepository = yield* dependencies.resolveRepositoryEffect()
    const descriptor = yield* getToolDescriptorEffect(
      dependencies.toolsService,
      preparedInput.toolId
    )
    const rootPolicy = yield* resolveToolInvocationPolicyEffect({
      context: preparedContext,
      descriptor,
      input: preparedInput,
      repository: rootRepository,
    })
    const rootInvocation = yield* getToolInvocationForClaimEffect(
      rootPolicy.existing,
      preparedInput.toolCallId
    )

    yield* assertToolInvocationClaimableEffect(rootInvocation)
    const claimedAt = new Date(dependencies.now().getTime())

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const policy = yield* resolveToolInvocationPolicyEffect({
          context: preparedContext,
          descriptor,
          input: preparedInput,
          repository,
        })
        const existing = yield* getToolInvocationForClaimEffect(
          policy.existing,
          preparedInput.toolCallId
        )

        yield* assertToolInvocationClaimableEffect(existing)

        const updated = yield* repository.updateAgentToolInvocationStatusEffect({
          expectedStatus: "pending",
          organizationId: preparedContext.organizationId,
          toolInvocationId: existing.id,
          values: {
            startedAt: claimedAt,
            status: "running",
          },
        })

        if (!updated) {
          const latest = yield* repository.findAgentToolInvocationByToolCallIdEffect({
            agentRunId: preparedInput.agentRunId,
            organizationId: preparedContext.organizationId,
            toolCallId: preparedInput.toolCallId,
          })

          return yield* Effect.fail(
            new AgentsStateError({
              action: "claim for execution",
              resourceId: latest?.id ?? existing.id,
              resourceType: agentToolInvocationResourceType,
              status: latest?.status ?? "changed concurrently",
            })
          )
        }

        yield* recordAgentToolInvokedAuditEffect(auditService, {
          actor: preparedContext.actor,
          toolInvocation: updated,
        })

        return updated
      })
    )
  })

  const recordAgentToolInvocationEffect = Effect.fn("agents.service.recordToolInvocation")(
    function* (context: AgentOrganizationContext, input: RecordAgentToolInvocationInput) {
      const preparedContext = snapshotAgentOrganizationContext(context)
      const preparedIdentity = snapshotAgentToolInvocationIdentity(input)
      const registeredPolicyDecision =
        Reflect.get(input, registeredToolApprovalPolicyDecision) === true
      const allowTerminalRun = isToolInvocationClosure(preparedIdentity)

      yield* assertContextEffect(preparedContext)
      yield* assertNonEmptyStringEffect(preparedIdentity.toolId, "toolId")

      const rootRepository = yield* dependencies.resolveRepositoryEffect()
      yield* preflightAgentToolInvocationAccessEffect(
        rootRepository,
        preparedContext,
        preparedIdentity.agentRunId,
        { allowTerminalRun }
      )
      const descriptor = yield* getToolDescriptorEffect(
        dependencies.toolsService,
        preparedIdentity.toolId
      )
      const rootPolicy = yield* resolveToolInvocationPolicyEffect({
        context: preparedContext,
        descriptor,
        input: preparedIdentity,
        repository: rootRepository,
        allowTerminalRun,
      })
      yield* assertTerminalRunToolInvocationClosureEffect({
        existing: rootPolicy.existing,
        input: preparedIdentity,
        run: rootPolicy.run,
      })
      if (
        preparedIdentity.aiGenerationId !== null &&
        preparedIdentity.aiGenerationId !== undefined &&
        preparedIdentity.aiGenerationId.length > 0
      ) {
        yield* dependencies.executionLinks.validateAiGenerationEffect({
          aiGenerationId: preparedIdentity.aiGenerationId,
          organizationId: rootPolicy.run.organizationId,
          workspaceId: rootPolicy.run.workspaceId,
        })
      }
      if (rootPolicy.existing && isTerminalToolInvocationStatus(rootPolicy.existing.status)) {
        const requestedStatus = preparedIdentity.status ?? rootPolicy.existing.status

        if (requestedStatus !== rootPolicy.existing.status) {
          return yield* Effect.fail(
            new AgentsStateError({
              action: "update",
              resourceId: rootPolicy.existing.id,
              resourceType: agentToolInvocationResourceType,
              status: rootPolicy.existing.status,
            })
          )
        }

        return rootPolicy.existing
      }

      const preparedInput = prepareAgentToolInvocationInput(dependencies, input, preparedIdentity)

      if (rootPolicy.existing) {
        yield* assertToolInvocationInputHashMatchesEffect(rootPolicy.existing, preparedInput)
      }

      return yield* dependencies.runLifecycleTransactionEffect(
        ({ auditService, createToolInvocationId, repository }) =>
          recordAgentToolInvocationWithRepositoriesEffect({
            auditService,
            context: preparedContext,
            createToolInvocationId,
            descriptor,
            input: preparedInput,
            repository,
            allowTerminalRun,
            registeredPolicyDecision,
          })
      )
    }
  )

  return {
    claimAgentToolInvocationEffect,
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
    readonly input: AgentToolInvocationPolicyInput
  }
) {
  if (
    input.input.aiGenerationId === null ||
    input.input.aiGenerationId === undefined ||
    input.input.aiGenerationId.length === 0
  ) {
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
)(function* (input: {
  readonly auditService: AuditService
  readonly context: AgentOrganizationContext
  readonly createToolInvocationId: () => string
  readonly descriptor: ToolDescriptor
  readonly input: PreparedAgentToolInvocationInput
  readonly repository: AgentsLifecycleRepository
  readonly allowTerminalRun?: boolean
  readonly registeredPolicyDecision?: boolean
}) {
  const policy = yield* resolveToolInvocationPolicyEffect({
    allowTerminalRun: input.allowTerminalRun,
    context: input.context,
    descriptor: input.descriptor,
    input: input.input,
    repository: input.repository,
  })
  yield* assertTerminalRunToolInvocationClosureEffect({
    existing: policy.existing,
    input: input.input,
    run: policy.run,
  })

  if (policy.existing) {
    return yield* updateExistingAgentToolInvocationEffect({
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
    input.input.status,
    input.registeredPolicyDecision
  )
  const status = yield* resolveToolInvocationStatusEffect(
    input.descriptor,
    input.input.status,
    approvalRequired
  )
  const errorMessage = input.input.errorMessage ?? input.input.errorFallback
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
    () => input.input.timestamp
  )

  const toolInvocationId = input.createToolInvocationId()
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
    id: toolInvocationId,
    inputHash: input.input.inputHash,
    organizationId: policy.run.organizationId,
    outputHash: input.input.outputHash,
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

export function prepareAgentToolInvocationInput(
  dependencies: Pick<AgentsServiceDependencies, "now">,
  input: RecordAgentToolInvocationInput,
  identity: AgentToolInvocationPolicyInput & {
    readonly toolId: string
  } = snapshotAgentToolInvocationIdentity(input)
): PreparedAgentToolInvocationInput {
  const agentRunId = identity.agentRunId
  const aiGenerationId = identity.aiGenerationId
  const approvalRequired = input.approvalRequired
  const canceledAt = snapshotOptionalDate(input.canceledAt)
  const completedAt = snapshotOptionalDate(input.completedAt)
  const deniedAt = snapshotOptionalDate(input.deniedAt)
  const error = input.error
  const errorCode = input.errorCode
  const errorMessage = input.errorMessage
  const failedAt = snapshotOptionalDate(input.failedAt)
  const hasInput = Object.prototype.hasOwnProperty.call(input, "input")
  const inputValue = hasInput ? Reflect.get(input, "input") : undefined
  const inputHash = input.inputHash
  const hasOutput = Object.prototype.hasOwnProperty.call(input, "output")
  const outputValue = hasOutput ? Reflect.get(input, "output") : undefined
  const outputHash = input.outputHash
  const rawRedactedInputJson = input.redactedInputJson
  const rawRedactedOutputJson = input.redactedOutputJson
  const startedAt = snapshotOptionalDate(input.startedAt)
  const status = input.status
  const toolCallId = identity.toolCallId
  const toolId = identity.toolId
  const toolName = identity.toolName
  const redactedInputJson =
    rawRedactedInputJson === undefined ? undefined : snapshotAgentJsonObject(rawRedactedInputJson)
  const redactedOutputJson =
    rawRedactedOutputJson === undefined ? undefined : snapshotAgentJsonObject(rawRedactedOutputJson)
  const hashInput: RecordAgentToolInvocationInput = {
    agentRunId,
    ...(hasInput ? { input: inputValue } : {}),
    ...(hasOutput ? { output: outputValue } : {}),
    toolId,
  }
  const derivedInputHash = createInvocationHash(hashInput, "input", redactedInputJson)
  const derivedOutputHash = createInvocationHash(hashInput, "output", redactedOutputJson)

  return {
    agentRunId,
    aiGenerationId,
    approvalRequired,
    canceledAt,
    completedAt,
    deniedAt,
    errorCode,
    errorFallback:
      errorMessage === undefined || errorMessage === null
        ? createSanitizedToolErrorSummary(null, error)
        : null,
    errorMessage: createSanitizedToolErrorSummary(errorMessage ?? null, undefined),
    failedAt,
    hasInput,
    hasPatch:
      aiGenerationId !== undefined ||
      approvalRequired !== undefined ||
      canceledAt !== undefined ||
      completedAt !== undefined ||
      deniedAt !== undefined ||
      error !== undefined ||
      errorCode !== undefined ||
      errorMessage !== undefined ||
      failedAt !== undefined ||
      hasInput ||
      inputHash !== undefined ||
      hasOutput ||
      outputHash !== undefined ||
      redactedInputJson !== undefined ||
      redactedOutputJson !== undefined ||
      startedAt !== undefined ||
      status !== undefined,
    inputHash: hasInput ? derivedInputHash : (inputHash ?? derivedInputHash),
    outputHash: hasOutput ? derivedOutputHash : (outputHash ?? derivedOutputHash),
    redactedInputJson,
    redactedOutputJson,
    startedAt,
    status,
    timestamp: new Date(dependencies.now().getTime()),
    toolCallId,
    toolId,
    toolName: toolName ?? null,
  }
}

const resolveToolInvocationPolicyEffect = Effect.fn("agents.service.resolveToolInvocationPolicy")(
  function* (input: {
    readonly allowTerminalRun?: boolean
    readonly context: AgentOrganizationContext
    readonly descriptor: ToolDescriptor
    readonly input: AgentToolInvocationPolicyInput
    readonly repository: AgentsLifecycleRepository
  }) {
    const run = yield* preflightAgentToolInvocationAccessEffect(
      input.repository,
      input.context,
      input.input.agentRunId,
      { allowTerminalRun: input.allowTerminalRun }
    )
    const permissionSnapshot = yield* getRunPermissionSnapshotEffect(
      input.repository,
      input.context,
      run.id
    )

    yield* assertToolNameMatchesDescriptorEffect(input.descriptor, input.input.toolName ?? null)
    yield* assertToolAllowedEffect(run, input.descriptor.id)
    yield* assertToolPermissionsEffect(permissionSnapshot, input.descriptor)

    if (input.input.toolCallId === undefined || input.input.toolCallId === null) {
      return {
        existing: null,
        permissionSnapshot,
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
      permissionSnapshot,
      run,
    }
  }
)

export const preflightAgentToolInvocationAccessEffect = Effect.fn(
  "agents.service.preflightToolInvocationAccess"
)(function* (
  repository: AgentsLifecycleRepository,
  context: AgentOrganizationContext,
  agentRunId: string,
  options?: { readonly allowTerminalRun?: boolean }
) {
  const run =
    options?.allowTerminalRun === true
      ? yield* getRunRecordEffect(repository, context, agentRunId)
      : yield* getNonTerminalRunRecordEffect(
          repository,
          context,
          agentRunId,
          "record tool invocation"
        )

  yield* requireAgentActionAccessEffect({
    actionId: "agents.tool.invoke",
    context,
    repository,
    resource: agentToolAccessResource({
      organizationId: run.organizationId,
      workspaceId: run.workspaceId,
    }),
    workspaceId: run.workspaceId,
  })

  return run
})

const assertTerminalRunToolInvocationClosureEffect = Effect.fn(
  "agents.service.assertTerminalRunToolInvocationClosure"
)(function* (input: {
  readonly existing: AgentToolInvocationRecord | null
  readonly input: AgentToolInvocationPolicyInput
  readonly run: AgentRunRecord
}) {
  if (!isTerminalRunStatus(input.run.status)) {
    return
  }

  const requestedStatus = input.input.status
  const closesRunningInvocation =
    input.existing?.status === "running" &&
    (requestedStatus === "completed" || requestedStatus === "failed")
  const repeatsTerminalClosure =
    input.existing !== null &&
    requestedStatus === input.existing.status &&
    (requestedStatus === "completed" || requestedStatus === "failed")

  if (!closesRunningInvocation && !repeatsTerminalClosure) {
    return yield* Effect.fail(
      new AgentsStateError({
        action: "record tool invocation",
        resourceId: input.run.id,
        resourceType: "agent run",
        status: input.run.status,
      })
    )
  }
})

function isToolInvocationClosure(input: AgentToolInvocationPolicyInput): boolean {
  return (
    input.toolCallId !== undefined &&
    input.toolCallId !== null &&
    (input.status === "completed" || input.status === "failed")
  )
}

function registeredToolMatchesSchemas<TOutput>(
  tool: RegisteredTool,
  schemas: PreflightAgentToolInvocationInput<TOutput>
): tool is RegisteredTool<TOutput> {
  return tool.inputSchema === schemas.inputSchema && tool.outputSchema === schemas.outputSchema
}

const getToolInvocationForClaimEffect = Effect.fn("agents.service.getToolInvocationForClaim")(
  function* (existing: AgentToolInvocationRecord | null, toolCallId: string) {
    if (!existing) {
      return yield* Effect.fail(
        new AgentsNotFoundError({
          resourceId: toolCallId,
          resourceType: agentToolInvocationResourceType,
        })
      )
    }

    return existing
  }
)

const assertToolInvocationClaimableEffect = Effect.fn(
  "agents.service.assertToolInvocationClaimable"
)(function* (toolInvocation: AgentToolInvocationRecord) {
  if (toolInvocation.status !== "pending") {
    return yield* Effect.fail(
      new AgentsStateError({
        action: "claim for execution",
        resourceId: toolInvocation.id,
        resourceType: agentToolInvocationResourceType,
        status: toolInvocation.status,
      })
    )
  }
})

const assertToolInvocationInputHashMatchesEffect = Effect.fn(
  "agents.service.assertToolInvocationInputHashMatches"
)(function* (existing: AgentToolInvocationRecord, input: PreparedAgentToolInvocationInput) {
  if (
    (input.hasInput || input.inputHash !== null) &&
    input.inputHash !== undefined &&
    existing.inputHash !== input.inputHash
  ) {
    return yield* Effect.fail(
      new AgentsInputError({
        field: "input",
        message: "Tool invocation input does not match the input bound to toolCallId.",
      })
    )
  }
})

const updateExistingAgentToolInvocationEffect = Effect.fn(
  "agents.service.updateExistingToolInvocation"
)(function* (input: {
  readonly context: AgentOrganizationContext
  readonly existing: AgentToolInvocationRecord
  readonly input: PreparedAgentToolInvocationInput
  readonly auditService: AuditService
  readonly repository: AgentsLifecycleRepository
}) {
  const nextStatus = input.input.status ?? input.existing.status

  yield* assertToolInvocationInputHashMatchesEffect(input.existing, input.input)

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

  if (
    input.existing.status === "running" &&
    (nextStatus === "pending" || nextStatus === "waiting_for_approval")
  ) {
    return yield* Effect.fail(
      new AgentsStateError({
        action: "move backward",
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

  if (nextStatus === input.existing.status && !input.input.hasPatch) {
    return input.existing
  }

  const errorMessage =
    input.input.errorMessage ?? input.existing.errorMessage ?? input.input.errorFallback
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
    () => input.input.timestamp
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
      inputHash: input.input.inputHash ?? input.existing.inputHash,
      outputHash: input.input.outputHash ?? input.existing.outputHash,
      redactedInputJson:
        input.input.redactedInputJson ?? snapshotAgentJsonObject(input.existing.redactedInputJson),
      redactedOutputJson:
        input.input.redactedOutputJson ??
        snapshotAgentJsonObject(input.existing.redactedOutputJson),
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

function snapshotOptionalDate(value: Date | null | undefined): Date | null | undefined {
  return value instanceof Date ? new Date(value.getTime()) : value
}

function snapshotAgentToolInvocationIdentity(
  input: Pick<
    RecordAgentToolInvocationInput,
    "agentRunId" | "aiGenerationId" | "status" | "toolCallId" | "toolId" | "toolName"
  >
): AgentToolInvocationPolicyInput & { readonly toolId: string } {
  return {
    agentRunId: input.agentRunId,
    aiGenerationId: input.aiGenerationId,
    status: input.status,
    toolCallId: input.toolCallId ?? null,
    toolId: input.toolId,
    toolName: input.toolName ?? null,
  }
}
