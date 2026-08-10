import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  auditEvent,
  agentApprovalRequest,
  agentArtifact,
  agentProfile,
  agentRun,
  agentRunStep,
  agentToolInvocation,
  organization,
} from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { createToolsService, type RegisteredTool } from "@repo/tools"
import type { AccessPermissionGrant } from "@repo/access"

import type { AgentOrganizationContext } from "./agents.js"
import { agentAuditActions } from "./audit/index.js"
import { AgentsArtifactLinkNotFoundError, AgentsAuditRecordError } from "./errors.js"
import { createDrizzleAgentsRepository } from "./repository/index.js"
import { createAgentsService, type CreateAgentsServiceOptions } from "./service/index.js"
import { createAgentArtifactLinkValidator } from "./service/artifact-links.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdOrganizationIds: string[] = []

const testDate = new Date("2026-05-23T18:00:00.000Z")

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })

  createdOrganizationIds.length = 0
})

describe("agents service transaction integration", () => {
  it("commits agent run creation and required audit together", async () => {
    const context = await createTestContext("run_commit")
    const service = createDbBackedTestService()

    const profile = await Effect.runPromise(
      service.createAgentProfileEffect(context, {
        defaultModelProfile: "reasoning",
        name: "Research Agent",
        slug: "research",
      })
    )
    const started = await Effect.runPromise(
      service.startAgentRunEffect(context, {
        agentProfileId: profile.id,
        allowedToolIds: ["weather.lookup"],
        objective: "Check local weather.",
        origin: "chat",
        permissions: ["weather:read"],
      })
    )
    const persistedRun = await getAgentRun(started.run.id, context.organizationId)
    const runAuditEvents = await listAgentAuditEvents(started.run.id, context.organizationId)

    expect(persistedRun?.id).toBe(started.run.id)
    expect(started.permissionSnapshot.agentRunId).toBe(started.run.id)
    expect(runAuditEvents.map((event) => event.action)).toEqual([agentAuditActions.runStarted])
  })

  it("rolls back profile creation when required audit fails", async () => {
    const context = await createTestContext("profile_rollback")
    const service = createDbBackedTestService({
      createProfileId: () => " ",
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createAgentProfileEffect(context, {
          defaultModelProfile: "reasoning",
          name: "Broken Agent",
          slug: "broken",
        })
      )
    )
    const persistedProfile = await getAgentProfile(" ", context.organizationId)
    const auditEvents = await listOrganizationAuditEvents(context.organizationId)

    expect(error).toBeInstanceOf(AgentsAuditRecordError)
    expect(persistedProfile).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back run creation and permission snapshot when required audit fails", async () => {
    const context = await createTestContext("run_rollback")
    const service = createDbBackedTestService({
      createRunId: () => " ",
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.startAgentRunEffect(context, {
          allowedToolIds: ["weather.lookup"],
          modelProfile: "fast",
          objective: "Check local weather.",
          origin: "chat",
          permissions: ["weather:read"],
        })
      )
    )
    const persistedRun = await getAgentRun(" ", context.organizationId)
    const auditEvents = await listOrganizationAuditEvents(context.organizationId)

    expect(error).toBeInstanceOf(AgentsAuditRecordError)
    expect(persistedRun).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back tool approval request state when required audit fails", async () => {
    const context = await createTestContext("approval_rollback")
    const setupService = createDbBackedTestService()
    const started = await Effect.runPromise(startBillingRunEffect(setupService, context))
    const service = createDbBackedTestService({
      createApprovalRequestId: () => " ",
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.requestAgentToolApprovalEffect(context, {
          agentRunId: started.run.id,
          input: {
            amount: 100,
          },
          reason: "Billing tools require approval.",
          redactedInputJson: {
            amount: 100,
          },
          toolCallId: "tool_call_approval_rollback",
          toolId: "billing.charge",
          toolName: "billing_charge",
        })
      )
    )
    const persistedRun = await getAgentRun(started.run.id, context.organizationId)
    const persistedToolInvocation = await getAgentToolInvocationByToolCallId(
      "tool_call_approval_rollback",
      context.organizationId
    )
    const persistedApproval = await getAgentApprovalRequest(" ", context.organizationId)
    const auditEvents = await listAuditEventsByAction({
      action: agentAuditActions.approvalRequested,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(AgentsAuditRecordError)
    expect(persistedRun?.status).toBe("running")
    expect(persistedToolInvocation).toBeNull()
    expect(persistedApproval).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back step recording when required audit fails", async () => {
    const context = await createTestContext("step_rollback")
    const setupService = createDbBackedTestService()
    const started = await Effect.runPromise(startWeatherRunEffect(setupService, context))
    const service = createDbBackedTestService({
      createStepId: () => " ",
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.recordAgentStepEffect(context, {
          agentRunId: started.run.id,
          kind: "model_call",
          sequence: 1,
          status: "completed",
          title: "Summarize plan",
        })
      )
    )
    const persistedStep = await getAgentRunStep(" ", context.organizationId)
    const auditEvents = await listAuditEventsByAction({
      action: agentAuditActions.runStepRecorded,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(AgentsAuditRecordError)
    expect(persistedStep).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back tool invocation recording when required audit fails", async () => {
    const context = await createTestContext("tool_rollback")
    const setupService = createDbBackedTestService()
    const started = await Effect.runPromise(startWeatherRunEffect(setupService, context))
    const service = createDbBackedTestService({
      createToolInvocationId: () => " ",
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.recordAgentToolInvocationEffect(context, {
          agentRunId: started.run.id,
          output: {
            forecast: "sunny",
          },
          redactedOutputJson: {
            forecast: "sunny",
          },
          status: "completed",
          toolCallId: "tool_call_tool_rollback",
          toolId: "weather.lookup",
          toolName: "weather_lookup",
        })
      )
    )
    const persistedToolInvocation = await getAgentToolInvocation(" ", context.organizationId)
    const auditEvents = await listAuditEventsByAction({
      action: agentAuditActions.toolInvoked,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(AgentsAuditRecordError)
    expect(persistedToolInvocation).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back approval resolution state when required audit fails", async () => {
    const context = await createTestContext("approval_resolve_rollback")
    const setupService = createDbBackedTestService()
    const started = await Effect.runPromise(startWeatherRunEffect(setupService, context))

    await createBlankIdApprovalFixture(context, started.run.id)

    const service = createDbBackedTestService()
    const error = await Effect.runPromise(
      Effect.flip(
        service.resolveAgentApprovalEffect(context, {
          approvalRequestId: " ",
          status: "approved",
        })
      )
    )
    const persistedApproval = await getAgentApprovalRequest(" ", context.organizationId)
    const auditEvents = await listAuditEventsByAction({
      action: agentAuditActions.approvalResolved,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(AgentsAuditRecordError)
    expect(persistedApproval?.status).toBe("pending")
    expect(persistedApproval?.resolvedAt).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back artifact recording when required audit fails", async () => {
    const context = await createTestContext("artifact_rollback")
    const setupService = createDbBackedTestService()
    const started = await Effect.runPromise(startWeatherRunEffect(setupService, context))
    const service = createDbBackedTestService({
      createArtifactId: () => " ",
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.recordAgentArtifactEffect(context, {
          agentRunId: started.run.id,
          artifactType: "summary",
          resourceId: "summary_1",
          resourceType: "agent_summary",
        })
      )
    )
    const persistedArtifact = await getAgentArtifact(" ", context.organizationId)
    const auditEvents = await listAuditEventsByAction({
      action: agentAuditActions.artifactRecorded,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(AgentsAuditRecordError)
    expect(persistedArtifact).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("writes no artifact or audit event when owner link validation is denied", async () => {
    const context = await createTestContext("artifact_link_denied")
    const setupService = createDbBackedTestService()
    const started = await Effect.runPromise(startWeatherRunEffect(setupService, context))
    const service = createDbBackedTestService({
      artifactLinks: createAgentArtifactLinkValidator({
        exportArtifact: () => Effect.succeed(null),
      }),
      createArtifactId: () => "agent_artifact_link_denied",
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.recordAgentArtifactEffect(context, {
          agentRunId: started.run.id,
          artifactType: "markdown_export",
          resourceId: "export_foreign",
          resourceType: "export_artifact",
        })
      )
    )
    const persistedArtifact = await getAgentArtifact(
      "agent_artifact_link_denied",
      context.organizationId
    )
    const auditEvents = await listAuditEventsByAction({
      action: agentAuditActions.artifactRecorded,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(AgentsArtifactLinkNotFoundError)
    expect(persistedArtifact).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back completed run status when required audit fails", async () => {
    const context = await createTestContext("complete_rollback")
    await createBlankIdRunFixture(context)
    const service = createDbBackedTestService()

    const error = await Effect.runPromise(
      Effect.flip(
        service.completeAgentRunEffect(context, {
          agentRunId: " ",
        })
      )
    )
    const persistedRun = await getAgentRun(" ", context.organizationId)
    const auditEvents = await listAuditEventsByAction({
      action: agentAuditActions.runCompleted,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(AgentsAuditRecordError)
    expect(persistedRun?.status).toBe("running")
    expect(persistedRun?.completedAt).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back failed run status when required audit fails", async () => {
    const context = await createTestContext("fail_rollback")
    await createBlankIdRunFixture(context)
    const service = createDbBackedTestService()

    const error = await Effect.runPromise(
      Effect.flip(
        service.failAgentRunEffect(context, {
          agentRunId: " ",
          errorCode: "provider_error",
          errorMessage: "The model provider failed.",
        })
      )
    )
    const persistedRun = await getAgentRun(" ", context.organizationId)
    const auditEvents = await listAuditEventsByAction({
      action: agentAuditActions.runFailed,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(AgentsAuditRecordError)
    expect(persistedRun?.status).toBe("running")
    expect(persistedRun?.failedAt).toBeNull()
    expect(persistedRun?.errorCode).toBeNull()
    expect(persistedRun?.errorMessage).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back canceled run status when required audit fails", async () => {
    const context = await createTestContext("cancel_rollback")
    await createBlankIdRunFixture(context)
    const service = createDbBackedTestService()

    const error = await Effect.runPromise(
      Effect.flip(
        service.cancelAgentRunEffect(context, {
          agentRunId: " ",
          errorCode: "user_canceled",
          errorMessage: "The user canceled the run.",
        })
      )
    )
    const persistedRun = await getAgentRun(" ", context.organizationId)
    const auditEvents = await listAuditEventsByAction({
      action: agentAuditActions.runCanceled,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(AgentsAuditRecordError)
    expect(persistedRun?.status).toBe("running")
    expect(persistedRun?.canceledAt).toBeNull()
    expect(persistedRun?.errorCode).toBeNull()
    expect(persistedRun?.errorMessage).toBeNull()
    expect(auditEvents).toEqual([])
  })
})

async function createTestContext(label: string): Promise<AgentOrganizationContext> {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_agents_service_${label}_${runId}`,
    slug: `agents-service-${label}-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)

  return {
    actor: {
      id: `user_agents_service_${runId}`,
      type: "user",
    },
    authorization: {
      actor: {
        organizationId: organizationRecord.id,
        type: "user",
        userId: `user_agents_service_${runId}`,
      },
      permissionGrants: createTestPermissionGrants(),
    },
    correlationId: `corr_agents_service_${runId}`,
    organizationId: organizationRecord.id,
    requestId: `req_agents_service_${runId}`,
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

type CreateDbBackedTestServiceOptions = Extract<
  CreateAgentsServiceOptions,
  { readonly persistenceMode?: "database" }
>

function createDbBackedTestService(options: CreateDbBackedTestServiceOptions = {}) {
  return createAgentsService({
    now: () => testDate,
    tools: createToolsService({ tools: createTestTools() }),
    ...options,
  })
}

function startWeatherRunEffect(
  service: ReturnType<typeof createAgentsService>,
  context: AgentOrganizationContext
) {
  return service.startAgentRunEffect(context, {
    allowedToolIds: ["weather.lookup"],
    modelProfile: "fast",
    objective: "Run a deterministic agent step.",
    origin: "chat",
    permissions: ["weather:read"],
  })
}

function startBillingRunEffect(
  service: ReturnType<typeof createAgentsService>,
  context: AgentOrganizationContext
) {
  return service.startAgentRunEffect(context, {
    allowedToolIds: ["billing.charge"],
    modelProfile: "reasoning",
    objective: "Run an approval-required billing step.",
    origin: "chat",
    permissions: ["billing:charge"],
  })
}

async function createBlankIdApprovalFixture(context: AgentOrganizationContext, agentRunId: string) {
  const repository = createDrizzleAgentsRepository(dbClient.db)

  await Effect.runPromise(
    repository.createAgentApprovalRequestEffect({
      agentRunId,
      createdAt: testDate,
      id: " ",
      organizationId: context.organizationId,
      reason: "Blank approval id forces audit rollback.",
      requestedByActorId: context.actor.id ?? null,
      requestedByActorType: context.actor.type,
    })
  )
}

async function createBlankIdRunFixture(context: AgentOrganizationContext) {
  const repository = createDrizzleAgentsRepository(dbClient.db)

  await Effect.runPromise(
    repository.createAgentRunEffect({
      allowedToolIdsJson: [],
      id: " ",
      initiatingActorId: context.actor.id ?? null,
      initiatingActorType: context.actor.type,
      modelProfile: "fast",
      objective: "Complete a blank-id fixture.",
      organizationId: context.organizationId,
      origin: "system",
      startedAt: testDate,
    })
  )
}

async function getAgentProfile(profileId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(agentProfile)
    .where(and(eq(agentProfile.id, profileId), eq(agentProfile.organizationId, organizationId)))
    .limit(1)

  return rows[0] ?? null
}

async function getAgentRun(agentRunId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(agentRun)
    .where(and(eq(agentRun.id, agentRunId), eq(agentRun.organizationId, organizationId)))
    .limit(1)

  return rows[0] ?? null
}

async function getAgentRunStep(stepId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(agentRunStep)
    .where(and(eq(agentRunStep.id, stepId), eq(agentRunStep.organizationId, organizationId)))
    .limit(1)

  return rows[0] ?? null
}

async function getAgentToolInvocation(toolInvocationId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(agentToolInvocation)
    .where(
      and(
        eq(agentToolInvocation.id, toolInvocationId),
        eq(agentToolInvocation.organizationId, organizationId)
      )
    )
    .limit(1)

  return rows[0] ?? null
}

async function getAgentToolInvocationByToolCallId(toolCallId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(agentToolInvocation)
    .where(
      and(
        eq(agentToolInvocation.organizationId, organizationId),
        eq(agentToolInvocation.toolCallId, toolCallId)
      )
    )
    .limit(1)

  return rows[0] ?? null
}

async function getAgentArtifact(artifactId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(agentArtifact)
    .where(and(eq(agentArtifact.id, artifactId), eq(agentArtifact.organizationId, organizationId)))
    .limit(1)

  return rows[0] ?? null
}

async function getAgentApprovalRequest(approvalRequestId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(agentApprovalRequest)
    .where(
      and(
        eq(agentApprovalRequest.id, approvalRequestId),
        eq(agentApprovalRequest.organizationId, organizationId)
      )
    )
    .limit(1)

  return rows[0] ?? null
}

function listAgentAuditEvents(resourceId: string, organizationId: string) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(eq(auditEvent.organizationId, organizationId), eq(auditEvent.resourceId, resourceId))
    )
}

function listOrganizationAuditEvents(organizationId: string) {
  return dbClient.db.select().from(auditEvent).where(eq(auditEvent.organizationId, organizationId))
}

function listAuditEventsByAction(input: {
  readonly action: string
  readonly organizationId: string
}) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(eq(auditEvent.organizationId, input.organizationId), eq(auditEvent.action, input.action))
    )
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
