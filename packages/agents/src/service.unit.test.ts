import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AuditInputError, createAuditService, type AuditService } from "@repo/audit"
import { AccessDeniedError, type AccessPermissionGrant } from "@repo/access"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { createToolsService, type RegisteredTool } from "@repo/tools"

import type { AgentOrganizationContext } from "./agents.js"
import {
  AgentsArtifactLinkNotFoundError,
  AgentsAuditRecordError,
  AgentsConfigurationError,
  AgentsInputError,
  AgentsInvalidCursorError,
  AgentsLinkMismatchError,
  AgentsNotFoundError,
  AgentsScopeMismatchError,
  AgentsStateError,
  AgentsToolApprovalRequiredError,
  AgentsToolPermissionError,
} from "./errors.js"
import { createAgentsService } from "./service.js"
import {
  createAgentArtifactLinkValidator,
  type AgentArtifactLinkValidator,
} from "./service/artifact-links.js"
import { buildAgentRunRecord } from "./testing/factories/index.js"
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

describe("createAgentsService", () => {
  it.effect("returns a health result for the package", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* service.checkHealthEffect()

      assert.deepStrictEqual(result, {
        ok: true,
        packageName: "@repo/agents",
      })
    })
  )

  it.effect("returns continuable pages and binds cursors to the exact query", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService({
        runs: [
          buildAgentRunRecord({
            createdAt: new Date("2025-12-03T00:00:00.000Z"),
            id: "run_3",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          }),
          buildAgentRunRecord({
            createdAt: new Date("2025-12-02T00:00:00.000Z"),
            id: "run_2",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          }),
          buildAgentRunRecord({
            createdAt: new Date("2025-12-01T00:00:00.000Z"),
            id: "run_1",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          }),
        ],
      })
      const first = yield* service.listAgentRunsPageEffect(testContext, {
        limit: 2,
      })
      yield* repository.createAgentRunEffect({
        allowedToolIdsJson: [],
        id: "run_newer",
        initiatingActorType: "system",
        modelProfile: "fast",
        objective: "Inserted after the first page.",
        organizationId: "org_1",
        origin: "api",
        startedAt: testDate,
        workspaceId: "workspace_1",
      })
      const second = yield* service.listAgentRunsPageEffect(testContext, {
        cursor: first.nextCursor ?? undefined,
        limit: 1,
      })
      const fresh = yield* service.listAgentRunsPageEffect(testContext, {
        limit: 1,
      })
      const mismatch = yield* Effect.flip(
        service.listAgentRunsPageEffect(testContext, {
          cursor: first.nextCursor ?? undefined,
          limit: 1,
          status: "completed",
        })
      )

      assert.deepStrictEqual(
        first.runs.map(({ id }) => id),
        ["run_3", "run_2"]
      )
      assert.strictEqual(first.total, 3)
      assert.isString(first.nextCursor)
      assert.deepStrictEqual(
        second.runs.map(({ id }) => id),
        ["run_1"]
      )
      assert.strictEqual(second.total, 4)
      assert.isNull(second.nextCursor)
      assert.deepStrictEqual(
        fresh.runs.map(({ id }) => id),
        ["run_newer"]
      )
      assert.strictEqual(fresh.total, 4)
      assert.instanceOf(mismatch, AgentsInvalidCursorError)
      assert.strictEqual(mismatch.reason, "query_mismatch")
    })
  )

  it.effect("keeps provider-free collection defaults usable with a private signing key", () =>
    Effect.gen(function* () {
      const repository = createMemoryAgentsRepository({
        runs: [
          buildAgentRunRecord({
            createdAt: new Date("2025-12-02T00:00:00.000Z"),
            id: "run_2",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          }),
          buildAgentRunRecord({
            createdAt: new Date("2025-12-01T00:00:00.000Z"),
            id: "run_1",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          }),
        ],
      })
      const service = createAgentsService({
        audit: createTestAuditService(),
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      const first = yield* service.listAgentRunsPageEffect(testContext, {
        limit: 1,
      })
      const second = yield* service.listAgentRunsPageEffect(testContext, {
        cursor: first.nextCursor ?? undefined,
        limit: 1,
      })

      assert.deepStrictEqual(
        first.runs.map(({ id }) => id),
        ["run_2"]
      )
      assert.isString(first.nextCursor)
      assert.deepStrictEqual(
        second.runs.map(({ id }) => id),
        ["run_1"]
      )
      assert.isNull(second.nextCursor)
    })
  )

  it("rejects a short explicit cursor signing key during service construction", () => {
    assert.throws(
      () =>
        createAgentsService({
          cursorSigningKey: "too-short",
        }),
      AgentsConfigurationError
    )
  })

  it.effect("creates profiles and starts runs with permission snapshots", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService()
      const profile = yield* service.createAgentProfileEffect(testContext, {
        defaultModelProfile: "fast",
        description: "General assistant.",
        name: "General Agent",
        slug: "general",
      })
      const result = yield* service.startAgentRunEffect(testContext, {
        agentProfileId: profile.id,
        allowedToolIds: ["weather.lookup"],
        budgetJson: { maxSteps: 3 },
        objective: "Answer the weather question.",
        origin: "chat",
        permissions: ["weather:read"],
      })

      assert.strictEqual(profile.organizationId, "org_1")
      assert.strictEqual(result.run.status, "running")
      assert.strictEqual(result.run.modelProfile, "fast")
      assert.strictEqual(result.run.initiatingActorId, "user_1")
      assert.strictEqual(result.run.requestId, "req_1")
      assert.deepStrictEqual(result.run.allowedToolIdsJson, ["weather.lookup"])
      assert.deepStrictEqual(result.permissionSnapshot.permissionsJson, ["weather:read"])
      assert.deepStrictEqual(result.permissionSnapshot.allowedToolIdsJson, ["weather.lookup"])
      assert.strictEqual(repository.listPermissionSnapshots().length, 1)
    })
  )

  it.effect("records required audit events for ledger lifecycle transitions", () =>
    Effect.gen(function* () {
      const { audit, service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const tool = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        status: "pending",
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      })
      const approval = yield* service.requestAgentApprovalEffect(testContext, {
        agentRunId: result.run.id,
        reason: "The tool needs human approval.",
        toolInvocationId: tool.id,
      })

      yield* service.resolveAgentApprovalEffect(testContext, {
        approvalRequestId: approval.id,
        status: "approved",
      })
      yield* service.completeAgentRunEffect(testContext, {
        agentRunId: result.run.id,
      })

      const events = yield* audit.listAuditEventsEffect({
        limit: 20,
        organizationId: testContext.organizationId,
      })
      const actions = events.map((event) => event.action)

      assert.isTrue(actions.includes("agent.run.started"))
      assert.isTrue(actions.includes("agent.tool.invoked"))
      assert.isTrue(actions.includes("agent.approval.requested"))
      assert.isTrue(actions.includes("agent.approval.resolved"))
      assert.isTrue(actions.includes("agent.run.completed"))
      assert.isTrue(
        events.some(
          (event) =>
            event.action === "agent.run.started" &&
            event.resourceId === result.run.id &&
            event.actorType === "user" &&
            event.requestId === testContext.requestId
        )
      )
    })
  )

  it.effect("keeps the Agents write when required Audit fails in direct mode", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService({}, createFailingAuditService())
      const error = yield* Effect.flip(
        service.startAgentRunEffect(testContext, {
          modelProfile: "fast",
          objective: "Run without audit persistence.",
          origin: "api",
        })
      )

      assert.instanceOf(error, AgentsAuditRecordError)
      assert.strictEqual(repository.listRuns().length, 1)
    })
  )

  it.effect("denies run starts before durable writes when agent action permission is missing", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService()
      const error = yield* Effect.flip(
        service.startAgentRunEffect(
          createTestContext({
            permissionGrants: createTestPermissionGrants().filter(
              (grant) => grant.resource !== "agent_run"
            ),
          }),
          {
            modelProfile: "fast",
            objective: "Run without agent run create permission.",
            origin: "api",
          }
        )
      )

      assert.instanceOf(error, AccessDeniedError)
      assert.strictEqual(error.reasonCode, "permission_missing")
      assert.strictEqual(repository.listRuns().length, 0)
      assert.strictEqual(repository.listPermissionSnapshots().length, 0)
    })
  )

  it.effect("authorizes run starts before exposing Tool registry results", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService()
      const error = yield* Effect.flip(
        service.startAgentRunEffect(
          createTestContext({
            permissionGrants: createTestPermissionGrants().filter(
              (grant) => grant.resource !== "agent_run"
            ),
          }),
          {
            allowedToolIds: ["private.missing"],
            modelProfile: "fast",
            objective: "Probe a Tool without run-create access.",
            origin: "api",
          }
        )
      )

      assert.instanceOf(error, AccessDeniedError)
      assert.strictEqual(error.reasonCode, "permission_missing")
      assert.strictEqual(repository.listRuns().length, 0)
    })
  )

  it.effect("denies overbroad delegated permission snapshots", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService()
      const error = yield* Effect.flip(
        service.startAgentRunEffect(
          createTestContext({
            permissionGrants: createTestPermissionGrants().filter(
              (grant) => grant.resource !== "billing"
            ),
          }),
          {
            allowedToolIds: ["billing.charge"],
            modelProfile: "fast",
            objective: "Delegate billing without billing permission.",
            origin: "api",
            permissions: ["billing:charge"],
          }
        )
      )

      assert.instanceOf(error, AccessDeniedError)
      assert.strictEqual(error.reasonCode, "permission_missing")
      assert.strictEqual(repository.listRuns().length, 0)
      assert.strictEqual(repository.listPermissionSnapshots().length, 0)
    })
  )

  it.effect("adopts chat scope from trigger messages", () =>
    Effect.gen(function* () {
      const { service } = createTestService({
        chatMessages: [
          {
            chatId: "chat_1",
            id: "message_1",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          },
        ],
        chats: [
          {
            id: "chat_1",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          },
        ],
      })
      const result = yield* service.startAgentRunEffect(testContext, {
        modelProfile: "fast",
        objective: "Answer a chat request.",
        origin: "chat",
        triggerMessageId: "message_1",
      })

      assert.strictEqual(result.run.chatId, "chat_1")
      assert.strictEqual(result.run.triggerMessageId, "message_1")
      assert.strictEqual(result.run.workspaceId, "workspace_1")
    })
  )

  it.effect("rejects chat links outside the organization", () =>
    Effect.gen(function* () {
      const { service } = createTestService({
        chats: [
          {
            id: "chat_1",
            organizationId: "org_other",
            workspaceId: "workspace_1",
          },
        ],
      })
      const error = yield* Effect.flip(
        service.startAgentRunEffect(testContext, {
          chatId: "chat_1",
          modelProfile: "fast",
          objective: "Cross tenant run.",
          origin: "chat",
        })
      )

      assert.instanceOf(error, AgentsScopeMismatchError)
    })
  )

  it.effect("records run steps and tool invocations for active runs", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const tool = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        outputHash: "sha256:output",
        redactedOutputJson: { summary: "sunny" },
        status: "completed",
        toolId: "weather.lookup",
      })
      const step = yield* service.recordAgentStepEffect(testContext, {
        agentRunId: result.run.id,
        kind: "tool_result",
        sequence: 0,
        status: "completed",
        title: "Looked up weather",
        toolInvocationId: tool.id,
      })

      assert.strictEqual(tool.status, "completed")
      assert.strictEqual(tool.completedAt?.toISOString(), testDate.toISOString())
      assert.strictEqual(tool.toolName, "weather_lookup")
      assert.strictEqual(step.toolInvocationId, tool.id)
      assert.strictEqual(step.status, "completed")
    })
  )

  it.effect("rejects failed run steps and tool invocations without an error summary", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const stepError = yield* Effect.flip(
        service.recordAgentStepEffect(testContext, {
          agentRunId: result.run.id,
          kind: "tool_result",
          sequence: 0,
          status: "failed",
          title: "Failed without an error",
        })
      )
      const toolError = yield* Effect.flip(
        service.recordAgentToolInvocationEffect(testContext, {
          agentRunId: result.run.id,
          status: "failed",
          toolId: "weather.lookup",
          toolName: "weather_lookup",
        })
      )

      assert.instanceOf(stepError, AgentsInputError)
      assert.strictEqual(stepError.field, "errorMessage")
      assert.instanceOf(toolError, AgentsInputError)
      assert.strictEqual(toolError.field, "errorMessage")
    })
  )

  it.effect("rejects provided tool names that do not match the descriptor", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const error = yield* Effect.flip(
        service.recordAgentToolInvocationEffect(testContext, {
          agentRunId: result.run.id,
          status: "running",
          toolId: "weather.lookup",
          toolName: "wrong_name",
        })
      )

      assert.instanceOf(error, AgentsInputError)
    })
  )

  it.effect("rejects tool invocations outside the allowed tool snapshot", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const error = yield* Effect.flip(
        service.recordAgentToolInvocationEffect(testContext, {
          agentRunId: result.run.id,
          status: "running",
          toolId: "billing.charge",
          toolName: "billing_charge",
        })
      )

      assert.instanceOf(error, AgentsInputError)
    })
  )

  it.effect("rejects tool invocations missing descriptor permissions", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* service.startAgentRunEffect(testContext, {
        allowedToolIds: ["weather.lookup"],
        modelProfile: "fast",
        objective: "Run without delegated weather permissions.",
        origin: "chat",
        permissions: [],
      })
      const error = yield* Effect.flip(
        service.recordAgentToolInvocationEffect(testContext, {
          agentRunId: result.run.id,
          status: "running",
          toolId: "weather.lookup",
          toolName: "weather_lookup",
        })
      )

      assert.instanceOf(error, AgentsToolPermissionError)
      assert.deepStrictEqual(error.missingPermissions, ["weather:read"])
    })
  )

  it.effect("enforces descriptor approval requirements before terminal tool states", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* service.startAgentRunEffect(testContext, {
        allowedToolIds: ["billing.charge"],
        modelProfile: "fast",
        objective: "Charge a customer.",
        origin: "chat",
        permissions: ["billing:charge"],
      })
      const error = yield* Effect.flip(
        service.recordAgentToolInvocationEffect(testContext, {
          agentRunId: result.run.id,
          status: "completed",
          toolId: "billing.charge",
          toolName: "billing_charge",
        })
      )
      const tool = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        toolId: "billing.charge",
      })

      assert.instanceOf(error, AgentsToolApprovalRequiredError)
      assert.strictEqual(tool.approvalRequired, true)
      assert.strictEqual(tool.status, "waiting_for_approval")
    })
  )

  it.effect("rejects inconsistent approval metadata", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const error = yield* Effect.flip(
        service.recordAgentToolInvocationEffect(testContext, {
          agentRunId: result.run.id,
          approvalRequired: false,
          status: "waiting_for_approval",
          toolId: "weather.lookup",
          toolName: "weather_lookup",
        })
      )

      assert.instanceOf(error, AgentsInputError)
    })
  )

  it.effect("hashes tool inputs and outputs without storing raw values", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const tool = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        input: {
          city: "Austin",
          token: "sk_test_secret",
        },
        output: {
          forecast: "sunny",
        },
        status: "completed",
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      })

      assert.match(tool.inputHash ?? "", /^sha256:[a-f0-9]{64}$/)
      assert.match(tool.outputHash ?? "", /^sha256:[a-f0-9]{64}$/)
      assert.strictEqual(tool.redactedInputJson, null)
      assert.strictEqual(tool.redactedOutputJson, null)
    })
  )

  it.effect("sanitizes tool error summaries before they enter the ledger", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const tool = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        error: new Error("Provider rejected sk_test_secret with Bearer abc123"),
        status: "failed",
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      })

      assert.strictEqual(
        tool.errorMessage,
        "Error: Provider rejected [redacted] with Bearer [redacted]"
      )
    })
  )

  it.effect("requests and resolves approvals while updating run and tool state", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const tool = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        status: "pending",
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      })
      const approval = yield* service.requestAgentApprovalEffect(testContext, {
        agentRunId: result.run.id,
        reason: "The tool needs human approval.",
        toolInvocationId: tool.id,
      })
      const waitingRun = repository.listRuns().find((record) => record.id === result.run.id)
      const waitingTool = repository.listToolInvocations().find((record) => record.id === tool.id)

      assert.strictEqual(approval.status, "pending")
      assert.strictEqual(waitingRun?.status, "waiting_for_approval")
      assert.strictEqual(waitingTool?.status, "waiting_for_approval")
      assert.strictEqual(waitingTool?.approvalRequired, true)

      const resolved = yield* service.resolveAgentApprovalEffect(testContext, {
        approvalRequestId: approval.id,
        resolvedByUserId: "user_2",
        status: "approved",
      })
      const runningRun = repository.listRuns().find((record) => record.id === result.run.id)
      const runningTool = repository.listToolInvocations().find((record) => record.id === tool.id)

      assert.strictEqual(resolved.status, "approved")
      assert.strictEqual(runningRun?.status, "running")
      assert.strictEqual(runningTool?.status, "pending")
      assert.isNull(runningTool?.startedAt)
    })
  )

  it.effect("allocates approval identity and time only for accepted requests", () =>
    Effect.gen(function* () {
      let approvalIdSequence = 0
      let nowCallCount = 0
      const { service } = createTestService(
        {},
        createTestAuditService(),
        createAllowAllArtifactLinkValidator(),
        {
          createApprovalRequestId: () => {
            approvalIdSequence += 1
            return `agent_approval_lazy_${String(approvalIdSequence)}`
          },
          now: () => {
            nowCallCount += 1
            return testDate
          },
        }
      )
      const result = yield* startBasicRunEffect(service)
      nowCallCount = 0

      const invalidReasonError = yield* Effect.flip(
        service.requestAgentApprovalEffect(testContext, {
          agentRunId: result.run.id,
          reason: "",
        })
      )
      const missingRunError = yield* Effect.flip(
        service.requestAgentApprovalEffect(testContext, {
          agentRunId: "agent_run_missing",
          reason: "The run does not exist.",
        })
      )
      const terminalTool = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        status: "completed",
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      })
      nowCallCount = 0
      const terminalToolError = yield* Effect.flip(
        service.requestAgentApprovalEffect(testContext, {
          agentRunId: result.run.id,
          reason: "Completed tools cannot request approval.",
          toolInvocationId: terminalTool.id,
        })
      )
      const deniedError = yield* Effect.flip(
        service.requestAgentApprovalEffect(
          createTestContext({
            permissionGrants: createTestPermissionGrants().filter(
              (grant) => grant.resource !== "agent_approval"
            ),
          }),
          {
            agentRunId: result.run.id,
            reason: "This actor cannot request approval.",
          }
        )
      )

      assert.instanceOf(invalidReasonError, AgentsInputError)
      assert.instanceOf(missingRunError, AgentsNotFoundError)
      assert.instanceOf(terminalToolError, AgentsStateError)
      assert.instanceOf(deniedError, AccessDeniedError)
      assert.strictEqual(approvalIdSequence, 0)
      assert.strictEqual(nowCallCount, 0)

      const approval = yield* service.requestAgentApprovalEffect(testContext, {
        agentRunId: result.run.id,
        reason: "This request is valid.",
      })

      assert.strictEqual(approval.id, "agent_approval_lazy_1")
      assert.strictEqual(approval.createdAt.toISOString(), testDate.toISOString())
      assert.strictEqual(approvalIdSequence, 1)
      assert.strictEqual(nowCallCount, 1)
    })
  )

  it.effect("keeps runs waiting until all pending approvals resolve", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService()
      const result = yield* service.startAgentRunEffect(testContext, {
        allowedToolIds: ["billing.charge"],
        modelProfile: "fast",
        objective: "Charge two customers.",
        origin: "chat",
        permissions: ["billing:charge"],
      })
      const first = yield* service.requestAgentToolApprovalEffect(testContext, {
        agentRunId: result.run.id,
        input: { amount: 100 },
        reason: "The first charge needs approval.",
        toolCallId: "tool_call_approval_1",
        toolId: "billing.charge",
        toolName: "billing_charge",
      })
      const second = yield* service.requestAgentToolApprovalEffect(testContext, {
        agentRunId: result.run.id,
        input: { amount: 200 },
        reason: "The second charge needs approval.",
        toolCallId: "tool_call_approval_2",
        toolId: "billing.charge",
        toolName: "billing_charge",
      })

      yield* service.resolveAgentApprovalEffect(testContext, {
        approvalRequestId: first.approval.id,
        status: "approved",
      })

      const stillWaitingRun = repository.listRuns().find((record) => record.id === result.run.id)
      const firstResolvedTool = repository
        .listToolInvocations()
        .find((record) => record.id === first.toolInvocation.id)
      const secondWaitingTool = repository
        .listToolInvocations()
        .find((record) => record.id === second.toolInvocation.id)

      assert.strictEqual(stillWaitingRun?.status, "waiting_for_approval")
      assert.strictEqual(firstResolvedTool?.status, "pending")
      assert.strictEqual(secondWaitingTool?.status, "waiting_for_approval")

      yield* service.resolveAgentApprovalEffect(testContext, {
        approvalRequestId: second.approval.id,
        status: "approved",
      })

      const runningRun = repository.listRuns().find((record) => record.id === result.run.id)

      assert.strictEqual(runningRun?.status, "running")
    })
  )

  it.effect("requests tool approvals by durable tool call id idempotently", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService()
      const result = yield* service.startAgentRunEffect(testContext, {
        allowedToolIds: ["billing.charge"],
        modelProfile: "fast",
        objective: "Charge a customer.",
        origin: "chat",
        permissions: ["billing:charge"],
      })
      const first = yield* service.requestAgentToolApprovalEffect(testContext, {
        agentRunId: result.run.id,
        input: { amount: 100 },
        reason: "Billing changes require approval.",
        toolCallId: "tool_call_approval_1",
        toolId: "billing.charge",
        toolName: "billing_charge",
      })
      const second = yield* service.requestAgentToolApprovalEffect(testContext, {
        agentRunId: result.run.id,
        input: { amount: 100 },
        reason: "Billing changes require approval.",
        toolCallId: "tool_call_approval_1",
        toolId: "billing.charge",
        toolName: "billing_charge",
      })
      const third = yield* service.requestAgentToolApprovalEffect(testContext, {
        agentRunId: result.run.id,
        input: { amount: 200 },
        reason: "A second billing change requires approval.",
        toolCallId: "tool_call_approval_2",
        toolId: "billing.charge",
        toolName: "billing_charge",
      })

      assert.strictEqual(first.toolInvocation.id, second.toolInvocation.id)
      assert.strictEqual(first.approval.id, second.approval.id)
      assert.strictEqual(third.toolInvocation.id, "agent_tool_2")
      assert.strictEqual(third.approval.id, "agent_approval_2")
      assert.strictEqual(repository.listToolInvocations().length, 2)
      assert.strictEqual(repository.listApprovalRequests().length, 2)
      assert.strictEqual(first.toolInvocation.toolCallId, "tool_call_approval_1")
      assert.strictEqual(first.toolInvocation.status, "waiting_for_approval")
    })
  )

  it.effect("does not consume tool invocation ids when updating by tool call id", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const first = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        status: "pending",
        toolCallId: "tool_call_existing",
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      })
      const replayed = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        toolCallId: "tool_call_existing",
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      })
      const second = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        status: "pending",
        toolCallId: "tool_call_new",
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      })

      assert.strictEqual(replayed.id, first.id)
      assert.strictEqual(second.id, "agent_tool_2")
      assert.strictEqual(repository.listToolInvocations().length, 2)
    })
  )

  it.effect("allows approved tool calls to resume and complete by tool call id", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService()
      const result = yield* service.startAgentRunEffect(testContext, {
        allowedToolIds: ["billing.charge"],
        modelProfile: "fast",
        objective: "Charge a customer.",
        origin: "chat",
        permissions: ["billing:charge"],
      })
      const requested = yield* service.requestAgentToolApprovalEffect(testContext, {
        agentRunId: result.run.id,
        input: { amount: 100 },
        reason: "Billing changes require approval.",
        toolCallId: "tool_call_approval_1",
        toolId: "billing.charge",
        toolName: "billing_charge",
      })

      yield* service.resolveAgentApprovalEffect(testContext, {
        approvalRequestId: requested.approval.id,
        status: "approved",
      })

      const completed = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        completedAt: testDate,
        output: { charged: true },
        status: "completed",
        toolCallId: "tool_call_approval_1",
        toolId: "billing.charge",
        toolName: "billing_charge",
      })

      assert.strictEqual(completed.id, requested.toolInvocation.id)
      assert.strictEqual(completed.status, "completed")
      assert.strictEqual(repository.listToolInvocations().length, 1)
      assert.strictEqual(completed.outputHash?.startsWith("sha256:"), true)
    })
  )

  it.effect("rejects completing tool calls while approval is still pending", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* service.startAgentRunEffect(testContext, {
        allowedToolIds: ["billing.charge"],
        modelProfile: "fast",
        objective: "Charge a customer.",
        origin: "chat",
        permissions: ["billing:charge"],
      })

      yield* service.requestAgentToolApprovalEffect(testContext, {
        agentRunId: result.run.id,
        input: { amount: 100 },
        reason: "Billing changes require approval.",
        toolCallId: "tool_call_approval_1",
        toolId: "billing.charge",
        toolName: "billing_charge",
      })

      const error = yield* Effect.flip(
        service.recordAgentToolInvocationEffect(testContext, {
          agentRunId: result.run.id,
          output: { charged: true },
          status: "completed",
          toolCallId: "tool_call_approval_1",
          toolId: "billing.charge",
          toolName: "billing_charge",
        })
      )

      assert.instanceOf(error, AgentsStateError)
    })
  )

  it.effect("marks linked tool invocations denied when approvals are denied", () =>
    Effect.gen(function* () {
      const { repository, service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const tool = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        status: "pending",
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      })
      const approval = yield* service.requestAgentApprovalEffect(testContext, {
        agentRunId: result.run.id,
        reason: "The tool needs human approval.",
        toolInvocationId: tool.id,
      })

      yield* service.resolveAgentApprovalEffect(testContext, {
        approvalRequestId: approval.id,
        status: "denied",
      })

      const deniedTool = repository.listToolInvocations().find((record) => record.id === tool.id)

      assert.strictEqual(deniedTool?.status, "denied")
      assert.strictEqual(deniedTool?.deniedAt?.toISOString(), testDate.toISOString())
    })
  )

  it.effect("rejects approval requests for terminal tool invocations", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* startBasicRunEffect(service)
      const tool = yield* service.recordAgentToolInvocationEffect(testContext, {
        agentRunId: result.run.id,
        status: "completed",
        toolId: "weather.lookup",
        toolName: "weather_lookup",
      })
      const error = yield* Effect.flip(
        service.requestAgentApprovalEffect(testContext, {
          agentRunId: result.run.id,
          reason: "This should not be allowed.",
          toolInvocationId: tool.id,
        })
      )

      assert.instanceOf(error, AgentsStateError)
    })
  )

  it.effect("records artifacts and enforces chat message linkage", () =>
    Effect.gen(function* () {
      const { service } = createTestService({
        chatMessages: [
          {
            chatId: "chat_1",
            id: "message_1",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          },
          {
            chatId: "chat_other",
            id: "message_other",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          },
        ],
        chats: [
          {
            id: "chat_1",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          },
        ],
      })
      const result = yield* service.startAgentRunEffect(testContext, {
        chatId: "chat_1",
        modelProfile: "fast",
        objective: "Create an artifact.",
        origin: "chat",
      })
      const artifact = yield* service.recordAgentArtifactEffect(testContext, {
        agentRunId: result.run.id,
        artifactType: "markdown",
        chatMessageId: "message_1",
        resourceId: "document_1",
        resourceType: "document",
      })
      const error = yield* Effect.flip(
        service.recordAgentArtifactEffect(testContext, {
          agentRunId: result.run.id,
          artifactType: "markdown",
          chatMessageId: "message_other",
          resourceId: "document_2",
          resourceType: "document",
        })
      )

      assert.strictEqual(artifact.chatMessageId, "message_1")
      assert.instanceOf(error, AgentsLinkMismatchError)
    })
  )

  it.effect("rejects unresolved artifact links before the artifact and audit transaction", () =>
    Effect.gen(function* () {
      const artifactLinks = createAgentArtifactLinkValidator({
        exportArtifact: () => Effect.succeed(null),
      })
      const { audit, repository, service } = createTestService(
        {},
        createTestAuditService(),
        artifactLinks
      )
      const result = yield* startBasicRunEffect(service)
      const error = yield* Effect.flip(
        service.recordAgentArtifactEffect(testContext, {
          agentRunId: result.run.id,
          artifactType: "markdown_export",
          resourceId: "export_foreign",
          resourceType: "export_artifact",
        })
      )
      const auditEvents = yield* audit.listAuditEventsEffect({
        limit: 20,
        organizationId: testContext.organizationId,
      })

      assert.instanceOf(error, AgentsArtifactLinkNotFoundError)
      assert.deepStrictEqual(repository.listArtifacts(), [])
      assert.isFalse(auditEvents.some((event) => event.action === "agent.artifact.recorded"))
    })
  )

  it.effect("completes, fails, and cancels active runs", () =>
    Effect.gen(function* () {
      const completed = createTestService()
      const completedRun = yield* startBasicRunEffect(completed.service)
      const completedRecord = yield* completed.service.completeAgentRunEffect(testContext, {
        agentRunId: completedRun.run.id,
      })

      const failed = createTestService()
      const failedRun = yield* startBasicRunEffect(failed.service)
      const failedRecord = yield* failed.service.failAgentRunEffect(testContext, {
        agentRunId: failedRun.run.id,
        errorCode: "provider_error",
        errorMessage: "Provider failed.",
      })

      const canceled = createTestService()
      const canceledRun = yield* startBasicRunEffect(canceled.service)
      const canceledRecord = yield* canceled.service.cancelAgentRunEffect(testContext, {
        agentRunId: canceledRun.run.id,
      })

      assert.strictEqual(completedRecord.status, "completed")
      assert.strictEqual(completedRecord.completedAt?.toISOString(), testDate.toISOString())
      assert.strictEqual(failedRecord.status, "failed")
      assert.strictEqual(failedRecord.errorMessage, "Provider failed.")
      assert.strictEqual(canceledRecord.status, "canceled")
      assert.strictEqual(canceledRecord.canceledAt?.toISOString(), testDate.toISOString())
    })
  )

  it.effect("rejects mutations after a run reaches a terminal state", () =>
    Effect.gen(function* () {
      const { service } = createTestService()
      const result = yield* startBasicRunEffect(service)

      yield* service.completeAgentRunEffect(testContext, {
        agentRunId: result.run.id,
      })

      const error = yield* Effect.flip(
        service.recordAgentStepEffect(testContext, {
          agentRunId: result.run.id,
          kind: "system",
          sequence: 1,
          status: "completed",
          title: "Too late",
        })
      )

      assert.instanceOf(error, AgentsStateError)
    })
  )
})

