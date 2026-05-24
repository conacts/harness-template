import {
  createAgentRuntimeProductToolDefinitionMap,
  createAgentRuntimeProductToolsService,
} from "@repo/agent-runtime-tools"
import {
  createAgentsService,
  type AgentOrganizationContext,
  type AgentsService,
} from "@repo/agents"
import { createMemoryAgentsRepository } from "@repo/agents/testing"
import type { AgentWorkflowRuntimeContext, createAgentWorkflowCallbacks } from "@repo/agents/sdk"
import { createAiService } from "@repo/ai"
import { createMemoryAiGenerationRepository } from "@repo/ai/testing"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { createWorkspacesService } from "@repo/workspaces"
import { buildWorkspaceRecord, createInMemoryWorkspaceRepository } from "@repo/workspaces/testing"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import type { FlueApiEnv } from "../env.js"
import {
  executeAgentRunEffect,
  type ExecuteAgentRuntimeWorkflowInput,
} from "./agent-run-executor.js"

const testDate = new Date("2026-05-24T12:00:00.000Z")

const testContext = {
  actor: {
    id: "key_123",
    type: "api_key",
  },
  correlationId: "corr_123",
  organizationId: "org_123",
  requestId: "req_123",
} satisfies AgentOrganizationContext

const testEnv = {
  AGENT_RUNTIME_SERVICE_TOKEN: "x".repeat(32),
  AI_GATEWAY_MODEL_PROFILES: {},
  AI_MODE: "fake",
  AI_MODEL_PROFILE: "default",
  DATABASE_URL: "postgres://user:password@127.0.0.1:5432/ai_test",
} satisfies FlueApiEnv

