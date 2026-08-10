import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createAuditService, type AuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { AccessPermissionGrant } from "@repo/access"
import { createToolsService, type RegisteredTool } from "@repo/tools"

import type { AgentOrganizationContext } from "./agents.js"
import { AgentsInputError, AgentsStateError } from "./errors.js"
import { createAgentsService, type AgentExecutionLinkValidator } from "./service.js"
import { createMemoryAgentsRepository } from "./testing/repository.js"

const testDate = new Date("2026-01-01T00:00:00.000Z")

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

describe("agents service lifecycle", () => {
  it.effect("rejects AI execution links before step, tool, approval, or audit writes", () =>
    Effect.gen(function* () {
      const auditRepository = createMemoryAuditEventRepository({
        now: () => testDate,
      })
      const audit = createAuditService({
        createId: createSequenceIdFactory("audit"),
        getRepository: () => auditRepository,
        now: () => testDate,
      })
      const executionLinks: AgentExecutionLinkValidator = {
        validateAiGenerationEffect: () =>
          Effect.fail(
            new AgentsInputError({
              field: "aiGenerationId",
              message: "AI generation is outside the run scope.",
            })
          ),
      }
      const { repository, service } = createTestService({}, audit, executionLinks)
      const run = yield* service.startAgentRunEffect(testContext, {
        allowedToolIds: ["billing.charge", "weather.lookup"],
        modelProfile: "fast",
        objective: "Reject foreign execution links.",
        origin: "chat",
        permissions: ["billing:charge", "weather:read"],
      })
      const before = yield* auditRepository.listAuditEventsEffect({
        limit: 20,
        organizationId: testContext.organizationId,
      })
      const stepError = yield* Effect.flip(
        service.recordAgentStepEffect(testContext, {
          agentRunId: run.run.id,
          aiGenerationId: "aigen_foreign",
          kind: "model_call",
          sequence: 0,
          status: "completed",
          title: "Foreign generation",
        })
      )
      const toolError = yield* Effect.flip(
        service.recordAgentToolInvocationEffect(testContext, {
          agentRunId: run.run.id,
          aiGenerationId: "aigen_foreign",
          status: "completed",
          toolId: "weather.lookup",
          toolName: "weather_lookup",
        })
      )
      const approvalError = yield* Effect.flip(
        service.requestAgentToolApprovalEffect(testContext, {
          agentRunId: run.run.id,
          aiGenerationId: "aigen_foreign",
          reason: "Foreign generation",
          toolCallId: "tool_call_foreign",
          toolId: "billing.charge",
          toolName: "billing_charge",
        })
      )
      const after = yield* auditRepository.listAuditEventsEffect({
        limit: 20,
        organizationId: testContext.organizationId,
      })

      assert.instanceOf(stepError, AgentsInputError)
      assert.instanceOf(toolError, AgentsInputError)
      assert.instanceOf(approvalError, AgentsInputError)
      assert.deepStrictEqual(repository.listSteps(), [])
      assert.deepStrictEqual(repository.listToolInvocations(), [])
      assert.deepStrictEqual(repository.listApprovalRequests(), [])
      assert.deepStrictEqual(after, before)
    })
  )

  it.effect("records an approved tool run from profile creation through completion", () =>
    Effect.gen(function* () {
      const { audit, repository, service } = createTestService()
      const profile = yield* service.createAgentProfileEffect(testContext, {
        defaultModelProfile: "reasoning",
        description: "Handles billing operations that require approval.",
        name: "Billing Agent",
        slug: "billing",
      })

      const started = yield* service.startAgentRunEffect(testContext, {
        agentProfileId: profile.id,
        allowedToolIds: ["billing.charge"],
        budgetJson: { maxToolCalls: 1 },
        modelProfile: "reasoning",
        objective: "Charge the approved customer invoice.",
        origin: "chat",
        permissions: ["billing:charge"],
        policyJson: { approval: "required" },
      })

      const modelStep = yield* service.recordAgentStepEffect(testContext, {
        agentRunId: started.run.id,
        kind: "model_call",
        sequence: 1,
        status: "completed",
        summary: "The requested operation requires approval before execution.",
        title: "Plan billing operation",
      })

      const requested = yield* service.requestAgentToolApprovalEffect(testContext, {
        agentRunId: started.run.id,
        input: {
          amount: 100,
          invoiceId: "invoice_1",
        },
        reason: "Charging a customer requires human approval.",
        redactedInputJson: {
          amount: 100,
          invoiceId: "invoice_1",
        },
        toolCallId: "tool_call_1",
        toolId: "billing.charge",
        toolName: "billing_charge",
      })
      const waitingRun = yield* service.getAgentRunEffect(testContext, {
        agentRunId: started.run.id,
      })

      yield* service.resolveAgentApprovalEffect(testContext, {
        approvalRequestId: requested.approval.id,
        status: "approved",
      })

      const completedTool = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: started.run.id,
        completedAt: testDate,
        output: {
          charged: true,
          receiptId: "receipt_1",
        },
        redactedOutputJson: {
          charged: true,
          receiptId: "receipt_1",
        },
        status: "completed",
        toolCallId: "tool_call_1",
        toolId: "billing.charge",
        toolName: "billing_charge",
      })
      const toolStep = yield* service.recordAgentStepEffect(testContext, {
        agentRunId: started.run.id,
        kind: "tool_result",
        sequence: 2,
        status: "completed",
        summary: "The customer charge completed successfully.",
        title: "Billing charge completed",
        toolInvocationId: completedTool.id,
      })
      const artifact = yield* service.recordAgentArtifactEffect(testContext, {
        agentRunId: started.run.id,
        artifactType: "receipt",
        label: "Billing receipt",
        metadataJson: {
          toolInvocationId: completedTool.id,
        },
        resourceId: "receipt_1",
        resourceType: "billing_receipt",
      })
      const completedRun = yield* service.completeAgentRunEffect(testContext, {
        agentRunId: started.run.id,
      })
      const fetchedRun = yield* service.getAgentRunEffect(testContext, {
        agentRunId: started.run.id,
      })
      const completedRuns = yield* service.listAgentRunsEffect(testContext, {
        status: "completed",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        limit: 50,
        organizationId: testContext.organizationId,
      })
      const auditActions = auditEvents.map((event) => event.action)

      assert.strictEqual(profile.organizationId, testContext.organizationId)
      assert.strictEqual(started.run.agentProfileId, profile.id)
      assert.strictEqual(started.run.allowedToolIdsJson[0], "billing.charge")
      assert.deepStrictEqual(started.permissionSnapshot.permissionsJson, ["billing:charge"])
      assert.strictEqual(modelStep.sequence, 1)
      assert.strictEqual(waitingRun.status, "waiting_for_approval")
      assert.strictEqual(requested.toolInvocation.status, "waiting_for_approval")
      assert.strictEqual(completedTool.id, requested.toolInvocation.id)
      assert.strictEqual(completedTool.inputHash?.startsWith("sha256:"), true)
      assert.strictEqual(completedTool.outputHash?.startsWith("sha256:"), true)
      assert.strictEqual(toolStep.toolInvocationId, completedTool.id)
      assert.strictEqual(artifact.resourceId, "receipt_1")
      assert.strictEqual(completedRun.status, "completed")
      assert.strictEqual(fetchedRun.status, "completed")
      assert.deepStrictEqual(
        completedRuns.map((run) => run.id),
        [started.run.id]
      )
      assert.deepStrictEqual(
        repository.listSteps().map((step) => step.sequence),
        [1, 2]
      )
      assert.strictEqual(repository.listToolInvocations().length, 1)
      assert.strictEqual(repository.listApprovalRequests()[0]?.status, "approved")
      assert.strictEqual(repository.listArtifacts()[0]?.id, artifact.id)
      assert.isTrue(auditActions.includes("agent.profile.created"))
      assert.isTrue(auditActions.includes("agent.run.started"))
      assert.isTrue(auditActions.includes("agent.run.step.recorded"))
      assert.isTrue(auditActions.includes("agent.tool.invoked"))
      assert.isTrue(auditActions.includes("agent.approval.requested"))
      assert.isTrue(auditActions.includes("agent.approval.resolved"))
      assert.isTrue(auditActions.includes("agent.artifact.recorded"))
      assert.isTrue(auditActions.includes("agent.run.completed"))
    })
  )

  it.effect("keeps failed and canceled runs terminal", () =>
    Effect.gen(function* () {
      const failed = createTestService()
      const failedRun = yield* startWeatherRunEffect(failed.service)
      const failedRecord = yield* failed.service.failAgentRunEffect(testContext, {
        agentRunId: failedRun.run.id,
        errorCode: "provider_error",
        errorMessage: "The model provider failed.",
      })
      const stepAfterFailure = yield* Effect.flip(
        failed.service.recordAgentStepEffect(testContext, {
          agentRunId: failedRun.run.id,
          kind: "system",
          sequence: 2,
          status: "completed",
          title: "Too late",
        })
      )
      const failedEvents = yield* failed.audit.listAuditEventsEffect({
        limit: 20,
        organizationId: testContext.organizationId,
      })

      const canceled = createTestService()
      const canceledRun = yield* startWeatherRunEffect(canceled.service)
      const canceledRecord = yield* canceled.service.cancelAgentRunEffect(testContext, {
        agentRunId: canceledRun.run.id,
        errorCode: "user_canceled",
        errorMessage: "The user canceled the run.",
      })
      const toolAfterCancel = yield* Effect.flip(
        canceled.service.recordAgentToolInvocationEffect(testContext, {
          agentRunId: canceledRun.run.id,
          status: "pending",
          toolId: "weather.lookup",
          toolName: "weather_lookup",
        })
      )
      const canceledEvents = yield* canceled.audit.listAuditEventsEffect({
        limit: 20,
        organizationId: testContext.organizationId,
      })

      assert.strictEqual(failedRecord.status, "failed")
      assert.strictEqual(failedRecord.errorCode, "provider_error")
      assert.instanceOf(stepAfterFailure, AgentsStateError)
      assert.isTrue(failedEvents.some((event) => event.action === "agent.run.failed"))
      assert.strictEqual(canceledRecord.status, "canceled")
      assert.strictEqual(canceledRecord.errorCode, "user_canceled")
      assert.instanceOf(toolAfterCancel, AgentsStateError)
      assert.isTrue(canceledEvents.some((event) => event.action === "agent.run.canceled"))
    })
  )
})

