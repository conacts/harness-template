import {
  createAgentRuntimeProductToolDefinitionMap,
  createAgentRuntimeProductToolsService,
  type AgentRuntimeProductToolDefinitions,
} from "@repo/agent-runtime-tools"
import {
  createAgentsService,
  type AgentOrganizationContext,
  type AgentRunRecord,
  type AgentToolInvocationRecord,
  type AgentsService,
} from "@repo/agents"
import {
  createAgentAiSdkTool,
  createAgentToolApprovalId,
  createAgentToolApprovalResponseMessage,
  createAgentToolsContext,
  createAgentWorkflowAgent,
  createAgentWorkflowCallbacks,
  createAgentWorkflowRuntimeContext,
  streamAgentWorkflowEffect,
  toAgentModelMessages,
  type AgentWorkflowAgent,
  type AgentWorkflowCallbacks,
  type AgentWorkflowModelGenerationCompleteInput,
  type AgentWorkflowModelLedger,
  type AgentWorkflowRuntimeContext,
  type AgentWorkflowToolContext,
} from "@repo/agents/sdk"
import { createAiService, type AiAuditContext, type AiService, type AiTokenUsage } from "@repo/ai"
import {
  requireAiGatewayAuthenticationEffect,
  resolveAiGatewayModelEffect,
} from "@repo/ai/model-policy"
import { Effect } from "effect"

import type { FlueApiEnv } from "../env.js"

export type ExecuteAgentRunRequest = {
  readonly agentRunId: string
  readonly correlationId?: string | null
  readonly organizationId: string
  readonly requestId?: string | null
  readonly workspaceId?: string | null
}

export type ExecuteAgentRunResult = {
  readonly agentRunId: string
  readonly status: AgentRunRecord["status"]
}

type ResolveAgentRuntimeModelInput = {
  readonly env: FlueApiEnv
  readonly run: AgentRunRecord
}

type AgentRuntimeToolSet = AgentWorkflowAgent["tools"]
type AgentRuntimeModelMessages = ReturnType<typeof toAgentModelMessages>
type AgentRuntimeModelMessage = AgentRuntimeModelMessages[number]

type AgentRuntimePausedToolCall = {
  readonly input?: unknown
  readonly toolCallId: string
  readonly toolName?: string
}

type AgentRuntimeWorkflowResult = {
  readonly messages?: readonly AgentRuntimeModelMessage[]
  readonly toolCalls?: readonly unknown[]
}

type ApprovalWaitResult =
  | {
      readonly messages: AgentRuntimeModelMessages
      readonly type: "resume"
    }
  | {
      readonly run: AgentRunRecord
      readonly type: "stopped"
    }

export type ExecuteAgentRuntimeWorkflowInput = {
  readonly abortSignal?: AbortSignal
  readonly agent: AgentWorkflowAgent
  readonly callbacks: AgentWorkflowCallbacks
  readonly messages: AgentRuntimeModelMessages
  readonly runtimeContext: AgentWorkflowRuntimeContext
  readonly tools: AgentRuntimeToolSet
  readonly toolsContext: Record<string, AgentWorkflowToolContext>
}

export type AgentRunExecutorDependencies = {
  readonly ai: AiService
  readonly agents: AgentsService
  readonly approvalPollIntervalMs?: number
  readonly approvalWaitTimeoutMs?: number | null
  readonly env: FlueApiEnv
  readonly executeWorkflowEffect?: (
    input: ExecuteAgentRuntimeWorkflowInput
  ) => Effect.Effect<unknown, unknown, never>
  readonly resolveModelEffect?: (
    input: ResolveAgentRuntimeModelInput
  ) => Effect.Effect<string, unknown, never>
  readonly toolDefinitions: AgentRuntimeProductToolDefinitions
}

const defaultToolDefinitions = createAgentRuntimeProductToolDefinitionMap()
const defaultAgentsService = createAgentsService({
  tools: createAgentRuntimeProductToolsService({
    packageName: "apps/ai",
  }),
})

