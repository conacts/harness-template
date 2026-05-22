import { Effect } from "effect"
import {
  WorkflowAgent,
  type WorkflowAgentOptions,
  type WorkflowAgentOnStepFinishCallback,
  type WorkflowAgentOnStepStartCallback,
  type WorkflowAgentOnToolExecutionEndCallback,
  type WorkflowAgentOnToolExecutionStartCallback,
  type WorkflowAgentStreamOptions,
} from "@ai-sdk/workflow"
import type { ToolSet } from "ai"

import { AgentsSdkAdapterError } from "../../errors.js"
import type { AgentsService } from "../../service/index.js"
import {
  agentWorkflowToolContextSchema,
  type AgentWorkflowRuntimeContext,
  type AgentWorkflowToolContext,
} from "./context.js"

export type AgentWorkflowAgent<TTools extends ToolSet = ToolSet> = WorkflowAgent<
  TTools,
  AgentWorkflowRuntimeContext
>

export type CreateAgentWorkflowAgentInput<TTools extends ToolSet> = WorkflowAgentOptions<
  TTools,
  AgentWorkflowRuntimeContext
>

export type StreamAgentWorkflowInput<TTools extends ToolSet> = {
  readonly agent: AgentWorkflowAgent<TTools>
  readonly options: WorkflowAgentStreamOptions<TTools, AgentWorkflowRuntimeContext>
}

export type CreateAgentWorkflowCallbacksInput = {
  readonly agents: AgentsService
}

export function createAgentWorkflowAgent<TTools extends ToolSet>(
  input: CreateAgentWorkflowAgentInput<TTools>
): AgentWorkflowAgent<TTools> {
  return new WorkflowAgent<TTools, AgentWorkflowRuntimeContext>(input)
}

export const streamAgentWorkflowEffect = Effect.fn("agents.sdk.aiSdk.streamWorkflowAgent")(
  function* <TTools extends ToolSet>(input: StreamAgentWorkflowInput<TTools>) {
    return yield* Effect.tryPromise({
      try: () => input.agent.stream(input.options),
      catch: (cause) =>
        new AgentsSdkAdapterError({
          cause,
          operation: "streamWorkflowAgent",
        }),
    })
  }
)

export function createAgentWorkflowCallbacks<TTools extends ToolSet = ToolSet>(
  input: CreateAgentWorkflowCallbacksInput
) {
  const allocateSequence = createSequenceAllocator()

  const experimental_onStepStart: WorkflowAgentOnStepStartCallback<
    TTools,
    AgentWorkflowRuntimeContext
  > = async (event) => {
    await Effect.runPromise(
      input.agents.recordAgentStepEffect(createCallbackContext(event.runtimeContext), {
        agentRunId: event.runtimeContext.agentRunId,
        kind: "model_call",
        sequence: allocateSequence(),
        startedAt: new Date(),
        status: "running",
        title: `Model step ${event.stepNumber + 1} started`,
      })
    )
  }
  const onStepFinish: WorkflowAgentOnStepFinishCallback<
    TTools,
    AgentWorkflowRuntimeContext
  > = async (event) => {
    await Effect.runPromise(
      input.agents.recordAgentStepEffect(createCallbackContext(event.runtimeContext), {
        agentRunId: event.runtimeContext.agentRunId,
        kind: "model_call",
        sequence: allocateSequence(),
        completedAt: new Date(),
        status: "completed",
        title: `Model step ${event.stepNumber + 1} completed`,
      })
    )
  }
  const onToolExecutionStart: WorkflowAgentOnToolExecutionStartCallback<TTools> = async (event) => {
    await Effect.runPromise(
      recordToolExecutionStartEffect({
        agents: input.agents,
        event,
        sequence: allocateSequence(),
      })
    )
  }
  const onToolExecutionEnd: WorkflowAgentOnToolExecutionEndCallback<TTools> = async (event) => {
    await Effect.runPromise(
      recordToolExecutionEndEffect({
        agents: input.agents,
        event,
        sequence: allocateSequence(),
      })
    )
  }

  return {
    experimental_onStepStart,
    onToolExecutionEnd,
    onToolExecutionStart,
    onStepFinish,
  }
}

function createCallbackContext(runtimeContext: AgentWorkflowRuntimeContext) {
  return {
    actor: runtimeContext.actor,
    correlationId: runtimeContext.correlationId ?? null,
    organizationId: runtimeContext.organizationId,
    requestId: runtimeContext.requestId ?? null,
    workspaceId: runtimeContext.workspaceId ?? null,
  }
}

