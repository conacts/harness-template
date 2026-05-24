import { Effect } from "effect"
import {
  WorkflowAgent,
  type WorkflowAgentOnErrorCallback,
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

export type AgentWorkflowModelGenerationStartInput<TTools extends ToolSet = ToolSet> = Parameters<
  WorkflowAgentOnStepStartCallback<TTools, AgentWorkflowRuntimeContext>
>[0]

export type AgentWorkflowModelGenerationStartResult = {
  readonly aiGenerationId: string
}

export type AgentWorkflowModelGenerationCompleteInput<TTools extends ToolSet = ToolSet> = {
  readonly aiGenerationId: string
  readonly event: Parameters<
    WorkflowAgentOnStepFinishCallback<TTools, AgentWorkflowRuntimeContext>
  >[0]
}

export type AgentWorkflowModelGenerationFailInput = {
  readonly aiGenerationId: string
  readonly error: unknown
  readonly runtimeContext: AgentWorkflowRuntimeContext
  readonly stepNumber: number
}

export type AgentWorkflowModelLedger<TTools extends ToolSet = ToolSet> = {
  readonly completeModelGenerationEffect: (
    input: AgentWorkflowModelGenerationCompleteInput<TTools>
  ) => Effect.Effect<void, unknown>
  readonly failModelGenerationEffect: (
    input: AgentWorkflowModelGenerationFailInput
  ) => Effect.Effect<void, unknown>
  readonly startModelGenerationEffect: (
    input: AgentWorkflowModelGenerationStartInput<TTools>
  ) => Effect.Effect<AgentWorkflowModelGenerationStartResult, unknown>
}

export type AgentWorkflowCallbacks<TTools extends ToolSet = ToolSet> = {
  readonly experimental_onStepStart: WorkflowAgentOnStepStartCallback<
    TTools,
    AgentWorkflowRuntimeContext
  >
  readonly onError: WorkflowAgentOnErrorCallback
  readonly onStepFinish: WorkflowAgentOnStepFinishCallback<TTools, AgentWorkflowRuntimeContext>
  readonly onToolExecutionEnd: WorkflowAgentOnToolExecutionEndCallback<TTools>
  readonly onToolExecutionStart: WorkflowAgentOnToolExecutionStartCallback<TTools>
}

export type CreateAgentWorkflowCallbacksInput<TTools extends ToolSet = ToolSet> = {
  readonly agents: AgentsService
  readonly modelLedger?: AgentWorkflowModelLedger<TTools>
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
  input: CreateAgentWorkflowCallbacksInput<TTools>
): AgentWorkflowCallbacks<TTools> {
  const modelGenerations = new Map<string, PendingModelGeneration>()
  const experimental_onStepStart: WorkflowAgentOnStepStartCallback<
    TTools,
    AgentWorkflowRuntimeContext
  > = async (event) => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const context = createCallbackContext(event.runtimeContext)
        const started = yield* startModelGenerationEffect({
          event,
          modelGenerations,
          modelLedger: input.modelLedger,
        })
        const sequence = yield* input.agents.getNextAgentRunStepSequenceEffect(context, {
          agentRunId: event.runtimeContext.agentRunId,
        })

        return yield* input.agents.recordAgentStepEffect(context, {
          agentRunId: event.runtimeContext.agentRunId,
          aiGenerationId: started?.aiGenerationId ?? null,
          kind: "model_call",
          sequence,
          startedAt: new Date(),
          status: "running",
          title: `Model step ${event.stepNumber + 1} started`,
        })
      })
    )
  }
  const onStepFinish: WorkflowAgentOnStepFinishCallback<
    TTools,
    AgentWorkflowRuntimeContext
  > = async (event) => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const context = createCallbackContext(event.runtimeContext)
        const generation = modelGenerations.get(
          createModelGenerationKey(event.runtimeContext, event.stepNumber)
        )

        if (generation && input.modelLedger) {
          yield* input.modelLedger.completeModelGenerationEffect({
            aiGenerationId: generation.aiGenerationId,
            event,
          })
          modelGenerations.delete(generation.key)
        }

        const sequence = yield* input.agents.getNextAgentRunStepSequenceEffect(context, {
          agentRunId: event.runtimeContext.agentRunId,
        })

        return yield* input.agents.recordAgentStepEffect(context, {
          agentRunId: event.runtimeContext.agentRunId,
          aiGenerationId: generation?.aiGenerationId ?? null,
          kind: "model_call",
          sequence,
          completedAt: new Date(),
          status: "completed",
          title: `Model step ${event.stepNumber + 1} completed`,
        })
      })
    )
  }
  const onToolExecutionStart: WorkflowAgentOnToolExecutionStartCallback<TTools> = async (event) => {
    await Effect.runPromise(
      recordToolExecutionStartEffect({
        agents: input.agents,
        event,
        modelGenerations,
      })
    )
  }
  const onToolExecutionEnd: WorkflowAgentOnToolExecutionEndCallback<TTools> = async (event) => {
    await Effect.runPromise(
      recordToolExecutionEndEffect({
        agents: input.agents,
        event,
        modelGenerations,
      })
    )
  }
  const onError: WorkflowAgentOnErrorCallback = async (event) => {
    const modelLedger = input.modelLedger

    if (!modelLedger || modelGenerations.size === 0) {
      return
    }

    await Effect.runPromise(
      Effect.gen(function* () {
        for (const generation of modelGenerations.values()) {
          yield* modelLedger.failModelGenerationEffect({
            aiGenerationId: generation.aiGenerationId,
            error: event.error,
            runtimeContext: generation.runtimeContext,
            stepNumber: generation.stepNumber,
          })
          modelGenerations.delete(generation.key)
        }
      })
    )
  }

  return {
    experimental_onStepStart,
    onError,
    onToolExecutionEnd,
    onToolExecutionStart,
    onStepFinish,
  }
}

