import { Effect } from "effect"

import {
  ToolExecutionError,
  type ToolApprovalOptions,
  type ToolDefinition,
  type ToolExecutionContext,
} from "@repo/tools"

import type { AgentJsonObject, AgentOrganizationContext } from "./agents.js"
import {
  AgentsLinkMismatchError,
  AgentsScopeMismatchError,
  AgentsToolApprovalRequiredError,
  AgentsToolExecutionError,
  AgentsToolExecutionLedgerError,
  AgentsToolRegistryError,
  type AgentsToolExecutionKernelError,
} from "./errors.js"
import type { AgentToolInvocationRecord } from "./repository.js"
import type {
  AgentsService,
  PreflightAgentToolInvocationResult,
  RecordAgentToolInvocationInput,
} from "./service.js"
import { createAgentRunActor, createAgentRunAuthorization } from "./service/tool-authorization.js"
import {
  createPreparedToolInputHash,
  registeredToolApprovalPolicyDecision,
} from "./service/tool-policy.js"

export type ExecuteAgentToolInput<TInput, TOutput, TError> = {
  readonly agentRunId: string
  readonly agents: AgentsService
  readonly aiGenerationId?: string | null
  readonly approvalMessages?: ToolApprovalOptions["messages"]
  readonly approvalRequired?: boolean
  readonly context: AgentOrganizationContext
  readonly definition: ToolDefinition<TInput, TOutput, TError>
  readonly executionContext: ToolExecutionContext
  readonly input: TInput
  readonly now?: () => Date
  readonly redactedInputJson?: AgentJsonObject | null
  readonly redactedOutputJson?: AgentJsonObject | null
  readonly toolCallId: string
}

export type ExecuteAgentToolResult<TOutput> = {
  readonly output: TOutput
  readonly toolInvocation: AgentToolInvocationRecord
}

export type PrepareAgentToolApprovalResult = {
  readonly approvalRequired: boolean
  readonly inputHash: string | null
}

type RegisteredPolicyToolInvocationInput = RecordAgentToolInvocationInput & {
  readonly [registeredToolApprovalPolicyDecision]: true
}

type EvaluateAgentToolApprovalInput<TInput, TOutput, TError> = Pick<
  ExecuteAgentToolInput<TInput, TOutput, TError>,
  | "agentRunId"
  | "agents"
  | "approvalMessages"
  | "context"
  | "definition"
  | "executionContext"
  | "toolCallId"
> & {
  readonly input: unknown
}

type PrepareAgentToolApprovalInput<TInput, TOutput, TError> = EvaluateAgentToolApprovalInput<
  TInput,
  TOutput,
  TError
> &
  Pick<ExecuteAgentToolInput<TInput, TOutput, TError>, "redactedInputJson">

export function prepareAgentToolApprovalEffect<TInput, TOutput, TError>(
  input: PrepareAgentToolApprovalInput<TInput, TOutput, TError>
): Effect.Effect<PrepareAgentToolApprovalResult, AgentsToolExecutionKernelError> {
  return Effect.gen(function* () {
    const { preflight, preparedExecution } = yield* prepareAgentToolExecutionEffect(input)
    const preparedInputHash = resolvePreparedInputHash(input, preflight, preparedExecution)

    if (preparedExecution.approvalRequired && preparedInputHash === null) {
      return { approvalRequired: true, inputHash: null }
    }

    const pendingInput = {
      [registeredToolApprovalPolicyDecision]: true,
      agentRunId: input.agentRunId,
      approvalRequired: preparedExecution.approvalRequired,
      ...(preparedInputHash === null ? { input: input.input } : { inputHash: preparedInputHash }),
      redactedInputJson: resolveRedactedInputJson(input, preflight),
      status: preparedExecution.approvalRequired ? "waiting_for_approval" : "pending",
      toolCallId: input.toolCallId,
      toolId: input.definition.id,
      toolName: input.definition.toolName,
    } satisfies RegisteredPolicyToolInvocationInput

    yield* input.agents.recordAgentToolInvocationEffect(input.context, pendingInput)

    return {
      approvalRequired: preparedExecution.approvalRequired,
      inputHash: preparedInputHash,
    }
  })
}

