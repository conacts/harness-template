import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import type { AccessPermissionGrant } from "@repo/access"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { createToolsService, type RegisteredTool, type ToolsService } from "@repo/tools"

import type { AgentOrganizationContext } from "../agents.js"
import {
  AgentsStateError,
  createAgentArtifactLinkValidator,
  createAgentExecutionLinkValidator,
  createAgentsService,
  type AgentsPersistenceMode,
  type AgentsRepositoryResolver,
  type RecordAgentArtifactInput,
  type RecordAgentStepInput,
  type RecordAgentToolInvocationInput,
  type RunAgentsLifecycleTransactionEffect,
  type StartAgentRunInput,
} from "../index.js"
import type { AgentsRepository } from "../repository/index.js"
import { createMemoryAgentsRepository } from "../testing/repository.js"
import { validateAgentsPersistenceOptions } from "./dependencies.js"

const testDate = new Date("2026-07-25T00:00:00.000Z")

const testContext = {
  actor: {
    id: "user_agents_persistence",
    type: "user",
  },
  authorization: {
    actor: {
      organizationId: "org_agents_persistence",
      type: "user",
      userId: "user_agents_persistence",
    },
    permissionGrants: [
      {
        permissions: ["create"],
        resource: "agent_run",
      },
      {
        permissions: ["invoke"],
        resource: "agent_tool",
      },
      {
        permissions: ["update"],
        resource: "agent_run",
      },
      {
        permissions: ["create"],
        resource: "agent_artifact",
      },
    ] satisfies readonly AccessPermissionGrant[],
  },
  organizationId: "org_agents_persistence",
} satisfies AgentOrganizationContext