type PendingModelGeneration = {
  readonly aiGenerationId: string
  readonly key: string
  readonly runtimeContext: AgentWorkflowRuntimeContext
  readonly stepNumber: number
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
  readonly modelGenerations: ReadonlyMap<string, PendingModelGeneration>
}) {
  return Effect.gen(function* () {
    const toolContext = yield* decodeToolContextEffect(input.event.toolContext)
    const context = createCallbackContext(toolContext)
    const aiGenerationId =
      input.modelGenerations.get(createModelGenerationKey(toolContext, input.event.stepNumber))
        ?.aiGenerationId ?? null
    const sequence = yield* input.agents.getNextAgentRunStepSequenceEffect(context, {
      agentRunId: toolContext.agentRunId,
    })
    const toolInvocation = yield* input.agents.recordAgentToolInvocationEffect(context, {
      agentRunId: toolContext.agentRunId,
      aiGenerationId,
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
      aiGenerationId,
      kind: "tool_call",
      metadataJson: createToolCallbackMetadata(toolContext, input.event.toolCall.toolCallId),
      sequence,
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
  readonly modelGenerations: ReadonlyMap<string, PendingModelGeneration>
}) {
  return Effect.gen(function* () {
    const toolContext = yield* decodeToolContextEffect(input.event.toolContext)
    const context = createCallbackContext(toolContext)
    const aiGenerationId =
      input.modelGenerations.get(createModelGenerationKey(toolContext, input.event.stepNumber))
        ?.aiGenerationId ?? null
    const metadata = createToolCallbackMetadata(toolContext, input.event.toolCall.toolCallId)
    const sequence = yield* input.agents.getNextAgentRunStepSequenceEffect(context, {
      agentRunId: toolContext.agentRunId,
    })
    const status = input.event.success ? "completed" : "failed"
    const toolInvocation = yield* input.agents.recordAgentToolInvocationEffect(context, {
      agentRunId: toolContext.agentRunId,
      aiGenerationId,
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
      aiGenerationId,
      errorMessage: input.event.success ? null : "Tool execution failed.",
      kind: "tool_result",
      metadataJson: {
        ...metadata,
        durationMs: input.event.durationMs,
      },
      sequence,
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

function startModelGenerationEffect<TTools extends ToolSet>(input: {
  readonly event: AgentWorkflowModelGenerationStartInput<TTools>
  readonly modelGenerations: Map<string, PendingModelGeneration>
  readonly modelLedger: AgentWorkflowModelLedger<TTools> | undefined
}) {
  return Effect.gen(function* () {
    if (!input.modelLedger) {
      return null
    }

    const started = yield* input.modelLedger.startModelGenerationEffect(input.event)
    const key = createModelGenerationKey(input.event.runtimeContext, input.event.stepNumber)

    input.modelGenerations.set(key, {
      aiGenerationId: started.aiGenerationId,
      key,
      runtimeContext: input.event.runtimeContext,
      stepNumber: input.event.stepNumber,
    })

    return started
  })
}

function createModelGenerationKey(
  runtimeContext: Pick<AgentWorkflowRuntimeContext, "agentRunId">,
  stepNumber: number
): string {
  return `${runtimeContext.agentRunId}:${stepNumber}`
}