export function executeAgentToolEffect<TInput, TOutput, TError>(
  input: ExecuteAgentToolInput<TInput, TOutput, TError>
): Effect.Effect<ExecuteAgentToolResult<TOutput>, AgentsToolExecutionKernelError> {
  const now = input.now ?? (() => new Date())

  return Effect.gen(function* () {
    const { preflight, preparedExecution } = yield* prepareAgentToolExecutionEffect(input)
    const approvalRequired = preparedExecution.approvalRequired || input.approvalRequired === true
    const preparedInputHash = resolvePreparedInputHash(input, preflight, preparedExecution)

    const pendingInput = {
      [registeredToolApprovalPolicyDecision]: true,
      agentRunId: input.agentRunId,
      aiGenerationId: input.aiGenerationId,
      approvalRequired,
      ...(preparedInputHash === null ? { input: input.input } : { inputHash: preparedInputHash }),
      redactedInputJson: resolveRedactedInputJson(input, preflight),
      status: resolveExecutionPendingStatus(preflight.toolInvocation, approvalRequired),
      toolCallId: input.toolCallId,
      toolId: input.definition.id,
      toolName: input.definition.toolName,
    } satisfies RegisteredPolicyToolInvocationInput
    const pendingInvocation = yield* input.agents
      .recordAgentToolInvocationEffect(input.context, pendingInput)
      .pipe(
        Effect.mapError(
          (cause) =>
            new AgentsToolExecutionLedgerError({
              cause,
              stage: "pending",
              toolCallId: input.toolCallId,
              toolId: input.definition.id,
            })
        )
      )

    if (pendingInvocation.status === "waiting_for_approval") {
      return yield* Effect.fail(
        new AgentsToolApprovalRequiredError({
          status: "execute",
          toolId: input.definition.id,
        })
      )
    }

    yield* input.agents
      .claimAgentToolInvocationEffect(input.context, {
        agentRunId: input.agentRunId,
        toolCallId: input.toolCallId,
        toolId: input.definition.id,
        toolName: input.definition.toolName,
      })
      .pipe(
        Effect.mapError(
          (cause) =>
            new AgentsToolExecutionLedgerError({
              cause,
              stage: "running",
              toolCallId: input.toolCallId,
              toolId: input.definition.id,
            })
        )
      )

    return yield* preparedExecution.executeEffect.pipe(
      Effect.matchEffect({
        onFailure: (registeredExecutionCause) => {
          const executionCause = unwrapRegisteredToolExecutionCause(registeredExecutionCause)

          return input.agents
            .recordAgentToolInvocationEffect(input.context, {
              agentRunId: input.agentRunId,
              error: executionCause,
              failedAt: now(),
              status: "failed",
              toolCallId: input.toolCallId,
              toolId: input.definition.id,
              toolName: input.definition.toolName,
            })
            .pipe(
              Effect.matchEffect({
                onFailure: (cause) =>
                  Effect.fail(
                    new AgentsToolExecutionLedgerError({
                      cause,
                      executionCause,
                      stage: "failed",
                      toolCallId: input.toolCallId,
                      toolId: input.definition.id,
                    })
                  ),
                onSuccess: (toolInvocation) =>
                  Effect.fail(
                    new AgentsToolExecutionError({
                      cause: executionCause,
                      toolCallId: input.toolCallId,
                      toolId: input.definition.id,
                      toolInvocationId: toolInvocation.id,
                    })
                  ),
              })
            )
        },
        onSuccess: (output) => {
          return input.agents
            .recordAgentToolInvocationEffect(input.context, {
              agentRunId: input.agentRunId,
              completedAt: now(),
              output,
              redactedOutputJson:
                input.redactedOutputJson === undefined
                  ? createPresenceOnlySummary(input.definition.id, input.toolCallId, output)
                  : input.redactedOutputJson,
              status: "completed",
              toolCallId: input.toolCallId,
              toolId: input.definition.id,
              toolName: input.definition.toolName,
            })
            .pipe(
              Effect.map(
                (toolInvocation) =>
                  ({
                    output,
                    toolInvocation,
                  }) satisfies ExecuteAgentToolResult<TOutput>
              ),
              Effect.mapError(
                (cause) =>
                  new AgentsToolExecutionLedgerError({
                    cause,
                    stage: "completed",
                    toolCallId: input.toolCallId,
                    toolId: input.definition.id,
                  })
              )
            )
        },
      })
    )
  })
}

function resolvePreparedInputHash<TInput, TOutput, TError>(
  input: EvaluateAgentToolApprovalInput<TInput, TOutput, TError>,
  preflight: PreflightAgentToolInvocationResult,
  preparedExecution: { readonly preparedInput: unknown }
): string | null {
  if (preflight.registeredTool.descriptor.needsApproval !== "dynamic") {
    return null
  }

  return createPreparedToolInputHash({
    agentRunId: input.agentRunId,
    preparedInput: preparedExecution.preparedInput,
    rawInput: input.input,
    toolId: input.definition.id,
  })
}

function resolveExecutionPendingStatus(
  existing: AgentToolInvocationRecord | null,
  approvalRequired: boolean
): "pending" | "waiting_for_approval" {
  if (!approvalRequired) {
    return "pending"
  }

  return existing?.status === "pending" && existing.approvalRequired
    ? "pending"
    : "waiting_for_approval"
}

