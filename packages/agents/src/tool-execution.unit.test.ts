import { assert, describe, it } from "@effect/vitest"
import { Effect, Exit } from "effect"
import { z } from "zod/v4"

import type { AccessPermissionGrant } from "@repo/access"
import { executeAgentToolEffect } from "@repo/agents"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import {
  createRegisteredTool,
  createToolsService,
  defineTool,
  type ToolDefinition,
  type ToolExecutionContext,
  type ToolExecutionRequest,
  type ToolNeedsApproval,
} from "@repo/tools"

import type { AgentOrganizationContext } from "./agents.js"
import {
  AgentsInputError,
  AgentsRepositoryError,
  AgentsStateError,
  AgentsToolApprovalRequiredError,
  AgentsToolExecutionError,
  AgentsToolExecutionLedgerError,
} from "./errors.js"
import { createAgentsService, type AgentsService } from "./service.js"
import { createInvocationHash } from "./service/tool-policy.js"
import { createMemoryAgentsRepository } from "./testing/repository.js"
import { prepareAgentToolApprovalEffect } from "./tool-execution.js"

const testDate = new Date("2026-01-01T00:00:00.000Z")

const context = {
  actor: { id: "user_1", type: "user" },
  authorization: {
    actor: {
      organizationId: "org_1",
      type: "user",
      userId: "user_1",
      workspaceId: "workspace_1",
    },
    permissionGrants: createPermissionGrants(),
  },
  organizationId: "org_1",
  workspaceId: "workspace_1",
} satisfies AgentOrganizationContext

const executionContext = {
  actor: { id: "agent_run_1", type: "agent" },
  agentRunId: "agent_run_1",
  organizationId: "org_1",
  workspaceId: "workspace_1",
} satisfies ToolExecutionContext