export function executeAgentRun(
  input: ExecuteAgentRunRequest,
  env: FlueApiEnv,
  dependencies: Partial<Omit<AgentRunExecutorDependencies, "env">> = {}
): Promise<ExecuteAgentRunResult> {
  return Effect.runPromise(
    executeAgentRunEffect(
      {
        ai:
          dependencies.ai ??
          createAiService({
            aiEnv: env,
            packageName: "apps/ai",
          }),
        agents: dependencies.agents ?? defaultAgentsService,
        approvalPollIntervalMs: dependencies.approvalPollIntervalMs,
        approvalWaitTimeoutMs: dependencies.approvalWaitTimeoutMs,
        env,
        executeWorkflowEffect: dependencies.executeWorkflowEffect,
        resolveModelEffect: dependencies.resolveModelEffect,
        toolDefinitions: dependencies.toolDefinitions ?? defaultToolDefinitions,
      },
      input
    )
  )
}

export const executeAgentRunEffect = Effect.fn("ai.agentRunExecutor.execute")(function* (
  dependencies: AgentRunExecutorDependencies,
  input: ExecuteAgentRunRequest
) {
  const context = createExecutionContext(input)
  const run = yield* dependencies.agents.getAgentRunEffect(context, {
    agentRunId: input.agentRunId,
  })

  return yield* executeLoadedAgentRunEffect(dependencies, context, run).pipe(
    Effect.catch((cause: unknown) =>
      recoverLoadedAgentRunEffect(dependencies.agents, context, run, cause)
    )
  )
})

const resolveAgentRuntimeModelEffect: (
  input: ResolveAgentRuntimeModelInput
) => Effect.Effect<string, unknown, never> = Effect.fn("ai.agentRunExecutor.resolveModel")(
  function* (input: ResolveAgentRuntimeModelInput) {
    if (input.env.AI_MODE !== "live") {
      return yield* Effect.fail(
        new AgentRuntimeConfigurationError(
          "AI SDK agent execution requires AI_MODE=live in apps/ai."
        )
      )
    }

    yield* requireAiGatewayAuthenticationEffect(input.env)

    const selected = yield* resolveAiGatewayModelEffect({
      aiEnv: input.env,
      modelProfile: input.run.modelProfile || input.env.AI_MODEL_PROFILE,
    })

    return selected.model
  }
)

function executeLoadedAgentRunEffect(
  dependencies: AgentRunExecutorDependencies,
  context: AgentOrganizationContext,
  run: AgentRunRecord
) {
  return Effect.gen(function* () {
    if (isControlledRunStatus(run.status)) {
      return {
        agentRunId: run.id,
        status: run.status,
      } satisfies ExecuteAgentRunResult
    }

    yield* recordCompletedSystemStepEffect(dependencies.agents, context, {
      agentRunId: run.id,
      metadataJson: {
        executor: "ai-sdk",
        runtime: "apps/ai",
      },
      summary: "The AI SDK runtime accepted the durable agent run.",
      title: "runtime accepted",
    })

    const model = yield* (dependencies.resolveModelEffect ?? resolveAgentRuntimeModelEffect)({
      env: dependencies.env,
      run,
    })
    const allowedTools = yield* createAllowedAiSdkToolsEffect({
      agents: dependencies.agents,
      context,
      registeredDefinitions: dependencies.toolDefinitions,
      run,
    })
    const runtimeContext = createAgentWorkflowRuntimeContext({
      context,
      run,
    })
    const toolsContext = createAgentToolsContext({
      runtimeContext,
      tools: allowedTools.toolReferences,
    })
    const modelLedger = createAgentRunModelLedger({
      ai: dependencies.ai,
      context,
      env: dependencies.env,
      model,
      run,
    })
    const callbacks = createAgentWorkflowCallbacks({
      agents: dependencies.agents,
      modelLedger,
    })
    const { onError: _onError, ...constructorCallbacks } = callbacks
    const initialMessages = toAgentModelMessages([
      {
        content: run.objective,
        role: "user",
      },
    ])
    const agent = createAgentWorkflowAgent({
      ...constructorCallbacks,
      id: run.agentProfileId ?? run.id,
      instructions: createAgentInstructions(allowedTools.toolReferences),
      model,
      runtimeContext,
      tools: allowedTools.tools,
      toolsContext: toolsContext as never,
    })

    const workflowRun = (yield* executeWorkflowUntilSettledEffect(dependencies, context, run, {
      agent,
      callbacks,
      messages: initialMessages,
      runtimeContext,
      tools: allowedTools.tools,
      toolsContext,
    })) as AgentRunRecord

    if (isControlledRunStatus(workflowRun.status)) {
      return {
        agentRunId: workflowRun.id,
        status: workflowRun.status,
      } satisfies ExecuteAgentRunResult
    }

    const completedRun = yield* dependencies.agents.completeAgentRunEffect(context, {
      agentRunId: run.id,
    })

    return {
      agentRunId: completedRun.id,
      status: completedRun.status,
    } satisfies ExecuteAgentRunResult
  })
}

