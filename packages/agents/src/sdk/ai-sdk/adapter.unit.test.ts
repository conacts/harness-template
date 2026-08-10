import { assert, describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { z } from "zod/v4"

import { AccessDeniedError, type AccessPermissionGrant } from "@repo/access"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import {
  createRegisteredTool,
  createToolsService,
  defineTool,
  type ToolDefinition,
} from "@repo/tools"

import type { AgentOrganizationContext } from "../../agents.js"
import { AgentsSdkAdapterError } from "../../errors.js"
import { createAgentsService } from "../../service.js"
import { createMemoryAgentsRepository } from "../../testing/repository.js"
import {
  createAgentAiSdkTool,
  createAgentAiSdkToolApproval,
  createAgentToolApprovalId,
  createAgentToolApprovalResponseMessage,
  createAgentToolExecutionContext,
  createAgentToolsContext,
  createAgentWorkflowCallbacks,
  createAgentWorkflowAgent,
  createAgentWorkflowRuntimeContext,
  toAgentModelMessages,
} from "./index.js"

const testContext = {
  actor: {
    id: "user_1",
    type: "user",
  },
  authorization: {
    actor: {
      organizationId: "org_1",
      type: "user",
      userId: "user_1",
      workspaceId: "workspace_1",
    },
    permissionGrants: createTestPermissionGrants(),
  },
  correlationId: "corr_1",
  organizationId: "org_1",
  requestId: "req_1",
  workspaceId: "workspace_1",
} satisfies AgentOrganizationContext

class TestToolDomainError extends Schema.TaggedErrorClass<TestToolDomainError>()(
  "TestToolDomainError",
  {
    message: Schema.String,
  }
) {
  constructor() {
    super({ message: "The test tool failed." })
  }
}

describe("AI SDK v7 agents adapter", () => {
  it.effect("builds serializable runtime and per-tool contexts", () =>
    Effect.gen(function* () {
      const { permissionSnapshot, run } = yield* createStartedRunEffect(createWeatherTool())
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const toolsContext = createAgentToolsContext({
        runtimeContext,
        tools: [{ id: "weather.lookup", toolName: "weather_lookup" }],
      })
      const toolContext = toolsContext.weather_lookup

      assert.ok(toolContext)
      assert.deepStrictEqual(JSON.parse(JSON.stringify(runtimeContext)), runtimeContext)
      assert.strictEqual(runtimeContext.agentRunId, run.id)
      assert.strictEqual(runtimeContext.chatId, null)
      assert.strictEqual(toolContext.toolId, "weather.lookup")
      assert.deepStrictEqual(createAgentToolExecutionContext(toolContext), {
        actor: {
          id: run.id,
          type: "agent",
        },
        agentRunId: run.id,
        authorization: runtimeContext.authorization,
        chatId: null,
        correlationId: "corr_1",
        messageId: null,
        organizationId: "org_1",
        requestId: "req_1",
        workspaceId: "workspace_1",
        workflowRunId: null,
      })
    })
  )

  it("converts durable transcript messages into AI SDK model messages", () => {
    assert.deepStrictEqual(
      toAgentModelMessages([
        {
          content: "You are concise.",
          role: "system",
        },
        {
          content: "What is the weather?",
          role: "user",
        },
      ]),
      [
        {
          content: "You are concise.",
          role: "system",
        },
        {
          content: "What is the weather?",
          role: "user",
        },
      ]
    )
  })

  it.effect("executes Effect-backed tools and records completed invocations", () =>
    Effect.gen(function* () {
      const definition = createWeatherTool()
      const { permissionSnapshot, repository, run, service } =
        yield* createStartedRunEffect(definition)
      const aiTool = createAgentAiSdkTool(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const execute = aiTool.execute

      assert.ok(execute)

      const output = yield* Effect.promise(() =>
        Promise.resolve(
          execute(
            { city: "Chicago" },
            {
              context: {
                ...runtimeContext,
                toolId: "weather.lookup",
                toolName: "weather_lookup",
              },
              messages: [],
              toolCallId: "tool_call_1",
            }
          )
        )
      )
      const invocations = repository.listToolInvocations()

      assert.deepStrictEqual(output, {
        city: "Chicago",
        forecast: "sunny",
      })
      assert.strictEqual(invocations.length, 1)
      assert.strictEqual(invocations[0]?.status, "completed")
      assert.strictEqual(invocations[0]?.toolCallId, "tool_call_1")
      assert.strictEqual(invocations[0]?.toolName, "weather_lookup")
      assert.match(invocations[0]?.inputHash ?? "", /^sha256:/)
      assert.match(invocations[0]?.outputHash ?? "", /^sha256:/)
    })
  )

  it.effect("preflights tool policy before executing product side effects", () =>
    Effect.gen(function* () {
      let executeCalled = false
      const allowedTool = createWeatherTool()
      const disallowedTool = defineTool({
        id: "billing.charge",
        inputSchema: z.object({ amount: z.number() }),
        outputSchema: z.object({ charged: z.boolean() }),
        requiredPermissions: [{ permissions: ["charge"], resource: "billing" }],
        toolName: "billing_charge",
        executeEffect: () => {
          executeCalled = true

          return Effect.succeed({
            charged: true,
          })
        },
      })
      const repository = createMemoryAgentsRepository()
      const audit = createAuditService({
        getRepository: () => createMemoryAuditEventRepository(),
      })
      const service = createAgentsService({
        audit,
        getRepository: () => repository,
        persistenceMode: "direct",
        tools: createToolsService({
          tools: [createRegisteredTool(allowedTool), createRegisteredTool(disallowedTool)],
        }),
      })
      const { permissionSnapshot, run } = yield* service.startAgentRunEffect(testContext, {
        allowedToolIds: [allowedTool.id],
        modelProfile: "fast",
        objective: "Answer the weather question.",
        origin: "chat",
        permissions: createAgentRuntimePermissionKeys(disallowedTool),
      })
      const aiTool = createAgentAiSdkTool(disallowedTool, {
        agents: service,
        context: testContext,
        run,
      })
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const execute = aiTool.execute

      assert.ok(execute)

      const error = yield* Effect.flip(
        Effect.tryPromise({
          try: () =>
            Promise.resolve(
              execute(
                { amount: 100 },
                {
                  context: {
                    ...runtimeContext,
                    toolId: "billing.charge",
                    toolName: "billing_charge",
                  },
                  messages: [],
                  toolCallId: "tool_call_disallowed",
                }
              )
            ),
          catch: (cause) => cause,
        })
      )

      assert.instanceOf(error, AgentsSdkAdapterError)
      assert.strictEqual(executeCalled, false)
      assert.strictEqual(repository.listToolInvocations().length, 0)
    })
  )

  it.effect("records failed tool invocations before surfacing adapter errors", () =>
    Effect.gen(function* () {
      const definition = defineTool({
        id: "weather.lookup",
        inputSchema: z.object({ city: z.string() }),
        outputSchema: z.object({ city: z.string(), forecast: z.string() }),
        requiredPermissions: [{ permissions: ["read"], resource: "weather" }],
        executeEffect: () => Effect.fail(new TestToolDomainError()),
      })
      const { permissionSnapshot, repository, run, service } =
        yield* createStartedRunEffect(definition)
      const aiTool = createAgentAiSdkTool(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const execute = aiTool.execute

      assert.ok(execute)

      const error = yield* Effect.flip(
        Effect.tryPromise({
          try: () =>
            Promise.resolve(
              execute(
                { city: "Chicago" },
                {
                  context: {
                    ...runtimeContext,
                    toolId: "weather.lookup",
                    toolName: "weather_lookup",
                  },
                  messages: [],
                  toolCallId: "tool_call_1",
                }
              )
            ),
          catch: (cause) => cause,
        })
      )
      const invocations = repository.listToolInvocations()

      assert.instanceOf(error, AgentsSdkAdapterError)
      assert.strictEqual(invocations.length, 1)
      assert.strictEqual(invocations[0]?.status, "failed")
      assert.strictEqual(invocations[0]?.toolCallId, "tool_call_1")
      assert.match(invocations[0]?.errorMessage ?? "", /test tool failed/i)
    })
  )

  it.effect("records approval requests from the AI SDK approval policy before pausing", () =>
    Effect.gen(function* () {
      const definition = createDynamicBillingTool()
      const { permissionSnapshot, repository, run, service } =
        yield* createStartedRunEffect(definition)
      const approval = createAgentAiSdkToolApproval(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const approvalRequired = yield* Effect.promise(() =>
        Promise.resolve(
          approval(
            { amount: 100 },
            {
              context: {
                ...runtimeContext,
                toolId: "billing.charge",
                toolName: "billing_charge",
              },
              messages: [],
              toolCallId: "tool_call_approval_1",
            }
          )
        )
      )
      const invocations = repository.listToolInvocations()
      const approvals = repository.listApprovalRequests()

      assert.strictEqual(approvalRequired, true)
      assert.strictEqual(invocations.length, 1)
      assert.strictEqual(invocations[0]?.status, "waiting_for_approval")
      assert.strictEqual(invocations[0]?.toolCallId, "tool_call_approval_1")
      assert.match(invocations[0]?.inputHash ?? "", /^sha256:prepared-input-v1:/)
      assert.strictEqual(approvals.length, 1)
      assert.strictEqual(approvals[0]?.toolInvocationId, invocations[0]?.id)
      assert.deepStrictEqual(approvals[0]?.metadataJson, {
        aiSdkApprovalId: "approval-tool_call_approval_1",
        toolCallId: "tool_call_approval_1",
        toolId: "billing.charge",
        toolName: "billing_charge",
      })
    })
  )

  it.effect("reuses the registry-owned AI SDK no-approval decision during execution", () =>
    Effect.gen(function* () {
      let policyEvaluationCount = 0
      const definition = defineTool({
        id: "weather.lookup",
        inputSchema: z.object({ city: z.string() }),
        needsApproval: () => {
          policyEvaluationCount += 1
          return policyEvaluationCount > 1
        },
        outputSchema: z.object({ city: z.string(), forecast: z.string() }),
        requiredPermissions: [{ permissions: ["read"], resource: "weather" }],
        executeEffect: ({ input }) =>
          Effect.succeed({
            city: input.city,
            forecast: "sunny",
          }),
      })
      const { permissionSnapshot, repository, run, service } =
        yield* createStartedRunEffect(definition)
      const aiTool = createAgentAiSdkTool(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const approval = createAgentAiSdkToolApproval(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const toolContext = {
        ...runtimeContext,
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      }
      const execute = aiTool.execute

      assert.ok(execute)

      const approvalRequired = yield* Effect.promise(() =>
        Promise.resolve(
          approval(
            { city: "Chicago" },
            {
              context: toolContext,
              messages: [],
              toolCallId: "tool_call_dynamic_no_approval",
            }
          )
        )
      )
      const pendingInvocation = repository.listToolInvocations()[0]

      assert.isFalse(approvalRequired)
      assert.strictEqual(pendingInvocation?.approvalRequired, false)
      assert.strictEqual(pendingInvocation?.status, "pending")

      const output = yield* Effect.promise(() =>
        Promise.resolve(
          execute(
            { city: "Chicago" },
            {
              context: toolContext,
              messages: [],
              toolCallId: "tool_call_dynamic_no_approval",
            }
          )
        )
      )
      const invocations = repository.listToolInvocations()

      assert.deepStrictEqual(output, {
        city: "Chicago",
        forecast: "sunny",
      })
      assert.strictEqual(policyEvaluationCount, 1)
      assert.strictEqual(invocations.length, 1)
      assert.strictEqual(invocations[0]?.status, "completed")
    })
  )

  it.effect("binds an AI SDK dynamic approval decision to the prepared input", () =>
    Effect.gen(function* () {
      let executionCount = 0
      let transformCount = 0
      const definition = defineTool({
        id: "weather.prepared-input",
        inputSchema: z.object({ city: z.string() }).transform(({ city }) => {
          transformCount += 1
          return { city: `${city}:${transformCount}` }
        }),
        needsApproval: () => false,
        outputSchema: z.object({ city: z.string(), forecast: z.string() }),
        requiredPermissions: [{ permissions: ["read"], resource: "weather" }],
        executeEffect: ({ input }) => {
          executionCount += 1

          return Effect.succeed({
            city: input.city,
            forecast: "sunny",
          })
        },
      })
      const { permissionSnapshot, repository, run, service } =
        yield* createStartedRunEffect(definition)
      const aiTool = createAgentAiSdkTool(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const approval = createAgentAiSdkToolApproval(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const toolContext = {
        ...runtimeContext,
        toolId: definition.id,
        toolName: definition.toolName,
      }
      const execute = aiTool.execute

      assert.ok(execute)

      const approvalRequired = yield* Effect.promise(() =>
        Promise.resolve(
          approval(
            { city: "Chicago" },
            {
              context: toolContext,
              messages: [],
              toolCallId: "tool_call_prepared_input_binding",
            }
          )
        )
      )
      const error = yield* Effect.flip(
        Effect.tryPromise({
          try: () =>
            Promise.resolve(
              execute(
                { city: "Chicago" },
                {
                  context: toolContext,
                  messages: [],
                  toolCallId: "tool_call_prepared_input_binding",
                }
              )
            ),
          catch: (cause) => cause,
        })
      )
      const invocation = repository.listToolInvocations()[0]

      assert.isFalse(approvalRequired)
      assert.instanceOf(error, AgentsSdkAdapterError)
      assert.strictEqual(transformCount, 2)
      assert.strictEqual(executionCount, 0)
      assert.strictEqual(invocation?.status, "pending")
      assert.match(invocation?.inputHash ?? "", /^sha256:prepared-input-v1:/)
    })
  )

  it.effect("resumes approved AI SDK tool executions against existing tool calls", () =>
    Effect.gen(function* () {
      const definition = createBillingTool()
      const { permissionSnapshot, repository, run, service } =
        yield* createStartedRunEffect(definition)
      const aiTool = createAgentAiSdkTool(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const toolContext = {
        ...runtimeContext,
        toolId: "billing.charge",
        toolName: "billing_charge",
      }
      const approvalPolicy = createAgentAiSdkToolApproval(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const callbacks = createAgentWorkflowCallbacks<{ readonly billing_charge: typeof aiTool }>({
        agents: service,
      })
      const execute = aiTool.execute

      assert.ok(execute)

      yield* Effect.promise(() =>
        Promise.resolve(
          approvalPolicy(
            { amount: 100 },
            {
              context: toolContext,
              messages: [],
              toolCallId: "tool_call_approval_1",
            }
          )
        )
      )

      const approval = repository.listApprovalRequests()[0]

      assert.ok(approval)

      yield* service.resolveAgentApprovalEffect(testContext, {
        approvalRequestId: approval.id,
        status: "approved",
      })

      yield* Effect.promise(() =>
        Promise.resolve(
          callbacks.onToolExecutionStart({
            messages: [],
            stepNumber: 0,
            toolCall: {
              input: { amount: 100 },
              toolCallId: "tool_call_approval_1",
              toolName: "billing_charge",
              type: "tool-call",
            },
            toolContext,
          })
        )
      )

      assert.strictEqual(repository.listToolInvocations()[0]?.status, "pending")

      const output = yield* Effect.promise(() =>
        Promise.resolve(
          execute(
            { amount: 100 },
            {
              context: toolContext,
              messages: [],
              toolCallId: "tool_call_approval_1",
            }
          )
        )
      )

      yield* Effect.promise(() =>
        Promise.resolve(
          callbacks.onToolExecutionEnd({
            durationMs: 12,
            messages: [],
            output,
            stepNumber: 0,
            success: true,
            toolCall: {
              input: { amount: 100 },
              toolCallId: "tool_call_approval_1",
              toolName: "billing_charge",
              type: "tool-call",
            },
            toolContext,
          })
        )
      )
      const invocations = repository.listToolInvocations()

      assert.deepStrictEqual(output, {
        charged: true,
      })
      assert.strictEqual(invocations.length, 1)
      assert.strictEqual(invocations[0]?.status, "completed")
      assert.strictEqual(invocations[0]?.toolCallId, "tool_call_approval_1")
    })
  )

  it("creates AI SDK approval response messages", () => {
    assert.strictEqual(createAgentToolApprovalId("tool_call_1"), "approval-tool_call_1")
    assert.deepStrictEqual(
      createAgentToolApprovalResponseMessage({
        approved: false,
        reason: "Needs review.",
        toolCallId: "tool_call_1",
      }),
      {
        content: [
          {
            approvalId: "approval-tool_call_1",
            approved: false,
            reason: "Needs review.",
            type: "tool-approval-response",
          },
        ],
        role: "tool",
      }
    )
  })

  it.effect("creates a WorkflowAgent without starting provider work", () =>
    Effect.gen(function* () {
      const definition = createWeatherTool()
      const { permissionSnapshot, run, service } = yield* createStartedRunEffect(definition)
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const aiTool = createAgentAiSdkTool(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const agent = createAgentWorkflowAgent({
        id: "weather-agent",
        instructions: "Answer weather questions.",
        model: "openai/gpt-5",
        runtimeContext,
        tools: {
          weather_lookup: aiTool,
        },
        toolsContext: {
          weather_lookup: {
            ...runtimeContext,
            toolId: "weather.lookup",
            toolName: "weather_lookup",
          },
        },
      })

      assert.strictEqual(agent.id, "weather-agent")
    })
  )

  it.effect("records step callbacks as append-only ledger events", () =>
    Effect.gen(function* () {
      const definition = createWeatherTool()
      const { permissionSnapshot, repository, run, service } =
        yield* createStartedRunEffect(definition)
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const callbacks = createAgentWorkflowCallbacks({
        agents: service,
      })

      yield* Effect.promise(() =>
        Promise.resolve(
          callbacks.experimental_onStepStart({
            messages: [],
            model: "openai/gpt-5",
            runtimeContext,
            stepNumber: 0,
            steps: [],
            toolsContext: {},
          } satisfies Parameters<typeof callbacks.experimental_onStepStart>[0])
        )
      )
      yield* Effect.promise(() =>
        Promise.resolve(callbacks.onStepEnd(createStepEndEvent(runtimeContext)))
      )
      const steps = [...repository.listSteps()].sort(
        (left, right) => left.sequence - right.sequence
      )

      assert.strictEqual(steps.length, 2)
      assert.strictEqual(steps[0]?.status, "running")
      assert.strictEqual(steps[0]?.sequence, 0)
      assert.strictEqual(steps[1]?.status, "completed")
      assert.strictEqual(steps[1]?.sequence, 1)
    })
  )

  it.effect("authorizes workflow callbacks with the delegated run snapshot", () =>
    Effect.gen(function* () {
      const definition = createWeatherTool()
      const repository = createMemoryAgentsRepository()
      const audit = createAuditService({
        getRepository: () => createMemoryAuditEventRepository(),
      })
      const service = createAgentsService({
        audit,
        getRepository: () => repository,
        persistenceMode: "direct",
        tools: createToolsService({
          tools: [createRegisteredTool(definition)],
        }),
      })
      const { permissionSnapshot, run } = yield* service.startAgentRunEffect(testContext, {
        allowedToolIds: [definition.id],
        modelProfile: "fast",
        objective: "Answer the weather question.",
        origin: "chat",
        permissions: createRequiredPermissionKeys(definition),
      })
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const callbacks = createAgentWorkflowCallbacks({
        agents: service,
      })

      const error = yield* Effect.flip(
        Effect.tryPromise({
          try: () => Promise.resolve(callbacks.onStepEnd(createStepEndEvent(runtimeContext))),
          catch: (cause) => cause,
        })
      )

      assert.instanceOf(error, AccessDeniedError)
      assert.strictEqual(error.actorType, "agent")
      assert.strictEqual(error.reasonCode, "agent_permission_denied")
      assert.strictEqual(repository.listSteps().length, 0)
    })
  )

  it.effect("continues workflow callback step sequences from the existing ledger", () =>
    Effect.gen(function* () {
      const definition = createWeatherTool()
      const { permissionSnapshot, repository, run, service } =
        yield* createStartedRunEffect(definition)
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const callbacks = createAgentWorkflowCallbacks({
        agents: service,
      })

      yield* service.recordAgentStepEffect(testContext, {
        agentRunId: run.id,
        kind: "system",
        sequence: 5,
        startedAt: new Date("2026-01-01T00:00:00.000Z"),
        status: "running",
        title: "Existing runtime step",
      })
      yield* Effect.promise(() =>
        Promise.resolve(
          callbacks.experimental_onStepStart({
            messages: [],
            model: "openai/gpt-5",
            runtimeContext,
            stepNumber: 1,
            steps: [],
            toolsContext: {},
          } satisfies Parameters<typeof callbacks.experimental_onStepStart>[0])
        )
      )

      const callbackStep = repository
        .listSteps()
        .find((step) => step.title === "Model step 2 started")

      assert.ok(callbackStep)
      assert.strictEqual(callbackStep.sequence, 6)
    })
  )

  it.effect("records tool callback steps around execution", () =>
    Effect.gen(function* () {
      const definition = createWeatherTool()
      const { permissionSnapshot, repository, run, service } =
        yield* createStartedRunEffect(definition)
      const runtimeContext = createAgentWorkflowRuntimeContext({
        context: testContext,
        permissionSnapshot,
        run,
      })
      const aiTool = createAgentAiSdkTool(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const toolContext = {
        ...runtimeContext,
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      }
      const callbacks = createAgentWorkflowCallbacks<{ readonly weather_lookup: typeof aiTool }>({
        agents: service,
      })
      const approvalPolicy = createAgentAiSdkToolApproval(definition, {
        agents: service,
        context: testContext,
        run,
      })
      const execute = aiTool.execute

      assert.ok(execute)

      const approvalRequired = yield* Effect.promise(() =>
        Promise.resolve(
          approvalPolicy(
            { city: "Chicago" },
            {
              context: toolContext,
              messages: [],
              toolCallId: "tool_call_1",
            }
          )
        )
      )

      assert.isFalse(approvalRequired)

      yield* Effect.promise(() =>
        Promise.resolve(
          callbacks.onToolExecutionStart({
            messages: [],
            stepNumber: 0,
            toolCall: {
              input: { city: "Chicago" },
              toolCallId: "tool_call_1",
              toolName: "weather_lookup",
              type: "tool-call",
            },
            toolContext,
          })
        )
      )
      const invocationAfterStart = repository.listToolInvocations()[0]

      assert.strictEqual(invocationAfterStart?.status, "pending")

      const output = yield* Effect.promise(() =>
        Promise.resolve(
          execute(
            { city: "Chicago" },
            {
              context: toolContext,
              messages: [],
              toolCallId: "tool_call_1",
            }
          )
        )
      )

      yield* Effect.promise(() =>
        Promise.resolve(
          callbacks.onToolExecutionEnd({
            durationMs: 12,
            messages: [],
            output,
            stepNumber: 0,
            success: true,
            toolCall: {
              input: { city: "Chicago" },
              toolCallId: "tool_call_1",
              toolName: "weather_lookup",
              type: "tool-call",
            },
            toolContext,
          })
        )
      )

      const invocations = repository.listToolInvocations()
      const steps = [...repository.listSteps()].sort(
        (left, right) => left.sequence - right.sequence
      )

      assert.strictEqual(invocations.length, 1)
      assert.strictEqual(invocations[0]?.status, "completed")
      assert.strictEqual(invocations[0]?.toolCallId, "tool_call_1")
      assert.strictEqual(steps.length, 2)
      assert.strictEqual(steps[0]?.kind, "tool_call")
      assert.strictEqual(steps[0]?.toolInvocationId, invocations[0]?.id)
      assert.strictEqual(steps[1]?.kind, "tool_result")
      assert.strictEqual(steps[1]?.status, "completed")
      assert.strictEqual(steps[1]?.toolInvocationId, invocations[0]?.id)
    })
  )
})

function createStepEndEvent(
  runtimeContext: ReturnType<typeof createAgentWorkflowRuntimeContext>
): Parameters<ReturnType<typeof createAgentWorkflowCallbacks>["onStepEnd"]>[0] {
  return {
    callId: "call_1",
    content: [],
    dynamicToolCalls: [],
    dynamicToolResults: [],
    files: [],
    finishReason: "stop",
    model: {
      modelId: "gpt-5",
      provider: "openai",
    },
    performance: {
      effectiveOutputTokensPerSecond: 0,
      effectiveTotalTokensPerSecond: 0,
      inputTokensPerSecond: undefined,
      outputTokensPerSecond: undefined,
      responseTimeMs: 0,
      stepTimeMs: 0,
      timeToFirstOutputMs: undefined,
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
      modelId: "gpt-5",
      timestamp: new Date("2026-01-01T00:00:00.000Z"),
    },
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
    runtimeContext,
    warnings: undefined,
  }
}

function createWeatherTool() {
  return defineTool({
    id: "weather.lookup",
    inputSchema: z.object({ city: z.string() }),
    outputSchema: z.object({ city: z.string(), forecast: z.string() }),
    requiredPermissions: [{ permissions: ["read"], resource: "weather" }],
    executeEffect: ({ input }) =>
      Effect.succeed({
        city: input.city,
        forecast: "sunny",
      }),
  })
}

function createBillingTool() {
  return defineTool({
    id: "billing.charge",
    inputSchema: z.object({ amount: z.number() }),
    needsApproval: true,
    outputSchema: z.object({ charged: z.boolean() }),
    requiredPermissions: [{ permissions: ["charge"], resource: "billing" }],
    toolName: "billing_charge",
    executeEffect: () =>
      Effect.succeed({
        charged: true,
      }),
  })
}

function createDynamicBillingTool() {
  return defineTool({
    id: "billing.charge",
    inputSchema: z.object({ amount: z.number() }),
    needsApproval: () => true,
    outputSchema: z.object({ charged: z.boolean() }),
    requiredPermissions: [{ permissions: ["charge"], resource: "billing" }],
    toolName: "billing_charge",
    executeEffect: () =>
      Effect.succeed({
        charged: true,
      }),
  })
}

function createTestPermissionGrants(): readonly AccessPermissionGrant[] {
  return [
    { permissions: ["create", "update"], resource: "agent_approval" },
    { permissions: ["create"], resource: "agent_artifact" },
    { permissions: ["create"], resource: "agent_profile" },
    { permissions: ["create", "read", "update"], resource: "agent_run" },
    { permissions: ["invoke"], resource: "agent_tool" },
    { permissions: ["charge"], resource: "billing" },
    { permissions: ["read"], resource: "weather" },
  ]
}

function createStartedRunEffect<TInput, TOutput, TError>(
  definition: ToolDefinition<TInput, TOutput, TError>
) {
  return Effect.gen(function* () {
    const repository = createMemoryAgentsRepository()
    const auditRepository = createMemoryAuditEventRepository()
    const audit = createAuditService({
      getRepository: () => auditRepository,
    })
    const service = createAgentsService({
      audit,
      getRepository: () => repository,
      persistenceMode: "direct",
      tools: createToolsService({
        tools: [createRegisteredTool(definition)],
      }),
    })
    const { permissionSnapshot, run } = yield* service.startAgentRunEffect(testContext, {
      allowedToolIds: [definition.id],
      modelProfile: "fast",
      objective: "Answer the weather question.",
      origin: "chat",
      permissions: createAgentRuntimePermissionKeys(definition),
    })

    return {
      permissionSnapshot,
      repository,
      run,
      service,
    }
  })
}

function createRequiredPermissionKeys<TInput, TOutput, TError>(
  definition: ToolDefinition<TInput, TOutput, TError>
) {
  return definition.requiredPermissions.flatMap((requirement) =>
    requirement.permissions.map((permission) => `${requirement.resource}:${permission}`)
  )
}

function createAgentRuntimePermissionKeys<TInput, TOutput, TError>(
  definition: ToolDefinition<TInput, TOutput, TError>
) {
  return [
    ...createRequiredPermissionKeys(definition),
    "agent_approval:create",
    "agent_artifact:create",
    "agent_run:update",
    "agent_tool:invoke",
  ]
}