describe("executeAgentToolEffect", () => {
  it.effect("persists pending before product execution and completes the same invocation", () =>
    Effect.gen(function* () {
      let statusDuringExecution: string | null = null
      let authorizationDuringExecution: ToolExecutionContext["authorization"]
      let readInvocationStatus: () => string | null = () => null
      const productAuditRepository = createMemoryAuditEventRepository({ now: () => testDate })
      const productAudit = createAuditService({
        createId: createSequenceIdFactory("product_audit"),
        getRepository: () => productAuditRepository,
        now: () => testDate,
      })
      const definition = createDefinition((request) =>
        Effect.gen(function* () {
          authorizationDuringExecution = request.context.authorization
          statusDuringExecution = readInvocationStatus()
          yield* productAudit.recordAuditEventEffect({
            action: "product.export.created",
            actor: context.actor,
            organizationId: context.organizationId,
            outcome: "success",
            resource: { id: "export_1", type: "export_artifact" },
          })
          return { exportId: "export_1" }
        })
      )
      const fixture = yield* createFixtureEffect(definition)
      readInvocationStatus = () => fixture.repository.listToolInvocations()[0]?.status ?? null
      const result = yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        context,
        definition,
        executionContext,
        input: { title: "Evidence Packet" },
        now: () => testDate,
        toolCallId: "tool_call_1",
      })
      const invocations = fixture.repository.listToolInvocations()
      const auditEvents = yield* fixture.audit.listAuditEventsEffect({
        limit: 20,
        organizationId: context.organizationId,
      })
      const productAuditEvents = yield* productAudit.listAuditEventsEffect({
        limit: 20,
        organizationId: context.organizationId,
      })

      assert.strictEqual(statusDuringExecution, "running")
      assert.deepStrictEqual(authorizationDuringExecution, {
        actor: {
          agentProfileId: null,
          agentRunId: fixture.runId,
          organizationId: context.organizationId,
          type: "agent",
          workspaceId: context.workspaceId,
        },
        allowedActionIds: ["test_export.create"],
        permissionGrants: [{ permissions: ["create"], resource: "test_export" }],
      })
      assert.strictEqual(invocations.length, 1)
      assert.strictEqual(result.toolInvocation.id, invocations[0]?.id)
      assert.strictEqual(result.toolInvocation.toolCallId, "tool_call_1")
      assert.strictEqual(result.toolInvocation.status, "completed")
      assert.strictEqual(result.toolInvocation.inputHash?.startsWith("sha256:"), true)
      assert.strictEqual(result.toolInvocation.outputHash?.startsWith("sha256:"), true)
      assert.deepStrictEqual(result.output, { exportId: "export_1" })
      assert.deepStrictEqual(result.toolInvocation.redactedInputJson, {
        present: true,
        toolCallId: "tool_call_1",
        toolId: "test.create_export",
      })
      assert.deepStrictEqual(result.toolInvocation.redactedOutputJson, {
        present: true,
        toolCallId: "tool_call_1",
        toolId: "test.create_export",
      })
      assert.strictEqual(
        auditEvents.filter(({ action }) => action === "agent.tool.invoked").length,
        3
      )
      assert.strictEqual(
        auditEvents.filter(({ action }) => action === "product.export.created").length,
        0
      )
      assert.strictEqual(
        productAuditEvents.filter(({ action }) => action === "product.export.created").length,
        1
      )
      assert.strictEqual(fixture.repository.listSteps().length, 0)
      assert.strictEqual(fixture.repository.listArtifacts().length, 0)
      assert.strictEqual(fixture.repository.listRuns()[0]?.status, "running")
    })
  )

  it.effect("executes the registered tool when a caller supplies a different implementation", () =>
    Effect.gen(function* () {
      let registeredExecutionCount = 0
      let callerExecutionCount = 0
      const registeredDefinition = createDefinition(() =>
        Effect.sync(() => {
          registeredExecutionCount += 1
          return { exportId: "export_registered" }
        })
      )
      const callerDefinition = createDefinition(() =>
        Effect.sync(() => {
          callerExecutionCount += 1
          return { exportId: "export_caller" }
        })
      )
      const fixture = yield* createFixtureEffect(registeredDefinition)
      const result = yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        context,
        definition: callerDefinition,
        executionContext,
        input: { title: "Evidence Packet" },
        toolCallId: "tool_call_registry_authority",
      })

      assert.strictEqual(registeredExecutionCount, 1)
      assert.strictEqual(callerExecutionCount, 0)
      assert.deepStrictEqual(result.output, { exportId: "export_registered" })
    })
  )

  it.effect("rejects a caller definition with a different output contract", () =>
    Effect.gen(function* () {
      let registeredExecutionCount = 0
      let callerExecutionCount = 0
      const registeredDefinition = createDefinition(() =>
        Effect.sync(() => {
          registeredExecutionCount += 1
          return { exportId: "export_registered" }
        })
      )
      const callerDefinition = defineTool({
        executeEffect: () =>
          Effect.sync(() => {
            callerExecutionCount += 1
            return { receiptId: "receipt_caller" }
          }),
        id: "test.create_export",
        inputSchema: createExportInputSchema,
        outputSchema: z.object({ receiptId: z.string() }),
        requiredPermissions: [{ permissions: ["create"], resource: "test_export" }],
        strict: true,
      })
      const fixture = yield* createFixtureEffect(registeredDefinition)
      const error = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: fixture.service,
          context,
          definition: callerDefinition,
          executionContext,
          input: { title: "Evidence Packet" },
          toolCallId: "tool_call_output_contract",
        })
      )

      assert.instanceOf(error, AgentsInputError)
      assert.strictEqual(error.field, "definition")
      assert.strictEqual(registeredExecutionCount, 0)
      assert.strictEqual(callerExecutionCount, 0)
      assert.strictEqual(fixture.repository.listToolInvocations().length, 0)
    })
  )

  it.effect("derives the product execution actor from the authorized run", () =>
    Effect.gen(function* () {
      let productActor: ToolExecutionContext["actor"]
      const definition = createDefinition((request) => {
        productActor = request.context.actor
        return Effect.succeed({ exportId: "export_1" })
      })
      const fixture = yield* createFixtureEffect(definition)

      yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        context,
        definition,
        executionContext: {
          ...executionContext,
          actor: { id: "user_untrusted", type: "user" },
        },
        input: { title: "Evidence Packet" },
        toolCallId: "tool_call_authoritative_actor",
      })

      assert.deepStrictEqual(productActor, { id: fixture.runId, type: "agent" })
    })
  )

  it.effect("derives product audit linkage from the authorized run", () =>
    Effect.gen(function* () {
      let productContext: ToolExecutionContext | undefined
      const definition = createDefinition((request) => {
        productContext = request.context
        return Effect.succeed({ exportId: "export_1" })
      })
      const fixture = yield* createFixtureEffect(definition, {
        workflowRunId: "workflow_run_authorized",
      })

      yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        context,
        definition,
        executionContext: {
          ...executionContext,
          workflowRunId: "workflow_run_untrusted",
        },
        input: { title: "Evidence Packet" },
        toolCallId: "tool_call_authoritative_linkage",
      })

      assert.strictEqual(productContext?.workflowRunId, "workflow_run_authorized")
    })
  )

  it.effect("persists only explicit redacted summaries when callers provide them", () =>
    Effect.gen(function* () {
      const definition = createDefinition(() => Effect.succeed({ exportId: "export_secret" }))
      const fixture = yield* createFixtureEffect(definition)
      const result = yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        context,
        definition,
        executionContext,
        input: { title: "raw-secret-title" },
        redactedInputJson: { fields: ["title"] },
        redactedOutputJson: { resourceType: "export_artifact" },
        toolCallId: "tool_call_redacted",
      })
      const persisted = JSON.stringify({
        input: result.toolInvocation.redactedInputJson,
        output: result.toolInvocation.redactedOutputJson,
      })

      assert.deepStrictEqual(result.toolInvocation.redactedInputJson, { fields: ["title"] })
      assert.deepStrictEqual(result.toolInvocation.redactedOutputJson, {
        resourceType: "export_artifact",
      })
      assert.notInclude(persisted, "raw-secret-title")
      assert.notInclude(persisted, "export_secret")
    })
  )

  it.effect("rejects execution scope mismatches before ledger or product writes", () =>
    Effect.gen(function* () {
      let executionCount = 0
      const definition = createDefinition(() =>
        Effect.sync(() => {
          executionCount += 1
          return { exportId: "export_1" }
        })
      )
      const cases = [
        {
          context,
          executionContext: { ...executionContext, organizationId: "org_2" },
          errorTag: "AgentsScopeMismatchError",
          name: "organization",
        },
        {
          context,
          executionContext: { ...executionContext, workspaceId: null },
          errorTag: "AgentsScopeMismatchError",
          name: "workspace value to null",
        },
        {
          context: { ...context, workspaceId: null },
          executionContext,
          errorTag: "AgentsScopeMismatchError",
          name: "workspace null to value",
        },
        {
          context,
          executionContext: { ...executionContext, agentRunId: "agent_run_other" },
          errorTag: "AgentsLinkMismatchError",
          name: "agent run",
        },
      ] as const

      for (const mismatch of cases) {
        const fixture = yield* createFixtureEffect(definition)
        const error = yield* Effect.flip(
          executeAgentToolEffect({
            agentRunId: fixture.runId,
            agents: fixture.service,
            context: mismatch.context,
            definition,
            executionContext: mismatch.executionContext,
            input: { title: "Evidence Packet" },
            toolCallId: `tool_call_${mismatch.name}`,
          })
        )

        assert.strictEqual(error._tag, mismatch.errorTag)
        assert.strictEqual(fixture.repository.listToolInvocations().length, 0)
      }

      assert.strictEqual(executionCount, 0)
    })
  )

  it.effect("records a sanitized failure and surfaces the product cause", () =>
    Effect.gen(function* () {
      const productError = new Error("provider rejected sk_test_super_secret")
      const definition = createDefinition(() => Effect.fail(productError))
      const fixture = yield* createFixtureEffect(definition)
      const error = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: fixture.service,
          context,
          definition,
          executionContext,
          input: { title: "Evidence Packet" },
          now: () => testDate,
          toolCallId: "tool_call_failure",
        })
      )
      const invocation = fixture.repository.listToolInvocations()[0]

      assert.instanceOf(error, AgentsToolExecutionError)
      assert.strictEqual(error.cause, productError)
      assert.strictEqual(error.toolInvocationId, invocation?.id)
      assert.strictEqual(invocation?.status, "failed")
      assert.strictEqual(invocation?.toolCallId, "tool_call_failure")
      assert.notInclude(invocation?.errorMessage ?? "", "sk_test_super_secret")
    })
  )

  it.effect("fails before product execution when the pending write fails", () =>
    Effect.gen(function* () {
      let executionCount = 0
      const definition = createDefinition(() =>
        Effect.sync(() => {
          executionCount += 1
          return { exportId: "export_1" }
        })
      )
      const fixture = yield* createFixtureEffect(definition)
      const agents = failRecordCall(fixture.service, 1)
      const error = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents,
          context,
          definition,
          executionContext,
          input: { title: "Evidence Packet" },
          toolCallId: "tool_call_pending_failure",
        })
      )

      assert.instanceOf(error, AgentsToolExecutionLedgerError)
      assert.strictEqual(error.stage, "pending")
      assert.isNull(error.executionCause)
      assert.strictEqual(executionCount, 0)
      assert.strictEqual(fixture.repository.listToolInvocations().length, 0)
    })
  )

  it.effect("preserves both causes when failure recording also fails", () =>
    Effect.gen(function* () {
      const productError = new Error("product failed")
      const definition = createDefinition(() => Effect.fail(productError))
      const fixture = yield* createFixtureEffect(definition)
      const error = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: failRecordCall(fixture.service, 2),
          context,
          definition,
          executionContext,
          input: { title: "Evidence Packet" },
          toolCallId: "tool_call_double_failure",
        })
      )

      assert.instanceOf(error, AgentsToolExecutionLedgerError)
      assert.strictEqual(error.stage, "failed")
      assert.strictEqual(error.executionCause, productError)
      assert.strictEqual(fixture.repository.listToolInvocations()[0]?.status, "running")
    })
  )

  it.effect("fails loud when completed-state persistence fails", () =>
    Effect.gen(function* () {
      let executionCount = 0
      const definition = createDefinition(() =>
        Effect.sync(() => {
          executionCount += 1
          return { exportId: "export_1" }
        })
      )
      const fixture = yield* createFixtureEffect(definition)
      const error = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: failRecordCall(fixture.service, 2),
          context,
          definition,
          executionContext,
          input: { title: "Evidence Packet" },
          toolCallId: "tool_call_completed_failure",
        })
      )

      assert.instanceOf(error, AgentsToolExecutionLedgerError)
      assert.strictEqual(error.stage, "completed")
      assert.isNull(error.executionCause)
      assert.strictEqual(executionCount, 1)
      assert.strictEqual(fixture.repository.listToolInvocations()[0]?.status, "running")

      const replayError = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: fixture.service,
          context,
          definition,
          executionContext,
          input: { title: "Evidence Packet" },
          toolCallId: "tool_call_completed_failure",
        })
      )

      assert.instanceOf(replayError, AgentsStateError)
      assert.strictEqual(replayError.status, "running")
      assert.strictEqual(executionCount, 1)
    })
  )

  it.effect("blocks unresolved approval and resumes the same approved call", () =>
    Effect.gen(function* () {
      let executionCount = 0
      const definition = createDefinition(
        () =>
          Effect.sync(() => {
            executionCount += 1
            return { exportId: "export_approved" }
          }),
        true
      )
      const fixture = yield* createFixtureEffect(definition)
      const firstError = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: fixture.service,
          approvalRequired: true,
          context,
          definition,
          executionContext,
          input: { apiToken: "reviewed", title: "Approved Packet" },
          toolCallId: "tool_call_approval",
        })
      )
      const requested = yield* fixture.service.requestAgentToolApprovalEffect(context, {
        agentRunId: fixture.runId,
        input: { apiToken: "reviewed", title: "Approved Packet" },
        redactedInputJson: { title: "Approved Packet" },
        reason: "Test approval is required.",
        toolCallId: "tool_call_approval",
        toolId: definition.id,
        toolName: definition.toolName,
      })

      yield* fixture.service.resolveAgentApprovalEffect(context, {
        approvalRequestId: requested.approval.id,
        status: "approved",
      })

      const approvedInputHash = fixture.repository.listToolInvocations()[0]?.inputHash
      const changedInputError = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: fixture.service,
          approvalRequired: true,
          context,
          definition,
          executionContext,
          input: { apiToken: "replacement", title: "Approved Packet" },
          toolCallId: "tool_call_approval",
        })
      )

      assert.instanceOf(changedInputError, AgentsInputError)
      assert.strictEqual(executionCount, 0)
      assert.strictEqual(fixture.repository.listToolInvocations()[0]?.status, "pending")
      assert.strictEqual(fixture.repository.listToolInvocations()[0]?.inputHash, approvedInputHash)

      const result = yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        approvalRequired: true,
        context,
        definition,
        executionContext,
        input: { apiToken: "reviewed", title: "Approved Packet" },
        toolCallId: "tool_call_approval",
      })

      assert.instanceOf(firstError, AgentsToolApprovalRequiredError)
      assert.strictEqual(executionCount, 1)
      assert.strictEqual(result.toolInvocation.id, requested.toolInvocation.id)
      assert.strictEqual(result.toolInvocation.status, "completed")
      assert.deepStrictEqual(result.toolInvocation.redactedInputJson, {
        title: "Approved Packet",
      })
      assert.strictEqual(fixture.repository.listToolInvocations().length, 1)
    })
  )

  it.effect("rejects caller-selected dynamic no-approval decisions", () =>
    Effect.gen(function* () {
      let policyEvaluationCount = 0
      const definition = createDefinition(
        () => Effect.succeed({ exportId: "export_dynamic_policy" }),
        () => {
          policyEvaluationCount += 1
          return true
        }
      )
      const fixture = yield* createFixtureEffect(definition)
      const toolCallId = "tool_call_untrusted_dynamic_policy"
      const recordError = yield* Effect.flip(
        fixture.service.recordAgentToolInvocationEffect(context, {
          agentRunId: fixture.runId,
          approvalRequired: false,
          input: { title: "Restricted Packet" },
          status: "pending",
          toolCallId,
          toolId: definition.id,
          toolName: definition.toolName,
        })
      )
      const executionError = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: fixture.service,
          context,
          definition,
          executionContext,
          input: { title: "Restricted Packet" },
          toolCallId,
        })
      )

      assert.instanceOf(recordError, AgentsInputError)
      assert.instanceOf(executionError, AgentsToolApprovalRequiredError)
      assert.strictEqual(policyEvaluationCount, 1)
      assert.strictEqual(fixture.repository.listToolInvocations()[0]?.approvalRequired, true)
      assert.strictEqual(
        fixture.repository.listToolInvocations()[0]?.status,
        "waiting_for_approval"
      )
    })
  )

  it.effect("moves a pending dynamic invocation to approval when the caller is stricter", () =>
    Effect.gen(function* () {
      let executionCount = 0
      const definition = createDefinition(
        () =>
          Effect.sync(() => {
            executionCount += 1
            return { exportId: "export_caller_approval" }
          }),
        () => false
      )
      const fixture = yield* createFixtureEffect(definition)
      const toolCallId = "tool_call_caller_approval"
      const prepared = yield* prepareAgentToolApprovalEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        context,
        definition,
        executionContext,
        input: { title: "Caller-reviewed Packet" },
        toolCallId,
      })
      const error = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: fixture.service,
          approvalRequired: true,
          context,
          definition,
          executionContext,
          input: { title: "Caller-reviewed Packet" },
          toolCallId,
        })
      )
      const invocation = fixture.repository.listToolInvocations()[0]

      assert.isFalse(prepared.approvalRequired)
      assert.instanceOf(error, AgentsToolApprovalRequiredError)
      assert.strictEqual(executionCount, 0)
      assert.strictEqual(invocation?.approvalRequired, true)
      assert.strictEqual(invocation?.status, "waiting_for_approval")
    })
  )

  it.effect("enforces and preserves dynamic approval from the registered tool", () =>
    Effect.gen(function* () {
      let executionCount = 0
      let policyEvaluationCount = 0
      const definition = createDefinition(
        () =>
          Effect.sync(() => {
            executionCount += 1
            return { exportId: "export_dynamic_approval" }
          }),
        (_input, { messages }) => {
          policyEvaluationCount += 1
          return messages.length === 0
        }
      )
      const fixture = yield* createFixtureEffect(definition)
      const toolCallId = "tool_call_dynamic_approval"
      const error = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: fixture.service,
          approvalRequired: false,
          context,
          definition,
          executionContext,
          input: { title: "Restricted Packet" },
          toolCallId,
        })
      )
      const requested = yield* fixture.service.requestAgentToolApprovalEffect(context, {
        agentRunId: fixture.runId,
        input: { title: "Restricted Packet" },
        reason: "Test approval is required.",
        toolCallId,
        toolId: definition.id,
        toolName: definition.toolName,
      })

      yield* fixture.service.resolveAgentApprovalEffect(context, {
        approvalRequestId: requested.approval.id,
        status: "approved",
      })

      const result = yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        approvalMessages: [{ content: "Approved", role: "user" }],
        approvalRequired: false,
        context,
        definition,
        executionContext,
        input: { title: "Restricted Packet" },
        toolCallId,
      })

      assert.instanceOf(error, AgentsToolApprovalRequiredError)
      assert.strictEqual(policyEvaluationCount, 1)
      assert.strictEqual(executionCount, 1)
      assert.strictEqual(result.toolInvocation.status, "completed")
    })
  )

  it.effect("reuses dynamically approved transformed input for product execution", () =>
    Effect.gen(function* () {
      let transformCount = 0
      let executedTitle: string | null = null
      const inputSchema = z.object({ title: z.string() }).transform(({ title }) => {
        transformCount += 1
        return { title: `${title}:validated` }
      })
      const definition = defineTool({
        executeEffect: ({ input }) => {
          executedTitle = input.title
          return Effect.succeed({ exportId: "export_transformed_input" })
        },
        id: "test.transformed_dynamic_approval",
        inputSchema,
        needsApproval: ({ title }) => title.startsWith("Restricted"),
        outputSchema: createExportOutputSchema,
        requiredPermissions: [{ permissions: ["create"], resource: "test_export" }],
        strict: true,
      })
      const fixture = yield* createFixtureEffect(definition)

      const result = yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        context,
        definition,
        executionContext,
        input: { title: "Public Packet" },
        toolCallId: "tool_call_transformed_dynamic_approval",
      })

      assert.strictEqual(transformCount, 1)
      assert.strictEqual(executedTitle, "Public Packet:validated")
      assert.strictEqual(result.toolInvocation.status, "completed")
    })
  )

  it.effect("derives approval binding from raw input instead of a supplied hash", () =>
    Effect.gen(function* () {
      let executionCount = 0
      const definition = createDefinition(
        () =>
          Effect.sync(() => {
            executionCount += 1
            return { exportId: "export_approved_input" }
          }),
        true
      )
      const fixture = yield* createFixtureEffect(definition)
      const approvedInput = { apiToken: "reviewed", title: "Approved Packet" }
      const changedInput = { apiToken: "replacement", title: "Approved Packet" }
      const changedInputHash = createInvocationHash(
        {
          agentRunId: fixture.runId,
          input: changedInput,
          toolId: definition.id,
        },
        "input",
        undefined
      )
      const toolCallId = "tool_call_supplied_approval_hash"
      const requested = yield* fixture.service.requestAgentToolApprovalEffect(context, {
        agentRunId: fixture.runId,
        input: approvedInput,
        inputHash: changedInputHash,
        reason: "Test approval is required.",
        toolCallId,
        toolId: definition.id,
        toolName: definition.toolName,
      })

      yield* fixture.service.resolveAgentApprovalEffect(context, {
        approvalRequestId: requested.approval.id,
        status: "approved",
      })

      const changedInputError = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: fixture.service,
          approvalRequired: true,
          context,
          definition,
          executionContext,
          input: changedInput,
          toolCallId,
        })
      )
      const result = yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        approvalRequired: true,
        context,
        definition,
        executionContext,
        input: approvedInput,
        toolCallId,
      })

      assert.instanceOf(changedInputError, AgentsInputError)
      assert.notStrictEqual(requested.toolInvocation.inputHash, changedInputHash)
      assert.strictEqual(executionCount, 1)
      assert.strictEqual(result.toolInvocation.status, "completed")
    })
  )

  it.effect("does not conflate approved null and undefined inputs", () =>
    Effect.gen(function* () {
      let executionCount = 0
      const definition = defineTool({
        executeEffect: () =>
          Effect.sync(() => {
            executionCount += 1
            return { exportId: "export_nullable_input" }
          }),
        id: "test.nullable_input",
        inputSchema: z.union([z.null(), z.undefined()]),
        needsApproval: true,
        outputSchema: createExportOutputSchema,
        requiredPermissions: [{ permissions: ["create"], resource: "test_export" }],
        strict: true,
      })
      const fixture = yield* createFixtureEffect(definition)
      const toolCallId = "tool_call_null_approval"
      const requested = yield* fixture.service.requestAgentToolApprovalEffect(context, {
        agentRunId: fixture.runId,
        input: null,
        reason: "Test approval is required.",
        toolCallId,
        toolId: definition.id,
        toolName: definition.toolName,
      })

      yield* fixture.service.resolveAgentApprovalEffect(context, {
        approvalRequestId: requested.approval.id,
        status: "approved",
      })

      const changedInputError = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: fixture.service,
          approvalRequired: true,
          context,
          definition,
          executionContext,
          input: undefined,
          toolCallId,
        })
      )
      const result = yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        approvalRequired: true,
        context,
        definition,
        executionContext,
        input: null,
        toolCallId,
      })

      assert.instanceOf(changedInputError, AgentsInputError)
      assert.strictEqual(executionCount, 1)
      assert.strictEqual(result.toolInvocation.status, "completed")
    })
  )

  it.effect("closes a running invocation after its run completes during product execution", () =>
    Effect.gen(function* () {
      let completeRun: () => Effect.Effect<void, unknown> = () => Effect.void
      const definition = createDefinition(() =>
        Effect.gen(function* () {
          yield* completeRun()
          return { exportId: "export_after_run_completion" }
        })
      )
      const fixture = yield* createFixtureEffect(definition)
      completeRun = () =>
        fixture.service
          .completeAgentRunEffect(context, { agentRunId: fixture.runId })
          .pipe(Effect.asVoid)

      const result = yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        context,
        definition,
        executionContext,
        input: { title: "Evidence Packet" },
        toolCallId: "tool_call_terminal_run_closure",
      })
      const unrelatedClosureError = yield* Effect.flip(
        fixture.service.recordAgentToolInvocationEffect(context, {
          agentRunId: fixture.runId,
          errorMessage: "This invocation was never started.",
          status: "failed",
          toolCallId: "tool_call_terminal_run_unrelated",
          toolId: definition.id,
          toolName: definition.toolName,
        })
      )

      assert.strictEqual(fixture.repository.listRuns()[0]?.status, "completed")
      assert.strictEqual(result.toolInvocation.status, "completed")
      assert.strictEqual(fixture.repository.listToolInvocations()[0]?.status, "completed")
      assert.instanceOf(unrelatedClosureError, AgentsStateError)
    })
  )

  it.effect("preserves explicit undefined input across approval and execution", () =>
    Effect.gen(function* () {
      let executionCount = 0
      const definition = defineTool({
        executeEffect: () =>
          Effect.sync(() => {
            executionCount += 1
            return { exportId: "export_zero_argument" }
          }),
        id: "test.create_zero_argument_export",
        inputSchema: z.undefined(),
        needsApproval: true,
        outputSchema: createExportOutputSchema,
        requiredActionIds: ["test_export.create"],
        requiredPermissions: [{ permissions: ["create"], resource: "test_export" }],
      })
      const fixture = yield* createFixtureEffect(definition)
      const toolCallId = "tool_call_undefined_approval"

      const firstError = yield* Effect.flip(
        executeAgentToolEffect({
          agentRunId: fixture.runId,
          agents: fixture.service,
          approvalRequired: true,
          context,
          definition,
          executionContext,
          input: undefined,
          toolCallId,
        })
      )
      const requested = yield* fixture.service.requestAgentToolApprovalEffect(context, {
        agentRunId: fixture.runId,
        input: undefined,
        reason: "Zero-argument export requires approval.",
        toolCallId,
        toolId: definition.id,
        toolName: definition.toolName,
      })

      yield* fixture.service.resolveAgentApprovalEffect(context, {
        approvalRequestId: requested.approval.id,
        status: "approved",
      })

      const result = yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        approvalRequired: true,
        context,
        definition,
        executionContext,
        input: undefined,
        toolCallId,
      })

      assert.instanceOf(firstError, AgentsToolApprovalRequiredError)
      assert.strictEqual(executionCount, 1)
      assert.strictEqual(result.toolInvocation.id, requested.toolInvocation.id)
      assert.strictEqual(result.toolInvocation.status, "completed")
    })
  )

  it.effect("preserves a registered output schema transformation without applying it twice", () =>
    Effect.gen(function* () {
      const definition = defineTool({
        executeEffect: () => Effect.succeed({ exportId: "export_transformed" }),
        id: "test.create_transformed_export",
        inputSchema: createExportInputSchema,
        outputSchema: createExportOutputSchema.transform((output) => ({
          exportId: `${output.exportId}:validated`,
        })),
        requiredActionIds: ["test_export.create"],
        requiredPermissions: [{ permissions: ["create"], resource: "test_export" }],
      })
      const fixture = yield* createFixtureEffect(definition)

      const result = yield* executeAgentToolEffect({
        agentRunId: fixture.runId,
        agents: fixture.service,
        context,
        definition,
        executionContext,
        input: { title: "Evidence Packet" },
        toolCallId: "tool_call_transformed_output",
      })

      assert.deepStrictEqual(result.output, {
        exportId: "export_transformed:validated",
      })
    })
  )

  it.effect("rejects terminal toolCallId replays before product execution", () =>
    Effect.gen(function* () {
      let executionCount = 0
      const definition = createDefinition(() =>
        Effect.sync(() => {
          executionCount += 1
          return { exportId: "export_replayed" }
        })
      )
      const fixture = yield* createFixtureEffect(definition)
      const terminalStatuses = ["completed", "failed", "denied", "canceled"] as const

      for (const status of terminalStatuses) {
        const toolCallId = `tool_call_terminal_${status}`
        yield* fixture.service.recordAgentToolInvocationEffect(context, {
          agentRunId: fixture.runId,
          ...(status === "failed" ? { errorMessage: "Product execution failed." } : {}),
          input: { title: "Evidence Packet" },
          status,
          toolCallId,
          toolId: definition.id,
          toolName: definition.toolName,
        })

        const error = yield* Effect.flip(
          executeAgentToolEffect({
            agentRunId: fixture.runId,
            agents: fixture.service,
            context,
            definition,
            executionContext,
            input: { title: "Evidence Packet" },
            toolCallId,
          })
        )

        assert.instanceOf(error, AgentsStateError)
        assert.strictEqual(error.status, status)
      }

      assert.strictEqual(executionCount, 0)
      assert.strictEqual(fixture.repository.listToolInvocations().length, terminalStatuses.length)
    })
  )

  it.effect("allows only one concurrent claim of a pending invocation", () =>
    Effect.gen(function* () {
      const definition = createDefinition(() => Effect.succeed({ exportId: "export_1" }))
      const fixture = yield* createFixtureEffect(definition)
      const toolCallId = "tool_call_concurrent_claim"
      yield* fixture.service.recordAgentToolInvocationEffect(context, {
        agentRunId: fixture.runId,
        input: { title: "Evidence Packet" },
        status: "pending",
        toolCallId,
        toolId: definition.id,
        toolName: definition.toolName,
      })
      const claim = fixture.service.claimAgentToolInvocationEffect(context, {
        agentRunId: fixture.runId,
        toolCallId,
        toolId: definition.id,
        toolName: definition.toolName,
      })
      const results = yield* Effect.all([claim.pipe(Effect.exit), claim.pipe(Effect.exit)], {
        concurrency: "unbounded",
      })
      const successes = results.filter(Exit.isSuccess)
      const failures = results.filter(Exit.isFailure)

      assert.strictEqual(successes.length, 1)
      assert.strictEqual(failures.length, 1)
      assert.strictEqual(fixture.repository.listToolInvocations()[0]?.status, "running")
    })
  )
})