function recordToolExecutionStartEffect<TTools extends ToolSet>(input: {
  readonly agents: AgentsService
  readonly event: Parameters<WorkflowAgentOnToolExecutionStartCallback<TTools>>[0]
  readonly sequence: number
}) {
  return Effect.gen(function* () {
    const toolContext = yield* decodeToolContextEffect(input.event.toolContext)
    const context = createCallbackContext(toolContext)
    const toolInvocation = yield* input.agents.recordAgentToolInvocationEffect(context, {
      agentRunId: toolContext.agentRunId,
      input: input.event.toolCall.input,
      redactedInputJson: createToolCallbackMetadata(toolContext, input.event.toolCall.toolCallId),
      startedAt: new Date(),
      status: "running",
      toolCallId: input.event.toolCall.toolCallId,
      toolId: toolContext.toolId,
      toolName: toolContext.toolName,
    })

    yield* input.agents.recordAgentStepEffect(context, {
      agentRunId: toolContext.agentRunId,
      kind: "tool_call",
      metadataJson: createToolCallbackMetadata(toolContext, input.event.toolCall.toolCallId),
      sequence: input.sequence,
      startedAt: new Date(),
      status: "running",
      title: `Tool ${toolContext.toolName} started`,
      toolInvocationId: toolInvocation.id,
    })
  }).pipe(
    Effect.mapError(
      (cause) =>
        new AgentsSdkAdapterError({
          cause,
          operation: "recordToolExecutionStart",
        })
    )
  )
}

function recordToolExecutionEndEffect<TTools extends ToolSet>(input: {
  readonly agents: AgentsService
  readonly event: Parameters<WorkflowAgentOnToolExecutionEndCallback<TTools>>[0]
  readonly sequence: number
}) {
  return Effect.gen(function* () {
    const toolContext = yield* decodeToolContextEffect(input.event.toolContext)
    const context = createCallbackContext(toolContext)
    const metadata = createToolCallbackMetadata(toolContext, input.event.toolCall.toolCallId)
    const status = input.event.success ? "completed" : "failed"
    const toolInvocation = yield* input.agents.recordAgentToolInvocationEffect(context, {
      agentRunId: toolContext.agentRunId,
      completedAt: input.event.success ? new Date() : undefined,
      error: input.event.success ? undefined : input.event.error,
      failedAt: input.event.success ? undefined : new Date(),
      input: input.event.toolCall.input,
      output: input.event.success ? input.event.output : undefined,
      redactedInputJson: metadata,
      redactedOutputJson: input.event.success ? metadata : null,
      status,
      toolCallId: input.event.toolCall.toolCallId,
      toolId: toolContext.toolId,
      toolName: toolContext.toolName,
    })

    yield* input.agents.recordAgentStepEffect(context, {
      agentRunId: toolContext.agentRunId,
      errorMessage: input.event.success ? null : "Tool execution failed.",
      kind: "tool_result",
      metadataJson: {
        ...metadata,
        durationMs: input.event.durationMs,
      },
      sequence: input.sequence,
      completedAt: input.event.success ? new Date() : null,
      failedAt: input.event.success ? null : new Date(),
      status: input.event.success ? "completed" : "failed",
      title: input.event.success
        ? `Tool ${toolContext.toolName} completed`
        : `Tool ${toolContext.toolName} failed`,
      toolInvocationId: toolInvocation.id,
    })
  }).pipe(
    Effect.mapError(
      (cause) =>
        new AgentsSdkAdapterError({
          cause,
          operation: "recordToolExecutionEnd",
        })
    )
  )
}

function decodeToolContextEffect(value: unknown) {
  return Effect.try({
    try: () => agentWorkflowToolContextSchema.parse(value),
    catch: (cause) =>
      new AgentsSdkAdapterError({
        cause,
        operation: "decodeToolContext",
      }),
  })
}

function createToolCallbackMetadata(toolContext: AgentWorkflowToolContext, toolCallId: string) {
  return {
    toolCallId,
    toolId: toolContext.toolId,
    toolName: toolContext.toolName,
  }
}

function createSequenceAllocator() {
  let sequence = 0

  return () => {
    const current = sequence
    sequence += 1

    return current
  }
}