const executeWorkflowUntilSettledEffect = Effect.fn("ai.agentRunExecutor.executeUntilSettled")(
  function* (
    dependencies: AgentRunExecutorDependencies,
    context: AgentOrganizationContext,
    run: AgentRunRecord,
    input: ExecuteAgentRuntimeWorkflowInput
  ) {
    const executeWorkflow = dependencies.executeWorkflowEffect ?? executeWorkflowEffect
    let messages = [...input.messages] as AgentRuntimeModelMessages

    while (true) {
      const abortController = new AbortController()
      const stopCancellationMonitor = startRunCancellationMonitor({
        abortController,
        agents: dependencies.agents,
        context,
        intervalMs: dependencies.approvalPollIntervalMs ?? 2_000,
        runId: run.id,
      })

      const result = yield* executeWorkflow({
        ...input,
        abortSignal: abortController.signal,
        messages,
      }).pipe(Effect.ensuring(Effect.sync(stopCancellationMonitor)))

      const latestRun = yield* dependencies.agents.getAgentRunEffect(context, {
        agentRunId: run.id,
      })

      if (isTerminalRunStatus(latestRun.status)) {
        return latestRun
      }

      if (latestRun.status !== "waiting_for_approval") {
        return latestRun
      }

      const pausedToolCalls = readPausedToolCalls(result)

      if (pausedToolCalls.length === 0) {
        return latestRun
      }

      const waitResult: ApprovalWaitResult = yield* waitForApprovalResolutionEffect(
        dependencies,
        context,
        run,
        {
          messages: readWorkflowMessages(result, messages),
          pausedToolCalls,
        }
      )

      if (waitResult.type === "stopped") {
        return waitResult.run
      }

      messages = [...waitResult.messages] as AgentRuntimeModelMessages
    }
  }
)

const executeWorkflowEffect = Effect.fn("ai.agentRunExecutor.executeWorkflow")(function* (
  input: ExecuteAgentRuntimeWorkflowInput
) {
  return yield* streamAgentWorkflowEffect({
    agent: input.agent,
    options: {
      abortSignal: input.abortSignal,
      messages: [...input.messages],
      onError: input.callbacks.onError,
      runtimeContext: input.runtimeContext,
      toolsContext: input.toolsContext as never,
    },
  })
})

const waitForApprovalResolutionEffect = Effect.fn("ai.agentRunExecutor.waitForApproval")(function* (
  dependencies: AgentRunExecutorDependencies,
  context: AgentOrganizationContext,
  run: AgentRunRecord,
  input: {
    readonly messages: AgentRuntimeModelMessages
    readonly pausedToolCalls: readonly AgentRuntimePausedToolCall[]
  }
) {
  const startedAt = yield* Effect.sync(() => Date.now())

  while (true) {
    const latestRun = yield* dependencies.agents.getAgentRunEffect(context, {
      agentRunId: run.id,
    })

    if (isTerminalRunStatus(latestRun.status)) {
      return {
        run: latestRun,
        type: "stopped" as const,
      }
    }

    const toolInvocations = yield* dependencies.agents.listAgentRunToolInvocationsEffect(context, {
      agentRunId: run.id,
    })
    const resolvedApprovals = resolvePausedToolCallApprovals(input.pausedToolCalls, toolInvocations)

    if (resolvedApprovals) {
      return {
        messages: createApprovalResumeMessages(input.messages, resolvedApprovals),
        type: "resume" as const,
      }
    }

    if (
      dependencies.approvalWaitTimeoutMs !== null &&
      dependencies.approvalWaitTimeoutMs !== undefined &&
      Date.now() - startedAt >= dependencies.approvalWaitTimeoutMs
    ) {
      return yield* Effect.fail(
        new AgentRuntimeControlError("Timed out waiting for agent tool approval.")
      )
    }

    yield* sleepEffect(dependencies.approvalPollIntervalMs ?? 2_000)
  }
})