type TestServiceOptions = Parameters<typeof createMemoryAgentsRepository>[0]

type TestServiceFactoryOptions = {
  readonly createApprovalRequestId?: () => string
  readonly createToolInvocationId?: () => string
  readonly now?: () => Date
}

function createTestContext(
  input: {
    readonly permissionGrants?: readonly AccessPermissionGrant[]
  } = {}
): AgentOrganizationContext {
  return {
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
      permissionGrants: input.permissionGrants ?? createTestPermissionGrants(),
    },
    correlationId: "corr_1",
    organizationId: "org_1",
    requestId: "req_1",
    workspaceId: "workspace_1",
  }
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

function createTestService(
  options: TestServiceOptions = {},
  audit: AuditService = createTestAuditService(),
  artifactLinks: AgentArtifactLinkValidator = createAllowAllArtifactLinkValidator(),
  factories: TestServiceFactoryOptions = {}
) {
  const repository = createMemoryAgentsRepository({
    now: () => testDate,
    ...options,
  })
  const service = createAgentsService({
    artifactLinks,
    createApprovalRequestId:
      factories.createApprovalRequestId ?? createSequenceIdFactory("agent_approval"),
    createArtifactId: createSequenceIdFactory("agent_artifact"),
    createPermissionSnapshotId: createSequenceIdFactory("agent_perm"),
    createProfileId: createSequenceIdFactory("agent_profile"),
    createRunId: createSequenceIdFactory("agent_run"),
    createStepId: createSequenceIdFactory("agent_step"),
    createToolInvocationId:
      factories.createToolInvocationId ?? createSequenceIdFactory("agent_tool"),
    cursorSigningKey: "agent-run-cursor-test-signing-key-1234567890",
    audit,
    getRepository: () => repository,
    now: factories.now ?? (() => testDate),
    persistenceMode: "direct",
    tools: createToolsService({ tools: createTestTools() }),
  })

  return {
    audit,
    repository,
    service,
  }
}

function createAllowAllArtifactLinkValidator(): AgentArtifactLinkValidator {
  return createAgentArtifactLinkValidator({
    document: (input) => Effect.succeed({ organizationId: input.organizationId }),
    exportArtifact: (input) =>
      Effect.succeed({
        organizationId: input.organizationId,
        workspaceId: input.workspaceId,
      }),
    storageObject: (input) => Effect.succeed({ organizationId: input.organizationId }),
  })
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

function createFailingAuditService(): AuditService {
  const fail = () =>
    Effect.fail(
      new AuditInputError({
        field: "organizationId",
        message: "Audit write failed.",
      })
    )

  return {
    checkHealthEffect: () =>
      Effect.succeed({
        ok: true,
        packageName: "@repo/audit",
      }),
    getResourceTimelineEffect: fail,
    listAuditEventsEffect: fail,
    recordAuditEventEffect: fail,
  } satisfies AuditService
}

function startBasicRunEffect(service: ReturnType<typeof createAgentsService>) {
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

function createSequenceIdFactory(prefix: string) {
  let sequence = 0

  return () => {
    sequence += 1

    return `${prefix}_${sequence}`
  }
}