describe("AI SDK agent run executor", () => {
  it("executes an existing run through the SDK adapter and durable tool ledger", async () => {
    const { agentRepository, aiRepository, dependencies, service } = createTestService()

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const started = yield* service.startAgentRunEffect(testContext, {
          allowedToolIds: ["workspaces.get"],
          modelProfile: "fast",
          objective: "Read the Control Plane workspace.",
          origin: "api",
          permissions: ["workspace:read"],
        })
        const execution = yield* executeAgentRunEffect(dependencies, {
          agentRunId: started.run.id,
          correlationId: started.run.correlationId,
          organizationId: started.run.organizationId,
          requestId: started.run.requestId,
          workspaceId: started.run.workspaceId,
        })
        const completed = yield* service.getAgentRunEffect(testContext, {
          agentRunId: started.run.id,
        })

        return {
          completed,
          execution,
        }
      })
    )

    expect(result.execution).toEqual({
      agentRunId: "agent_run_1",
      status: "completed",
    })
    expect(result.completed).toMatchObject({
      completedAt: testDate,
      id: "agent_run_1",
      status: "completed",
    })

    const steps = [...agentRepository.listSteps()].sort(
      (left, right) => left.sequence - right.sequence
    )
    const invocations = agentRepository.listToolInvocations()
    const generations = aiRepository.listGenerations()

    expect(steps.map((step) => step.title)).toEqual([
      "runtime accepted",
      "Model step 1 started",
      "Tool workspaces_get started",
      "Tool workspaces_get completed",
      "Model step 1 completed",
    ])
    expect(invocations).toHaveLength(1)
    expect(invocations[0]).toMatchObject({
      status: "completed",
      toolCallId: "tool_call_workspace_1",
      toolId: "workspaces.get",
      toolName: "workspaces_get",
    })
    expect(invocations[0]?.inputHash).toMatch(/^sha256:/)
    expect(invocations[0]?.outputHash).toMatch(/^sha256:/)
    expect(generations).toHaveLength(1)
    expect(generations[0]).toMatchObject({
      id: "ai_gen_1",
      model: "test/model",
      modelProfile: "fast",
      operationKind: "generate_text",
      organizationId: "org_123",
      provider: "vercel-ai-gateway",
      status: "completed",
    })
    expect(generations[0]?.redactedInputJson).toMatchObject({
      agentRunId: "agent_run_1",
      messageCount: 1,
      runtime: "apps/ai",
      stepNumber: 0,
    })
    expect(generations[0]?.redactedOutputJson).toMatchObject({
      agentRunId: "agent_run_1",
      outputKind: "text",
      outputLength: 0,
      runtime: "apps/ai",
      stepNumber: 0,
    })
    expect(
      steps.filter((step) => step.kind !== "system").map((step) => step.aiGenerationId)
    ).toEqual(["ai_gen_1", "ai_gen_1", "ai_gen_1", "ai_gen_1"])
    expect(invocations[0]?.aiGenerationId).toBe("ai_gen_1")
  })

  it("marks the durable run and pending generation failed when model execution fails", async () => {
    const { agentRepository, aiRepository, dependencies, service } = createTestService({
      executeWorkflowEffect: executeFailingModelWorkflowEffect,
    })

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const started = yield* service.startAgentRunEffect(testContext, {
          modelProfile: "fast",
          objective: "Trigger a model failure.",
          origin: "api",
        })
        const execution = yield* executeAgentRunEffect(dependencies, {
          agentRunId: started.run.id,
          organizationId: started.run.organizationId,
        })
        const failed = yield* service.getAgentRunEffect(testContext, {
          agentRunId: started.run.id,
        })

        return {
          execution,
          failed,
        }
      })
    )

    expect(result.execution).toEqual({
      agentRunId: "agent_run_1",
      status: "failed",
    })
    expect(result.failed).toMatchObject({
      errorCode: "AGENT_RUNTIME_EXECUTION_FAILED",
      errorMessage: "AI SDK runtime execution failed.",
      failedAt: testDate,
      status: "failed",
    })
    expect(agentRepository.listSteps().map((step) => step.title)).toEqual([
      "runtime accepted",
      "Model step 1 started",
      "runtime failed",
    ])
    expect(aiRepository.listGenerations()).toHaveLength(1)
    expect(aiRepository.listGenerations()[0]).toMatchObject({
      errorCode: "AiProviderError",
      errorMessage: "AI provider operation failed: vercel-ai-gateway.externalGeneration.",
      id: "ai_gen_1",
      status: "failed",
    })
  })

  it("waits for tool approval and resumes the SDK workflow before completing", async () => {
    const approvalWorkflow = createApprovalResumeWorkflow()
    const { agentRepository, dependencies, service } = createTestService({
      approvalPollIntervalMs: 1,
      createExecuteWorkflowEffect: ({ service }) => approvalWorkflow.execute(service),
    })

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const started = yield* service.startAgentRunEffect(testContext, {
          allowedToolIds: ["workspaces.get"],
          modelProfile: "fast",
          objective: "Read a workspace after approval.",
          origin: "api",
          permissions: ["workspace:read"],
        })
        const execution = yield* executeAgentRunEffect(dependencies, {
          agentRunId: started.run.id,
          organizationId: started.run.organizationId,
        })
        const completed = yield* service.getAgentRunEffect(testContext, {
          agentRunId: started.run.id,
        })

        return {
          completed,
          execution,
        }
      })
    )

    expect(result.execution).toEqual({
      agentRunId: "agent_run_1",
      status: "completed",
    })
    expect(result.completed.status).toBe("completed")
    expect(approvalWorkflow.calls()).toBe(2)
    expect(approvalWorkflow.sawApprovalResponse()).toBe(true)

    const invocations = agentRepository.listToolInvocations()

    expect(invocations).toHaveLength(1)
    expect(invocations[0]).toMatchObject({
      approvalRequired: true,
      status: "completed",
      toolCallId: "tool_call_approval_1",
    })
  })

  it("stops waiting approval work when the durable run is canceled", async () => {
    const cancelWorkflow = createCancelWhileWaitingWorkflow()
    const { dependencies, service } = createTestService({
      approvalPollIntervalMs: 1,
      createExecuteWorkflowEffect: ({ service }) => cancelWorkflow.execute(service),
    })

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const started = yield* service.startAgentRunEffect(testContext, {
          allowedToolIds: ["workspaces.get"],
          modelProfile: "fast",
          objective: "Wait for approval and then cancel.",
          origin: "api",
          permissions: ["workspace:read"],
        })
        const execution = yield* executeAgentRunEffect(dependencies, {
          agentRunId: started.run.id,
          organizationId: started.run.organizationId,
        })
        const canceled = yield* service.getAgentRunEffect(testContext, {
          agentRunId: started.run.id,
        })

        return {
          canceled,
          execution,
        }
      })
    )

    expect(result.execution).toEqual({
      agentRunId: "agent_run_1",
      status: "canceled",
    })
    expect(result.canceled).toMatchObject({
      errorCode: "user_canceled",
      status: "canceled",
    })
    expect(cancelWorkflow.calls()).toBe(1)
  })
})