function startRunCancellationMonitor(input: {
  readonly abortController: AbortController
  readonly agents: AgentsService
  readonly context: AgentOrganizationContext
  readonly intervalMs: number
  readonly runId: string
}): () => void {
  const interval = setInterval(
    () => {
      void Effect.runPromise(
        input.agents.getAgentRunEffect(input.context, {
          agentRunId: input.runId,
        })
      )
        .then((run) => {
          if (run.status === "canceled" && !input.abortController.signal.aborted) {
            input.abortController.abort(new AgentRuntimeControlError("Agent run was canceled."))
          }
        })
        .catch(() => undefined)
    },
    Math.max(1, input.intervalMs)
  )

  return () => clearInterval(interval)
}

function resolvePausedToolCallApprovals(
  toolCalls: readonly AgentRuntimePausedToolCall[],
  toolInvocations: readonly AgentToolInvocationRecord[]
):
  | readonly {
      readonly approved: boolean
      readonly input?: unknown
      readonly reason: string
      readonly toolCallId: string
      readonly toolName?: string
    }[]
  | null {
  const invocationsByToolCallId = new Map<string, AgentToolInvocationRecord>()

  for (const invocation of toolInvocations) {
    if (invocation.toolCallId) {
      invocationsByToolCallId.set(invocation.toolCallId, invocation)
    }
  }

  const approvalToolCalls = toolCalls
    .map((toolCall) => ({
      invocation: invocationsByToolCallId.get(toolCall.toolCallId),
      toolCall,
    }))
    .filter((entry) => entry.invocation?.approvalRequired === true)

  if (approvalToolCalls.length === 0) {
    return null
  }

  const resolved = []

  for (const { invocation, toolCall } of approvalToolCalls) {
    if (!invocation) {
      return null
    }

    if (invocation.status === "waiting_for_approval" || invocation.status === "pending") {
      return null
    }

    resolved.push({
      approved: invocation.status === "running" || invocation.status === "completed",
      input: toolCall.input,
      reason: createApprovalResponseReason(invocation),
      toolCallId: toolCall.toolCallId,
      toolName: toolCall.toolName ?? invocation.toolName,
    })
  }

  return resolved
}

function createApprovalResumeMessages(
  messages: AgentRuntimeModelMessages,
  approvals: readonly {
    readonly approved: boolean
    readonly input?: unknown
    readonly reason: string
    readonly toolCallId: string
    readonly toolName?: string
  }[]
): AgentRuntimeModelMessages {
  const messagesWithRequests = appendApprovalRequestPartsToMessages(messages, approvals)
  const responseParts: unknown[] = approvals.flatMap((approval) => {
    const message = createAgentToolApprovalResponseMessage({
      approved: approval.approved,
      reason: approval.reason,
      toolCallId: approval.toolCallId,
    }) as { readonly content?: unknown }

    return Array.isArray(message.content) ? message.content : []
  })

  return [
    ...messagesWithRequests,
    {
      content: responseParts,
      role: "tool",
    } as AgentRuntimeModelMessage,
  ] as AgentRuntimeModelMessages
}