describe("agents persistence composition", () => {
  it.effect("uses the custom runner after external preflight and input snapshotting", () =>
    Effect.gen(function* () {
      const order: string[] = []
      let insideLifecycleCallback = false
      let beforeLifecycleCallback = () => {}
      let toolInvocationIdSequence = 0
      const assertOutsideLifecycleCallback = () => {
        assert.isFalse(insideLifecycleCallback)
      }
      const guardedContext = guardLifecycleInput(testContext, assertOutsideLifecycleCallback)
      const repository = createMemoryAgentsRepository({
        now: () => testDate,
      })
      const callbackRepository: AgentsRepository = { ...repository }
      const auditRepository = createMemoryAuditEventRepository({
        now: () => testDate,
      })
      const auditService = createAuditService({
        getRepository: () => auditRepository,
        now: () => testDate,
      })
      const baseTools = createToolsService({
        tools: [createTestTool()],
      })
      const tools: ToolsService = {
        ...baseTools,
        getToolEffect: (toolId) =>
          Effect.gen(function* () {
            assertOutsideLifecycleCallback()
            order.push("tool")
            return yield* baseTools.getToolEffect(toolId)
          }),
      }
      const getRepository: AgentsRepositoryResolver = () => {
        assertOutsideLifecycleCallback()
        order.push("root")
        return repository
      }
      const runLifecycleTransactionEffect: RunAgentsLifecycleTransactionEffect = (run) =>
        Effect.gen(function* () {
          order.push("runner")
          beforeLifecycleCallback()
          insideLifecycleCallback = true
          return yield* run({
            auditService,
            repository: callbackRepository,
          }).pipe(
            Effect.ensuring(
              Effect.sync(() => {
                insideLifecycleCallback = false
              })
            )
          )
        })
      const persistenceMode: AgentsPersistenceMode = "custom-transaction"
      const service = createAgentsService({
        artifactLinks: createAgentArtifactLinkValidator({
          document: (input) =>
            Effect.sync(() => {
              assertOutsideLifecycleCallback()
              assert.strictEqual(input.resourceId, "document_validated")

              return {
                organizationId: testContext.organizationId,
                workspaceId: null,
              }
            }),
        }),
        createArtifactId: () => {
          assertOutsideLifecycleCallback()
          return "agent_artifact_custom"
        },
        createPermissionSnapshotId: () => {
          assertOutsideLifecycleCallback()
          return "agent_permission_custom"
        },
        createRunId: () => {
          assertOutsideLifecycleCallback()
          return "agent_run_custom"
        },
        createStepId: () => {
          assertOutsideLifecycleCallback()
          return "agent_step_custom"
        },
        createToolInvocationId: () => {
          toolInvocationIdSequence += 1
          return toolInvocationIdSequence === 1
            ? "agent_tool_custom"
            : `agent_tool_custom_${String(toolInvocationIdSequence)}`
        },
        getRepository,
        executionLinks: createAgentExecutionLinkValidator({
          aiGenerations: {
            validateGenerationScopeEffect: (input) =>
              Effect.sync(() => {
                assertOutsideLifecycleCallback()
                assert.strictEqual(input.generationId, "generation_validated")
              }),
          },
        }),
        now: () => {
          assertOutsideLifecycleCallback()
          return testDate
        },
        persistenceMode,
        runLifecycleTransactionEffect,
        tools,
      })

      const allowedToolIds = ["agents.persistence.test"]
      const startInput: StartAgentRunInput = {
        allowedToolIds,
        modelProfile: "test",
        objective: "Prove the custom runner boundary.",
        origin: "api",
      }
      beforeLifecycleCallback = () => {
        allowedToolIds.push("mutated.after.preflight")
      }
      const result = yield* service.startAgentRunEffect(
        guardedContext,
        guardLifecycleInput(startInput, assertOutsideLifecycleCallback)
      )
      const rawOutput: Record<string, unknown> = {}

      Object.defineProperty(rawOutput, "value", {
        enumerable: true,
        get: () => {
          assertOutsideLifecycleCallback()
          return "safe"
        },
      })

      const toolInput: RecordAgentToolInvocationInput = {
        agentRunId: result.run.id,
        output: rawOutput,
        status: "completed",
        toolCallId: "tool_call_terminal",
        toolId: "agents.persistence.test",
        toolName: "agents_persistence_test",
      }
      beforeLifecycleCallback = () => {
        Object.assign(toolInput, {
          toolId: "mutated.after.preflight",
          toolName: "mutated_after_preflight",
        })
      }
      const toolInvocation = yield* service.recordAgentToolInvocationEffect(
        guardedContext,
        guardLifecycleInput(toolInput, assertOutsideLifecycleCallback)
      )
      const stepInput: RecordAgentStepInput = {
        agentRunId: result.run.id,
        aiGenerationId: "generation_validated",
        kind: "model_call",
        sequence: 0,
        status: "completed",
        title: "Validated generation",
      }
      beforeLifecycleCallback = () => {
        Object.assign(stepInput, {
          aiGenerationId: "generation_mutated_after_validation",
        })
      }
      const step = yield* service.recordAgentStepEffect(
        guardedContext,
        guardLifecycleInput(stepInput, assertOutsideLifecycleCallback)
      )
      const artifactInput: RecordAgentArtifactInput = {
        agentRunId: result.run.id,
        artifactType: "document",
        documentId: "document_validated",
        resourceId: "document_validated",
        resourceType: "document",
      }
      beforeLifecycleCallback = () => {
        Object.assign(artifactInput, {
          documentId: "document_mutated_after_validation",
          resourceId: "document_mutated_after_validation",
        })
      }
      const artifact = yield* service.recordAgentArtifactEffect(
        guardedContext,
        guardLifecycleInput(artifactInput, assertOutsideLifecycleCallback)
      )
      const poisonousReplayInput: RecordAgentToolInvocationInput = {
        agentRunId: result.run.id,
        status: "completed",
        toolCallId: "tool_call_terminal",
        toolId: "agents.persistence.test",
        toolName: "agents_persistence_test",
      }
      Object.defineProperty(poisonousReplayInput, "output", {
        enumerable: true,
        get: () => {
          throw new Error("Terminal replay payload must remain unread.")
        },
      })
      beforeLifecycleCallback = () => {
        assert.fail("Terminal replay must not open a lifecycle callback.")
      }
      const replayedToolInvocation = yield* service.recordAgentToolInvocationEffect(
        guardedContext,
        guardLifecycleInput(poisonousReplayInput, assertOutsideLifecycleCallback)
      )
      const terminalMutationError = yield* Effect.flip(
        service.recordAgentToolInvocationEffect(guardedContext, {
          agentRunId: result.run.id,
          status: "failed",
          toolCallId: "tool_call_terminal",
          toolId: "agents.persistence.test",
          toolName: "agents_persistence_test",
        })
      )
      beforeLifecycleCallback = () => {}
      const pendingToolInvocation = yield* service.recordAgentToolInvocationEffect(guardedContext, {
        agentRunId: result.run.id,
        status: "pending",
        toolCallId: "tool_call_pending",
        toolId: "agents.persistence.test",
        toolName: "agents_persistence_test",
      })
      const replayedPendingToolInvocation = yield* service.recordAgentToolInvocationEffect(
        guardedContext,
        {
          agentRunId: result.run.id,
          toolCallId: "tool_call_pending",
          toolId: "agents.persistence.test",
          toolName: "agents_persistence_test",
        }
      )
      const events = yield* auditRepository.listAuditEventsEffect({
        limit: 10,
        organizationId: testContext.organizationId,
      })

      assert.deepStrictEqual(order, [
        "root",
        "tool",
        "runner",
        "root",
        "tool",
        "runner",
        "root",
        "runner",
        "root",
        "runner",
        "root",
        "tool",
        "root",
        "tool",
        "root",
        "tool",
        "runner",
        "root",
        "tool",
        "runner",
      ])
      assert.strictEqual(result.run.id, "agent_run_custom")
      assert.deepStrictEqual(result.run.allowedToolIdsJson, ["agents.persistence.test"])
      assert.strictEqual(repository.listRuns()[0]?.id, result.run.id)
      assert.strictEqual(toolInvocation.id, "agent_tool_custom")
      assert.strictEqual(toolInvocation.toolId, "agents.persistence.test")
      assert.strictEqual(toolInvocation.toolName, "agents_persistence_test")
      assert.strictEqual(replayedToolInvocation.id, toolInvocation.id)
      assert.instanceOf(terminalMutationError, AgentsStateError)
      assert.strictEqual(replayedPendingToolInvocation.id, pendingToolInvocation.id)
      assert.strictEqual(toolInvocationIdSequence, 2)
      assert.strictEqual(step.aiGenerationId, "generation_validated")
      assert.strictEqual(artifact.resourceId, "document_validated")
      assert.strictEqual(artifact.documentId, "document_validated")
      assert.deepStrictEqual(
        events.map((event) => event.action).sort((left, right) => left.localeCompare(right)),
        [
          "agent.artifact.recorded",
          "agent.run.started",
          "agent.run.step.recorded",
          "agent.tool.invoked",
          "agent.tool.invoked",
        ]
      )
    })
  )

  it("rejects invalid untyped persistence combinations", () => {
    const repository = createMemoryAgentsRepository()
    const auditService = createAuditService({
      getRepository: () => createMemoryAuditEventRepository(),
    })
    const runLifecycleTransactionEffect: RunAgentsLifecycleTransactionEffect = (run) =>
      run({
        auditService,
        repository,
      })
    const invalidCases = [
      {
        message: /Select direct or custom-transaction persistence explicitly/,
        options: { audit: auditService },
      },
      {
        message: /Select direct or custom-transaction persistence explicitly/,
        options: { getRepository: () => repository },
      },
      {
        message: /Select direct or custom-transaction persistence explicitly/,
        options: { runLifecycleTransactionEffect },
      },
      {
        message: /Select direct or custom-transaction persistence explicitly/,
        options: { audit: auditService, persistenceMode: "database" },
      },
      {
        message: /Select direct or custom-transaction persistence explicitly/,
        options: { getRepository: () => repository, persistenceMode: "database" },
      },
      {
        message: /Select direct or custom-transaction persistence explicitly/,
        options: { persistenceMode: "database", runLifecycleTransactionEffect },
      },
      {
        message: /Select custom-transaction persistence explicitly/,
        options: { persistenceMode: "direct", runLifecycleTransactionEffect },
      },
      {
        message: /getRepository must be a repository resolver function/,
        options: { getRepository: repository, persistenceMode: "direct" },
      },
      {
        message: /does not accept an audit override/,
        options: {
          audit: auditService,
          getRepository: () => repository,
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect,
        },
      },
      {
        message: /requires runLifecycleTransactionEffect/,
        options: {
          getRepository: () => repository,
          persistenceMode: "custom-transaction",
        },
      },
      {
        message: /requires getRepository/,
        options: {
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect,
        },
      },
      {
        message: /requires getRepository/,
        options: {
          getRepository: repository,
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect,
        },
      },
      {
        message: /requires runLifecycleTransactionEffect/,
        options: {
          getRepository: () => repository,
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect: repository,
        },
      },
      {
        message: /Unsupported Agents persistence mode/,
        options: { persistenceMode: "implicit" },
      },
    ]

    for (const invalidCase of invalidCases) {
      assert.throws(() => {
        validateAgentsPersistenceOptions(invalidCase.options)
      }, invalidCase.message)
    }
  })

  it("keeps root-only repository methods out of lifecycle callbacks", () => {
    type LifecycleCallback = Parameters<RunAgentsLifecycleTransactionEffect>[0]

    const callback: LifecycleCallback = ({ repository }) => {
      // @ts-expect-error Root list reads must stay outside lifecycle callbacks.
      void repository.listAgentRunsPageEffect
      // @ts-expect-error Chat-owned projection reads must stay outside lifecycle callbacks.
      void repository.findChatByIdEffect

      return Effect.void
    }

    assert.strictEqual(typeof callback, "function")
  })
})

function createTestTool(): RegisteredTool {
  return {
    descriptor: {
      description: "Exercise the Agents persistence boundary.",
      id: "agents.persistence.test",
      needsApproval: false,
      requiredActionIds: [],
      requiredPermissions: [],
      strict: true,
      toolName: "agents_persistence_test",
    },
    executeEffect: () => Effect.succeed({ ok: true }),
    inputSchema: {},
    outputSchema: {},
    prepareExecutionEffect: () =>
      Effect.succeed({
        approvalRequired: false,
        executeEffect: Effect.succeed({ ok: true }),
        preparedInput: {},
      }),
  }
}

function guardLifecycleInput<T>(value: T, assertOutsideLifecycleCallback: () => void): T {
  if (typeof value !== "object" || value === null || value instanceof Date) {
    return value
  }

  return new Proxy(value, {
    get(target, property, receiver) {
      assertOutsideLifecycleCallback()

      return guardLifecycleInput(
        Reflect.get(target, property, receiver),
        assertOutsideLifecycleCallback
      )
    },
  })
}