type TestServiceOptions = Parameters<typeof createMemoryAgentsRepository>[0]

function createTestService(
  options: TestServiceOptions = {},
  audit: AuditService = createTestAuditService(),
  executionLinks: AgentExecutionLinkValidator = {
    validateAiGenerationEffect: () => Effect.void,
  }
) {
  const repository = createMemoryAgentsRepository({
    now: () => testDate,
    ...options,
  })
  const service = createAgentsService({
    createApprovalRequestId: createSequenceIdFactory("agent_approval"),
    createArtifactId: createSequenceIdFactory("agent_artifact"),
    createPermissionSnapshotId: createSequenceIdFactory("agent_perm"),
    createProfileId: createSequenceIdFactory("agent_profile"),
    createRunId: createSequenceIdFactory("agent_run"),
    createStepId: createSequenceIdFactory("agent_step"),
    createToolInvocationId: createSequenceIdFactory("agent_tool"),
    cursorSigningKey: "agent-run-cursor-test-signing-key-1234567890",
    audit,
    executionLinks,
    getRepository: () => repository,
    now: () => testDate,
    persistenceMode: "direct",
    tools: createToolsService({ tools: createTestTools() }),
  })

  return {
    audit,
    repository,
    service,
  }
}

function createTestAuditService(): AuditService {
  const repository = createMemoryAuditEventRepository({
    now: () => testDate,
  })

  return createAuditService({
    createId: createSequenceIdFactory("audit"),
    getRepository: () => repository,
    now: () => testDate,
  })
}