function appendApprovalRequestPartsToMessages(
  messages: AgentRuntimeModelMessages,
  approvals: readonly {
    readonly input?: unknown
    readonly toolCallId: string
    readonly toolName?: string
  }[]
): AgentRuntimeModelMessages {
  const remainingApprovals = new Map(approvals.map((approval) => [approval.toolCallId, approval]))
  const updatedMessages = messages.map((message) => {
    if (message.role !== "assistant" || !Array.isArray(message.content)) {
      return message
    }

    const content = [...(message.content as readonly unknown[])]
    let changed = false

    for (const approval of approvals) {
      if (!messageHasToolCall(content, approval.toolCallId)) {
        continue
      }

      if (!messageHasApprovalRequest(content, approval.toolCallId)) {
        content.push(createApprovalRequestPart(approval.toolCallId))
        changed = true
      }

      remainingApprovals.delete(approval.toolCallId)
    }

    return changed
      ? ({
          ...message,
          content,
        } as AgentRuntimeModelMessage)
      : message
  })

  for (const approval of remainingApprovals.values()) {
    updatedMessages.push({
      content: [createToolCallPart(approval), createApprovalRequestPart(approval.toolCallId)],
      role: "assistant",
    } as AgentRuntimeModelMessage)
  }

  return updatedMessages as AgentRuntimeModelMessages
}

function readPausedToolCalls(result: unknown): readonly AgentRuntimePausedToolCall[] {
  if (!isObjectRecord(result)) {
    return []
  }

  const workflowResult = result as AgentRuntimeWorkflowResult

  if (!Array.isArray(workflowResult.toolCalls)) {
    return []
  }

  return workflowResult.toolCalls.flatMap((toolCall) => {
    if (!isObjectRecord(toolCall) || typeof toolCall.toolCallId !== "string") {
      return []
    }

    return [
      {
        input: toolCall.input,
        toolCallId: toolCall.toolCallId,
        toolName: typeof toolCall.toolName === "string" ? toolCall.toolName : undefined,
      },
    ]
  })
}

function readWorkflowMessages(
  result: unknown,
  fallback: AgentRuntimeModelMessages
): AgentRuntimeModelMessages {
  if (!isObjectRecord(result)) {
    return fallback
  }

  const workflowResult = result as AgentRuntimeWorkflowResult

  return Array.isArray(workflowResult.messages)
    ? ([...workflowResult.messages] as AgentRuntimeModelMessages)
    : fallback
}

function messageHasToolCall(content: readonly unknown[], toolCallId: string): boolean {
  return content.some(
    (part) => isObjectRecord(part) && part.type === "tool-call" && part.toolCallId === toolCallId
  )
}

function messageHasApprovalRequest(content: readonly unknown[], toolCallId: string): boolean {
  return content.some(
    (part) =>
      isObjectRecord(part) &&
      part.type === "tool-approval-request" &&
      part.toolCallId === toolCallId
  )
}

function createToolCallPart(input: {
  readonly input?: unknown
  readonly toolCallId: string
  readonly toolName?: string
}): Record<string, unknown> {
  return {
    input: input.input,
    toolCallId: input.toolCallId,
    toolName: input.toolName,
    type: "tool-call",
  }
}

function createApprovalRequestPart(toolCallId: string): Record<string, unknown> {
  return {
    approvalId: createAgentToolApprovalId(toolCallId),
    toolCallId,
    type: "tool-approval-request",
  }
}

function createApprovalResponseReason(invocation: AgentToolInvocationRecord): string {
  if (invocation.status === "running" || invocation.status === "completed") {
    return "Tool approval was granted."
  }

  if (invocation.status === "denied") {
    return "Tool approval was denied."
  }

  if (invocation.status === "canceled") {
    return "Tool approval was canceled."
  }

  return "Tool approval did not complete."
}

function sleepEffect(milliseconds: number) {
  return Effect.promise(
    () => new Promise<void>((resolve) => setTimeout(resolve, Math.max(1, milliseconds)))
  )
}

function isControlledRunStatus(status: AgentRunRecord["status"]): boolean {
  return status === "waiting_for_approval" || isTerminalRunStatus(status)
}