function createTestService(
  overrides: {
    readonly approvalPollIntervalMs?: number
    readonly createExecuteWorkflowEffect?: (input: {
      readonly service: AgentsService
    }) => (input: ExecuteAgentRuntimeWorkflowInput) => Effect.Effect<unknown, unknown>
    readonly executeWorkflowEffect?: (
      input: ExecuteAgentRuntimeWorkflowInput
    ) => Effect.Effect<unknown, unknown>
  } = {}
) {
  const agentRepository = createMemoryAgentsRepository({
    now: () => testDate,
  })
  const aiRepository = createMemoryAiGenerationRepository({
    now: () => testDate,
  })
  const auditRepository = createMemoryAuditEventRepository({
    now: () => testDate,
  })
  const audit = createAuditService({
    createId: createSequenceIdFactory("audit"),
    getRepository: () => auditRepository,
    now: () => testDate,
  })
  const workspaceRepository = createInMemoryWorkspaceRepository([
    buildWorkspaceRecord({
      id: "workspace_123",
      organizationId: testContext.organizationId,
    }),
  ])
  const workspaces = createWorkspacesService({
    audit,
    getRepository: () => workspaceRepository.repository,
  })
  const toolServices = {
    workspaces,
  }
  const service = createAgentsService({
    audit,
    createApprovalRequestId: createSequenceIdFactory("agent_approval"),
    createPermissionSnapshotId: createSequenceIdFactory("agent_perm"),
    createRunId: createSequenceIdFactory("agent_run"),
    createStepId: createSequenceIdFactory("agent_step"),
    createToolInvocationId: createSequenceIdFactory("agent_tool"),
    getRepository: () => agentRepository,
    now: () => testDate,
    tools: createAgentRuntimeProductToolsService({
      packageName: "test-ai",
      services: toolServices,
    }),
  })
  const executeWorkflowEffect =
    overrides.createExecuteWorkflowEffect?.({ service }) ??
    overrides.executeWorkflowEffect ??
    executeTestWorkflowEffect
  const ai = createAiService({
    aiEnv: testEnv,
    audit,
    createGenerationId: createSequenceIdFactory("ai_gen"),
    getRepository: () => aiRepository,
    now: () => testDate,
  })

  return {
    agentRepository,
    aiRepository,
    dependencies: {
      ai,
      agents: service,
      approvalPollIntervalMs: overrides.approvalPollIntervalMs,
      env: testEnv,
      executeWorkflowEffect,
      resolveModelEffect: () => Effect.succeed("test/model"),
      toolDefinitions: createAgentRuntimeProductToolDefinitionMap({
        services: toolServices,
      }),
    },
    service,
  }
}