function startWeatherRunEffect(service: ReturnType<typeof createAgentsService>) {
  return service.startAgentRunEffect(testContext, {
    allowedToolIds: ["weather.lookup"],
    modelProfile: "fast",
    objective: "Run a deterministic agent step.",
    origin: "chat",
    permissions: ["weather:read"],
  })
}

function createTestTools(): readonly RegisteredTool[] {
  return [
    {
      descriptor: {
        description: "Look up weather.",
        id: "weather.lookup",
        needsApproval: false,
        requiredActionIds: [],
        requiredPermissions: [{ resource: "weather", permissions: ["read"] }],
        strict: true,
        toolName: "weather_lookup",
      },
      executeEffect: () => Effect.succeed({ forecast: "sunny" }),
      inputSchema: {},
      outputSchema: {},
      prepareExecutionEffect: () =>
        Effect.succeed({
          approvalRequired: false,
          executeEffect: Effect.succeed({ forecast: "sunny" }),
          preparedInput: {},
        }),
    },
    {
      descriptor: {
        description: "Charge a customer.",
        id: "billing.charge",
        needsApproval: true,
        requiredActionIds: [],
        requiredPermissions: [{ resource: "billing", permissions: ["charge"] }],
        strict: true,
        toolName: "billing_charge",
      },
      executeEffect: () => Effect.succeed({ charged: true }),
      inputSchema: {},
      outputSchema: {},
      prepareExecutionEffect: () =>
        Effect.succeed({
          approvalRequired: true,
          executeEffect: Effect.succeed({ charged: true }),
          preparedInput: {},
        }),
    },
  ]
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

function createSequenceIdFactory(prefix: string) {
  let sequence = 0

  return () => {
    sequence += 1

    return `${prefix}_${sequence}`
  }
}