function isTerminalRunStatus(status: AgentRunRecord["status"]): boolean {
  return status === "completed" || status === "failed" || status === "canceled"
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function createAgentRunModelLedger(input: {
  readonly ai: AiService
  readonly context: AgentOrganizationContext
  readonly env: FlueApiEnv
  readonly model: string
  readonly run: AgentRunRecord
}): AgentWorkflowModelLedger {
  const startedGenerations = new Map<string, Date>()
  const auditContext = createAiAuditContext(input.context, input.run)

  return {
    completeModelGenerationEffect: Effect.fn("ai.agentRunExecutor.completeModelGeneration")(
      function* (event: AgentWorkflowModelGenerationCompleteInput) {
        const startedAt = startedGenerations.get(event.aiGenerationId) ?? new Date()

        yield* input.ai.completeExternalGenerationEffect({
          ...auditContext,
          generationId: event.aiGenerationId,
          organizationId: event.event.runtimeContext.organizationId,
          outputText: event.event.text,
          providerMetadata: createCompletionProviderMetadata(event, input.model),
          redactedOutputMetadata: createJsonMetadata({
            agentRunId: input.run.id,
            finishReason: event.event.finishReason,
            runtime: "apps/ai",
            stepNumber: event.event.stepNumber,
          }),
          startedAt,
          usage: mapAiSdkUsage(event.event.usage),
        })
        startedGenerations.delete(event.aiGenerationId)
      }
    ),
    failModelGenerationEffect: Effect.fn("ai.agentRunExecutor.failModelGeneration")(
      function* (event) {
        yield* input.ai.failExternalGenerationEffect({
          ...auditContext,
          error: event.error,
          generationId: event.aiGenerationId,
          organizationId: event.runtimeContext.organizationId,
          provider: "vercel-ai-gateway",
          providerMetadata: createJsonMetadata({
            agentRunId: input.run.id,
            model: input.model,
            runtime: "apps/ai",
            stepNumber: event.stepNumber,
          }),
        })
        startedGenerations.delete(event.aiGenerationId)
      }
    ),
    startModelGenerationEffect: Effect.fn("ai.agentRunExecutor.startModelGeneration")(
      function* (event) {
        const started = yield* input.ai.startExternalGenerationEffect({
          ...auditContext,
          correlationId: event.runtimeContext.correlationId ?? input.run.correlationId,
          createdByUserId:
            input.run.initiatingActorType === "user" ? input.run.initiatingActorId : null,
          model: input.model,
          modelProfile: input.run.modelProfile || input.env.AI_MODEL_PROFILE,
          operationKind: "generate_text",
          organizationId: event.runtimeContext.organizationId,
          prompt: serializeModelMessages(event.messages),
          promptId: "agent.workflow-agent.step",
          promptVersion: "v1",
          provider: "vercel-ai-gateway",
          providerMetadata: createJsonMetadata({
            aiSdk: "vercel-ai-sdk",
            agentRunId: input.run.id,
            model: input.model,
            runtime: "apps/ai",
            stepNumber: event.stepNumber,
          }),
          redactedInputMetadata: createJsonMetadata({
            agentRunId: input.run.id,
            messageCount: event.messages.length,
            runtime: "apps/ai",
            stepNumber: event.stepNumber,
          }),
          requestId: event.runtimeContext.requestId ?? input.run.requestId,
          workflowRunId: input.run.workflowRunId,
          workspaceId: event.runtimeContext.workspaceId ?? input.run.workspaceId,
        })

        startedGenerations.set(
          started.generation.id,
          started.generation.startedAt ?? started.generation.createdAt
        )

        return {
          aiGenerationId: started.generation.id,
        }
      }
    ),
  }
}

function createAiAuditContext(
  context: AgentOrganizationContext,
  run: AgentRunRecord
): AiAuditContext {
  return {
    actor: {
      id: context.actor.id ?? null,
      type: context.actor.type === "agent" ? "ai" : context.actor.type,
    },
    context: {
      correlationId: context.correlationId ?? run.correlationId,
      idempotencyKey: run.idempotencyKey,
      requestId: context.requestId ?? run.requestId,
      workflowRunId: run.workflowRunId,
    },
  }
}

function createCompletionProviderMetadata(
  input: AgentWorkflowModelGenerationCompleteInput,
  model: string
) {
  return createJsonMetadata({
    aiSdk: "vercel-ai-sdk",
    finishReason: input.event.finishReason,
    model,
    providerMetadata: input.event.providerMetadata,
    responseId: input.event.response.id,
    responseModelId: input.event.response.modelId,
    responseTimestamp: input.event.response.timestamp.toISOString(),
    runtime: "apps/ai",
    stepNumber: input.event.stepNumber,
    toolCallCount: input.event.toolCalls.length,
  })
}

function mapAiSdkUsage(
  usage: AgentWorkflowModelGenerationCompleteInput["event"]["usage"]
): AiTokenUsage | undefined {
  const tokenUsage: AiTokenUsage = {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
  }

  return Object.values(tokenUsage).some((value) => typeof value === "number")
    ? tokenUsage
    : undefined
}

function serializeModelMessages(messages: readonly unknown[]): string {
  try {
    return JSON.stringify(messages, jsonReplacer) ?? "[]"
  } catch {
    return JSON.stringify({
      messageCount: messages.length,
      serializationError: true,
    })
  }
}

function createJsonMetadata(input: Record<string, unknown>): Record<string, unknown> {
  try {
    const json = JSON.stringify(input, jsonReplacer)

    return json ? (JSON.parse(json) as Record<string, unknown>) : {}
  } catch {
    return {
      serializationError: true,
    }
  }
}

function jsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value === "bigint") {
    return value.toString()
  }

  if (typeof value === "function" || typeof value === "symbol") {
    return String(value)
  }

  if (value === undefined) {
    return null
  }

  return value
}