const executeTestWorkflowEffect = Effect.fn("ai.test.executeWorkflow")(function* (
  input: ExecuteAgentRuntimeWorkflowInput
) {
  const tool = input.tools.workspaces_get
  const execute = tool?.execute
  const toolContext = input.toolsContext.workspaces_get

  if (!tool || !execute || !toolContext) {
    throw new Error("Expected the workspaces_get AI SDK tool to be available.")
  }

  yield* Effect.promise(() =>
    Promise.resolve(
      input.callbacks.experimental_onStepStart({
        messages: input.messages,
        model: "test/model",
        runtimeContext: input.runtimeContext,
        stepNumber: 0,
        steps: [],
        toolsContext: input.toolsContext,
      })
    )
  )
  yield* Effect.promise(() =>
    Promise.resolve(
      input.callbacks.onToolExecutionStart({
        messages: input.messages,
        stepNumber: 0,
        toolCall: {
          input: { workspaceId: "workspace_123" },
          toolCallId: "tool_call_workspace_1",
          toolName: "workspaces_get",
          type: "tool-call",
        },
        toolContext: toolContext as never,
      })
    )
  )

  const output = yield* Effect.promise(() =>
    Promise.resolve(
      execute(
        { workspaceId: "workspace_123" },
        {
          context: toolContext,
          messages: input.messages,
          toolCallId: "tool_call_workspace_1",
        }
      )
    )
  )

  yield* Effect.promise(() =>
    Promise.resolve(
      input.callbacks.onToolExecutionEnd({
        durationMs: 12,
        messages: input.messages,
        output,
        stepNumber: 0,
        success: true,
        toolCall: {
          input: { workspaceId: "workspace_123" },
          toolCallId: "tool_call_workspace_1",
          toolName: "workspaces_get",
          type: "tool-call",
        },
        toolContext: toolContext as never,
      })
    )
  )
  yield* Effect.promise(() =>
    Promise.resolve(input.callbacks.onStepFinish(createStepFinishEvent(input.runtimeContext)))
  )
})

const executeFailingModelWorkflowEffect = Effect.fn("ai.test.executeFailingModelWorkflow")(
  function* (input: ExecuteAgentRuntimeWorkflowInput) {
    const error = new Error("provider failed")

    yield* Effect.promise(() =>
      Promise.resolve(
        input.callbacks.experimental_onStepStart({
          messages: input.messages,
          model: "test/model",
          runtimeContext: input.runtimeContext,
          stepNumber: 0,
          steps: [],
          toolsContext: input.toolsContext,
        })
      )
    )
    yield* Effect.promise(() => Promise.resolve(input.callbacks.onError({ error })))

    return yield* Effect.fail(error)
  }
)

function createApprovalResumeWorkflow() {
  let calls = 0
  let sawApprovalResponseMessage = false

  return {
    calls: () => calls,
    execute: (service: AgentsService) =>
      Effect.fn("ai.test.executeApprovalResumeWorkflow")(function* (
        input: ExecuteAgentRuntimeWorkflowInput
      ) {
        calls += 1

        if (calls === 1) {
          const requested = yield* service.requestAgentToolApprovalEffect(testContext, {
            agentRunId: input.runtimeContext.agentRunId,
            input: { workspaceId: "workspace_123" },
            reason: "Workspace read requires approval.",
            toolCallId: "tool_call_approval_1",
            toolId: "workspaces.get",
            toolName: "workspaces_get",
          })

          setTimeout(() => {
            void Effect.runPromise(
              service.resolveAgentApprovalEffect(testContext, {
                approvalRequestId: requested.approval.id,
                status: "approved",
              })
            ).catch(() => undefined)
          }, 0)

          return createPausedApprovalWorkflowResult(input)
        }

        sawApprovalResponseMessage = input.messages.some(
          (message) =>
            message.role === "tool" &&
            Array.isArray(message.content) &&
            message.content.some(
              (part) =>
                typeof part === "object" &&
                part !== null &&
                "type" in part &&
                part.type === "tool-approval-response"
            )
        )

        yield* executeApprovedWorkspaceToolEffect(input)
      }),
    sawApprovalResponse: () => sawApprovalResponseMessage,
  }
}

function createCancelWhileWaitingWorkflow() {
  let calls = 0

  return {
    calls: () => calls,
    execute: (service: AgentsService) =>
      Effect.fn("ai.test.executeCancelWhileWaitingWorkflow")(function* (
        input: ExecuteAgentRuntimeWorkflowInput
      ) {
        calls += 1

        yield* service.requestAgentToolApprovalEffect(testContext, {
          agentRunId: input.runtimeContext.agentRunId,
          input: { workspaceId: "workspace_123" },
          reason: "Workspace read requires approval.",
          toolCallId: "tool_call_approval_1",
          toolId: "workspaces.get",
          toolName: "workspaces_get",
        })

        setTimeout(() => {
          void Effect.runPromise(
            service.cancelAgentRunEffect(testContext, {
              agentRunId: input.runtimeContext.agentRunId,
              errorCode: "user_canceled",
              errorMessage: "The user canceled the run.",
            })
          ).catch(() => undefined)
        }, 0)

        return createPausedApprovalWorkflowResult(input)
      }),
  }
}