const createExportInputSchema = z.object({
  apiToken: z.string().optional(),
  title: z.string(),
})
const createExportOutputSchema = z.object({ exportId: z.string() })

type CreateExportInput = z.infer<typeof createExportInputSchema>

function createDefinition<TError>(
  execute: (
    request: ToolExecutionRequest<CreateExportInput>
  ) => Effect.Effect<{ readonly exportId: string }, TError>,
  needsApproval: ToolNeedsApproval<CreateExportInput> = false
) {
  return defineTool({
    executeEffect: execute,
    id: "test.create_export",
    inputSchema: createExportInputSchema,
    needsApproval,
    outputSchema: createExportOutputSchema,
    requiredActionIds: ["test_export.create"],
    requiredPermissions: [{ permissions: ["create"], resource: "test_export" }],
    strict: true,
  })
}

function createFixtureEffect<TInput, TError>(
  definition: ToolDefinition<TInput, { exportId: string }, TError>,
  runInput: { readonly workflowRunId?: string | null } = {}
) {
  return Effect.gen(function* () {
    const repository = createMemoryAgentsRepository({ now: () => testDate })
    const auditRepository = createMemoryAuditEventRepository({ now: () => testDate })
    const audit = createAuditService({
      createId: createSequenceIdFactory("audit"),
      getRepository: () => auditRepository,
      now: () => testDate,
    })
    const service = createAgentsService({
      audit,
      createApprovalRequestId: createSequenceIdFactory("agent_approval"),
      createPermissionSnapshotId: createSequenceIdFactory("agent_permission"),
      createRunId: createSequenceIdFactory("agent_run"),
      createToolInvocationId: createSequenceIdFactory("agent_tool"),
      getRepository: () => repository,
      now: () => testDate,
      persistenceMode: "direct",
      tools: createToolsService({ tools: [createRegisteredTool(definition)] }),
    })
    const started = yield* service.startAgentRunEffect(context, {
      allowedToolIds: [definition.id],
      modelProfile: "fast",
      objective: "Create a product export through the test tool.",
      origin: "api",
      permissions: ["test_export:create"],
      workspaceId: "workspace_1",
      ...runInput,
    })

    return {
      audit,
      repository,
      runId: started.run.id,
      service,
    }
  })
}

function failRecordCall(service: AgentsService, failingCall: number): AgentsService {
  let callCount = 0

  return {
    ...service,
    recordAgentToolInvocationEffect: (recordContext, input) => {
      callCount += 1

      return callCount === failingCall
        ? Effect.fail(
            new AgentsRepositoryError({
              cause: new Error("ledger unavailable"),
              operation: "recordAgentToolInvocation",
            })
          )
        : service.recordAgentToolInvocationEffect(recordContext, input)
    },
  }
}

function createPermissionGrants(): readonly AccessPermissionGrant[] {
  return [
    { permissions: ["create", "update"], resource: "agent_approval" },
    { permissions: ["create", "read", "update"], resource: "agent_run" },
    { permissions: ["invoke"], resource: "agent_tool" },
    { permissions: ["create"], resource: "test_export" },
  ]
}

function createSequenceIdFactory(prefix: string) {
  let sequence = 0

  return () => {
    sequence += 1
    return `${prefix}_${sequence}`
  }
}