function createAllowedAiSdkToolsEffect(input: {
  readonly agents: AgentsService
  readonly context: AgentOrganizationContext
  readonly registeredDefinitions: AgentRuntimeProductToolDefinitions
  readonly run: AgentRunRecord
}) {
  return Effect.try({
    try: () => {
      const allDefinitions = [
        input.registeredDefinitions.createMarkdownExport,
        input.registeredDefinitions.getWorkspace,
      ] as const
      const registeredToolIds = new Set(allDefinitions.map((definition) => definition.id))
      const missingToolIds: string[] = []

      for (const toolId of input.run.allowedToolIdsJson) {
        if (!registeredToolIds.has(toolId)) {
          missingToolIds.push(toolId)
        }
      }

      if (missingToolIds.length > 0) {
        throw new AgentRuntimeConfigurationError(
          `Agent run references unregistered tools: ${missingToolIds.join(", ")}.`
        )
      }

      const allowedToolIds = new Set(input.run.allowedToolIdsJson)
      const tools: AgentRuntimeToolSet = {}
      const toolReferences: Array<{ readonly id: string; readonly toolName: string }> = []

      if (allowedToolIds.has(input.registeredDefinitions.createMarkdownExport.id)) {
        const definition = input.registeredDefinitions.createMarkdownExport

        tools[definition.toolName] = createAgentAiSdkTool(definition, {
          agents: input.agents,
          context: input.context,
          run: input.run,
        })
        toolReferences.push({
          id: definition.id,
          toolName: definition.toolName,
        })
      }

      if (allowedToolIds.has(input.registeredDefinitions.getWorkspace.id)) {
        const definition = input.registeredDefinitions.getWorkspace

        tools[definition.toolName] = createAgentAiSdkTool(definition, {
          agents: input.agents,
          context: input.context,
          run: input.run,
        })
        toolReferences.push({
          id: definition.id,
          toolName: definition.toolName,
        })
      }

      return {
        toolReferences,
        tools,
      }
    },
    catch: (cause) =>
      cause instanceof Error
        ? cause
        : new AgentRuntimeConfigurationError("Failed to build the allowed AI SDK tool set."),
  })
}

function createAgentInstructions(
  toolDefinitions: readonly { readonly id: string; readonly toolName: string }[]
): string {
  const allowedTools = toolDefinitions.map((definition) => definition.id).join(", ") || "none"

  return [
    "You are executing a durable agent run for this product.",
    "Use only the registered tools provided to you.",
    `Allowed tools: ${allowedTools}.`,
    "When the objective is complete, return a concise completion summary.",
  ].join("\n")
}