function prepareAgentToolExecutionEffect<TInput, TOutput, TError>(
  input: EvaluateAgentToolApprovalInput<TInput, TOutput, TError>
) {
  return Effect.gen(function* () {
    yield* assertToolExecutionScopeEffect({
      agentRunId: input.agentRunId,
      context: input.context,
      executionContext: input.executionContext,
    })

    const preflight = yield* input.agents.preflightAgentToolInvocationEffect(input.context, {
      agentRunId: input.agentRunId,
      input: input.input,
      inputSchema: input.definition.inputSchema,
      outputSchema: input.definition.outputSchema,
      toolCallId: input.toolCallId,
      toolId: input.definition.id,
      toolName: input.definition.toolName,
    })
    const authorizedExecutionContext = createAuthorizedToolExecutionContext(input, preflight)
    const preparedExecution = yield* preflight.registeredTool
      .prepareExecutionEffect({
        context: authorizedExecutionContext,
        input: input.input,
        messages: input.approvalMessages ?? [],
        toolCallId: input.toolCallId,
        ...(preflight.toolInvocation
          ? { preserveApprovalRequired: preflight.toolInvocation.approvalRequired }
          : {}),
      })
      .pipe(
        Effect.mapError(
          (cause) =>
            new AgentsToolRegistryError({
              cause,
              operation: "prepareExecution",
              toolId: input.definition.id,
            })
        )
      )

    return { preflight, preparedExecution }
  })
}

function assertToolExecutionScopeEffect(input: {
  readonly agentRunId: string
  readonly context: AgentOrganizationContext
  readonly executionContext: ToolExecutionContext
}) {
  const expectedWorkspaceId = input.context.workspaceId ?? null
  const actualWorkspaceId = input.executionContext.workspaceId ?? null

  if (
    input.executionContext.organizationId !== input.context.organizationId ||
    actualWorkspaceId !== expectedWorkspaceId
  ) {
    return Effect.fail(
      new AgentsScopeMismatchError({
        actualOrganizationId: input.executionContext.organizationId,
        actualWorkspaceId,
        expectedOrganizationId: input.context.organizationId,
        expectedWorkspaceId,
        resourceId: input.agentRunId,
        resourceType: "tool execution context",
      })
    )
  }

  if (input.executionContext.agentRunId !== input.agentRunId) {
    return Effect.fail(
      new AgentsLinkMismatchError({
        leftResourceId: input.executionContext.agentRunId ?? "missing",
        leftResourceType: "tool execution context agent run",
        rightResourceId: input.agentRunId,
        rightResourceType: "authorized agent run",
      })
    )
  }

  return Effect.void
}

function createAuthorizedToolExecutionContext<TInput, TOutput, TError>(
  input: EvaluateAgentToolApprovalInput<TInput, TOutput, TError>,
  preflight: PreflightAgentToolInvocationResult
): ToolExecutionContext {
  const { permissionSnapshot, registeredTool, run } = preflight

  return {
    ...input.executionContext,
    actor: createAgentRunActor(run),
    agentRunId: run.id,
    authorization: createAgentRunAuthorization({
      allowedActionIds: registeredTool.descriptor.requiredActionIds,
      permissionGrants: registeredTool.descriptor.requiredPermissions,
      permissionSnapshot,
      run,
    }),
    chatId: run.chatId,
    correlationId: run.correlationId ?? input.context.correlationId ?? null,
    idempotencyKey: run.idempotencyKey,
    messageId: run.triggerMessageId,
    organizationId: run.organizationId,
    requestId: run.requestId ?? input.context.requestId ?? null,
    workspaceId: run.workspaceId,
    workflowRunId: run.workflowRunId,
  }
}

function unwrapRegisteredToolExecutionCause(cause: unknown): unknown {
  return cause instanceof ToolExecutionError ? cause.cause : cause
}

function resolveRedactedInputJson<TInput, TOutput, TError>(
  input: Pick<
    ExecuteAgentToolInput<TInput, TOutput, TError>,
    "definition" | "redactedInputJson" | "toolCallId"
  > & { readonly input: unknown },
  preflight: PreflightAgentToolInvocationResult
): AgentJsonObject | null | undefined {
  if (input.redactedInputJson !== undefined) {
    return input.redactedInputJson
  }

  if (preflight.toolInvocation) {
    return undefined
  }

  return createPresenceOnlySummary(input.definition.id, input.toolCallId, input.input)
}

function createPresenceOnlySummary(
  toolId: string,
  toolCallId: string,
  value: unknown
): AgentJsonObject {
  return {
    present: value !== undefined,
    toolCallId,
    toolId,
  }
}