function createPausedApprovalWorkflowResult(input: ExecuteAgentRuntimeWorkflowInput) {
  return {
    messages: [
      ...input.messages,
      {
        content: [
          {
            input: { workspaceId: "workspace_123" },
            toolCallId: "tool_call_approval_1",
            toolName: "workspaces_get",
            type: "tool-call",
          },
        ],
        role: "assistant",
      },
    ],
    output: undefined,
    steps: [],
    toolCalls: [
      {
        input: { workspaceId: "workspace_123" },
        toolCallId: "tool_call_approval_1",
        toolName: "workspaces_get",
        type: "tool-call",
      },
    ],
    toolResults: [],
  }
}

const executeApprovedWorkspaceToolEffect = Effect.fn("ai.test.executeApprovedWorkspaceTool")(
  function* (input: ExecuteAgentRuntimeWorkflowInput) {
    const tool = input.tools.workspaces_get
    const execute = tool?.execute
    const toolContext = input.toolsContext.workspaces_get

    if (!tool || !execute || !toolContext) {
      throw new Error("Expected the workspaces_get AI SDK tool to be available.")
    }

    yield* Effect.promise(() =>
      Promise.resolve(
        input.callbacks.onToolExecutionStart({
          messages: input.messages,
          stepNumber: 0,
          toolCall: {
            input: { workspaceId: "workspace_123" },
            toolCallId: "tool_call_approval_1",
            toolName: "workspaces_get",
            type: "tool-call",
          },
          toolContext: toolContext as never,
        })
      )
    )

    const output = yield* Effect.promise(() =>
      Promise.resolve(
        execute(
          { workspaceId: "workspace_123" },
          {
            context: toolContext,
            messages: input.messages,
            toolCallId: "tool_call_approval_1",
          }
        )
      )
    )

    yield* Effect.promise(() =>
      Promise.resolve(
        input.callbacks.onToolExecutionEnd({
          durationMs: 12,
          messages: input.messages,
          output,
          stepNumber: 0,
          success: true,
          toolCall: {
            input: { workspaceId: "workspace_123" },
            toolCallId: "tool_call_approval_1",
            toolName: "workspaces_get",
            type: "tool-call",
          },
          toolContext: toolContext as never,
        })
      )
    )
  }
)

function createStepFinishEvent(
  runtimeContext: AgentWorkflowRuntimeContext
): Parameters<ReturnType<typeof createAgentWorkflowCallbacks>["onStepFinish"]>[0] {
  return {
    callId: "call_1",
    content: [],
    dynamicToolCalls: [],
    dynamicToolResults: [],
    files: [],
    finishReason: "stop",
    model: {
      modelId: "test-model",
      provider: "test",
    },
    performance: {
      effectiveOutputTokensPerSecond: 0,
      effectiveTotalTokensPerSecond: 0,
      inputTokensPerSecond: undefined,
      outputTokensPerSecond: undefined,
      responseTimeMs: 0,
      stepTimeMs: 0,
      timeToFirstOutputTokenMs: undefined,
      toolExecutionMs: {},
    },
    providerMetadata: undefined,
    rawFinishReason: undefined,
    reasoning: [],
    reasoningText: undefined,
    request: {
      messages: [],
    },
    response: {
      id: "response_1",
      messages: [],
      modelId: "test-model",
      timestamp: testDate,
    },
    runtimeContext,
    sources: [],
    staticToolCalls: [],
    staticToolResults: [],
    stepNumber: 0,
    text: "",
    toolCalls: [],
    toolResults: [],
    toolsContext: {},
    usage: {
      inputTokenDetails: {
        cacheReadTokens: undefined,
        cacheWriteTokens: undefined,
        noCacheTokens: undefined,
      },
      inputTokens: 0,
      outputTokenDetails: {
        reasoningTokens: undefined,
        textTokens: 0,
      },
      outputTokens: 0,
      totalTokens: 0,
    },
    warnings: undefined,
  }
}

function createSequenceIdFactory(prefix: string): () => string {
  let sequence = 0

  return () => {
    sequence += 1

    return `${prefix}_${sequence}`
  }
}