function createExecutionContext(input: ExecuteAgentRunRequest): AgentOrganizationContext {
  return {
    actor: {
      id: "apps/ai",
      type: "system",
    },
    correlationId: input.correlationId ?? null,
    organizationId: input.organizationId,
    requestId: input.requestId ?? null,
    workspaceId: input.workspaceId ?? null,
  }
}

function failLoadedAgentRunEffect(
  agents: AgentsService,
  context: AgentOrganizationContext,
  run: AgentRunRecord,
  cause: unknown
) {
  const errorMessage = createSafeRuntimeErrorMessage(cause)

  return Effect.gen(function* () {
    yield* recordFailedSystemStepEffect(agents, context, {
      agentRunId: run.id,
      errorMessage,
      metadataJson: {
        executor: "ai-sdk",
        runtime: "apps/ai",
      },
      title: "runtime failed",
    }).pipe(Effect.catch(() => Effect.succeed(undefined)))

    const failedRun = yield* agents.failAgentRunEffect(context, {
      agentRunId: run.id,
      errorCode: "AGENT_RUNTIME_EXECUTION_FAILED",
      errorMessage,
    })

    return {
      agentRunId: failedRun.id,
      status: failedRun.status,
    } satisfies ExecuteAgentRunResult
  })
}

function recoverLoadedAgentRunEffect(
  agents: AgentsService,
  context: AgentOrganizationContext,
  run: AgentRunRecord,
  cause: unknown
) {
  return Effect.gen(function* () {
    const latestRun = yield* agents
      .getAgentRunEffect(context, {
        agentRunId: run.id,
      })
      .pipe(Effect.option)

    if (latestRun._tag === "Some" && isControlledRunStatus(latestRun.value.status)) {
      return {
        agentRunId: latestRun.value.id,
        status: latestRun.value.status,
      } satisfies ExecuteAgentRunResult
    }

    return yield* failLoadedAgentRunEffect(agents, context, run, cause)
  })
}

function recordCompletedSystemStepEffect(
  agents: AgentsService,
  context: AgentOrganizationContext,
  input: {
    readonly agentRunId: string
    readonly metadataJson: Record<string, string>
    readonly summary: string
    readonly title: string
  }
) {
  return Effect.gen(function* () {
    const sequence = yield* agents.getNextAgentRunStepSequenceEffect(context, {
      agentRunId: input.agentRunId,
    })

    return yield* agents.recordAgentStepEffect(context, {
      agentRunId: input.agentRunId,
      kind: "system",
      metadataJson: input.metadataJson,
      sequence,
      status: "completed",
      summary: input.summary,
      title: input.title,
    })
  })
}

function recordFailedSystemStepEffect(
  agents: AgentsService,
  context: AgentOrganizationContext,
  input: {
    readonly agentRunId: string
    readonly errorMessage: string
    readonly metadataJson: Record<string, string>
    readonly title: string
  }
) {
  return Effect.gen(function* () {
    const sequence = yield* agents.getNextAgentRunStepSequenceEffect(context, {
      agentRunId: input.agentRunId,
    })

    return yield* agents.recordAgentStepEffect(context, {
      agentRunId: input.agentRunId,
      errorCode: "AGENT_RUNTIME_EXECUTION_FAILED",
      errorMessage: input.errorMessage,
      kind: "system",
      metadataJson: input.metadataJson,
      sequence,
      status: "failed",
      title: input.title,
    })
  })
}

function createSafeRuntimeErrorMessage(cause: unknown): string {
  if (cause instanceof AgentRuntimeConfigurationError) {
    return cause.message
  }

  if (cause instanceof AgentRuntimeControlError) {
    return cause.message
  }

  return "AI SDK runtime execution failed."
}

class AgentRuntimeConfigurationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "AgentRuntimeConfigurationError"
  }
}

class AgentRuntimeControlError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "AgentRuntimeControlError"
  }
}
