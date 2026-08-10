import { OpenAPIHono } from "@hono/zod-openapi"
import {
  createAgentExecutionLinkValidator,
  createAgentsService,
  type AgentExecutionLinkValidator,
} from "@repo/agents"
import { createMemoryAgentsRepository } from "@repo/agents/testing"
import { createAiGenerationReader } from "@repo/ai"
import { createMemoryAiGenerationRepository } from "@repo/ai/testing"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { apiKeyHeaderName } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createAgentRoutes } from "./routes.js"
import {
  agentApprovalRequestResponseSchema,
  agentProfileResponseSchema,
  agentRunListResponseSchema,
  agentRunResponseSchema,
  agentRunStepResponseSchema,
  agentToolInvocationResponseSchema,
  startAgentRunResponseSchema,
} from "./schemas.js"
import { createAgentsApiService } from "./service.js"

const testDate = new Date("2026-01-01T00:00:00.000Z")
const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    agent_approval: ["create", "update"],
    agent_artifact: ["create"],
    agent_profile: ["create"],
    agent_run: ["create", "read", "update"],
    agent_tool: ["invoke"],
    organization: ["read", "write"],
    weather: ["read"],
  },
} satisfies ApiActorContext

describe("agent API lifecycle", () => {
  it("returns a safe 400 error for an invalid collection cursor", async () => {
    const harness = createLifecycleHarness()
    const app = createTestAgentApp(harness.service)
    const response = await app.request("/runs?cursor=not-a-valid-cursor", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "AGENT_CURSOR_INVALID",
      error: "The agent run cursor is invalid for this collection query.",
    })
    expect(response.status).toBe(400)
  })

  it("rejects a sibling-workspace AI generation through the HTTP boundary", async () => {
    const aiRepository = createMemoryAiGenerationRepository()
    await Effect.runPromise(
      aiRepository.createGenerationEffect({
        id: "aigen_sibling",
        mode: "fake",
        model: "fake-model",
        modelProfile: "default",
        operationKind: "generate_text",
        organizationId: "org_123",
        provider: "fake",
        workspaceId: "workspace_sibling",
      })
    )
    const harness = createLifecycleHarness(
      createAgentExecutionLinkValidator({
        aiGenerations: createAiGenerationReader({ getRepository: () => aiRepository }),
      })
    )
    const app = createTestAgentApp(harness.service)
    const started = startAgentRunResponseSchema.parse(
      await postJson(
        app,
        "/runs",
        {
          allowedToolIds: ["weather.lookup"],
          modelProfile: "fast",
          objective: "Reject a sibling-workspace generation.",
          origin: "api",
          permissions: ["weather:read"],
          workspaceId: "workspace_123",
        },
        201
      )
    )

    const response = await app.request(`/runs/${started.run.id}/steps`, {
      body: JSON.stringify({
        aiGenerationId: "aigen_sibling",
        kind: "model_call",
        sequence: 0,
        status: "completed",
        title: "Not persisted",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const auditEvents = await Effect.runPromise(
      harness.audit.listAuditEventsEffect({
        limit: 20,
        organizationId: validActor.organizationId,
      })
    )

    await expect(response.json()).resolves.toEqual({
      code: "AGENT_VALIDATION_FAILED",
      error:
        "Agent aiGenerationId must reference an AI generation in the run organization and exact workspace scope.",
    })
    expect(response.status).toBe(400)
    expect(harness.repository.listSteps()).toEqual([])
    expect(auditEvents.map((event) => event.action)).toEqual(["agent.run.started"])
  })

  it("supports a closed-loop run lifecycle through real services", async () => {
    const harness = createLifecycleHarness()
    const app = createTestAgentApp(harness.service)

    const profile = agentProfileResponseSchema.parse(
      await postJson(
        app,
        "/profiles",
        {
          defaultModelProfile: "fast",
          description: "Handles lifecycle smoke tests.",
          name: "Lifecycle Agent",
          slug: "lifecycle-agent",
        },
        201
      )
    )
    const started = await startRun(app, {
      agentProfileId: profile.id,
      objective: "Complete the full agent lifecycle.",
    })
    const recordedStep = agentRunStepResponseSchema.parse(
      await postJson(
        app,
        `/runs/${started.run.id}/steps`,
        {
          kind: "model_call",
          sequence: 0,
          status: "completed",
          title: "Planned tool work",
        },
        201
      )
    )
    const invokedTool = agentToolInvocationResponseSchema.parse(
      await postJson(
        app,
        `/runs/${started.run.id}/tool-invocations`,
        {
          input: {
            city: "Austin",
          },
          redactedInputJson: {
            city: "Austin",
          },
          status: "pending",
          toolCallId: "tool_call_weather_1",
          toolId: "weather.lookup",
          toolName: "weather_lookup",
        },
        201
      )
    )
    const approval = agentApprovalRequestResponseSchema.parse(
      await postJson(
        app,
        `/runs/${started.run.id}/approvals`,
        {
          reason: "Human approval is required for the smoke-test gate.",
          toolInvocationId: invokedTool.id,
        },
        201
      )
    )
    const waitingRun = agentRunResponseSchema.parse(await getJson(app, `/runs/${started.run.id}`))
    const resolvedApproval = agentApprovalRequestResponseSchema.parse(
      await postJson(
        app,
        `/approvals/${approval.id}/resolve`,
        {
          resolvedByUserId: "user_123",
          status: "approved",
        },
        200
      )
    )
    const completedTool = agentToolInvocationResponseSchema.parse(
      await postJson(
        app,
        `/runs/${started.run.id}/tool-invocations`,
        {
          output: {
            forecast: "sunny",
          },
          redactedOutputJson: {
            forecast: "sunny",
          },
          status: "completed",
          toolCallId: "tool_call_weather_1",
          toolId: "weather.lookup",
          toolName: "weather_lookup",
        },
        201
      )
    )
    const completedRun = agentRunResponseSchema.parse(
      await postEmpty(app, `/runs/${started.run.id}/complete`)
    )
    const failedRun = await startRun(app, {
      agentProfileId: profile.id,
      objective: "Exercise the fail transition.",
    })
    const failed = agentRunResponseSchema.parse(
      await postJson(
        app,
        `/runs/${failedRun.run.id}/fail`,
        {
          errorCode: "provider_error",
          errorMessage: "Provider failed.",
        },
        200
      )
    )
    const canceledRun = await startRun(app, {
      agentProfileId: profile.id,
      objective: "Exercise the cancel transition.",
    })
    const canceled = agentRunResponseSchema.parse(
      await postJson(
        app,
        `/runs/${canceledRun.run.id}/cancel`,
        {
          errorCode: "user_canceled",
        },
        200
      )
    )
    const listed = agentRunListResponseSchema.parse(await getJson(app, "/runs?limit=10"))
    const runsById = new Map(listed.runs.map((run) => [run.id, run]))
    const auditEvents = await Effect.runPromise(
      harness.audit.listAuditEventsEffect({
        limit: 50,
        organizationId: validActor.organizationId,
      })
    )
    const auditActions = auditEvents.map((event) => event.action)

    expect(profile.organizationId).toBe(validActor.organizationId)
    expect(started.permissionSnapshot.allowedToolIdsJson).toEqual(["weather.lookup"])
    expect(started.permissionSnapshot.permissionsJson).toEqual(["weather:read"])
    expect(recordedStep.agentRunId).toBe(started.run.id)
    expect(recordedStep.status).toBe("completed")
    expect(invokedTool.status).toBe("pending")
    expect(invokedTool.inputHash).toMatch(/^sha256:/)
    expect(approval.status).toBe("pending")
    expect(waitingRun.status).toBe("waiting_for_approval")
    expect(resolvedApproval.status).toBe("approved")
    expect(completedTool.id).toBe(invokedTool.id)
    expect(completedTool.status).toBe("completed")
    expect(completedTool.outputHash).toMatch(/^sha256:/)
    expect(completedRun.status).toBe("completed")
    expect(failed.status).toBe("failed")
    expect(failed.errorCode).toBe("provider_error")
    expect(canceled.status).toBe("canceled")
    expect(listed.total).toBe(3)
    expect(listed.nextCursor).toBeNull()
    expect(runsById.get(completedRun.id)?.status).toBe("completed")
    expect(runsById.get(failed.id)?.status).toBe("failed")
    expect(runsById.get(canceled.id)?.status).toBe("canceled")
    expect(auditActions).toContain("agent.profile.created")
    expect(auditActions).toContain("agent.run.started")
    expect(auditActions).toContain("agent.run.step.recorded")
    expect(auditActions).toContain("agent.tool.invoked")
    expect(auditActions).toContain("agent.approval.requested")
    expect(auditActions).toContain("agent.approval.resolved")
    expect(auditActions).toContain("agent.run.completed")
    expect(auditActions).toContain("agent.run.failed")
    expect(auditActions).toContain("agent.run.canceled")
  })
})

type TestAgentApp = ReturnType<typeof createTestAgentApp>

function createLifecycleHarness(executionLinks?: AgentExecutionLinkValidator) {
  const agentsRepository = createMemoryAgentsRepository({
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
  const agents = createAgentsService({
    audit,
    createApprovalRequestId: createSequenceIdFactory("agent_approval"),
    createArtifactId: createSequenceIdFactory("agent_artifact"),
    createPermissionSnapshotId: createSequenceIdFactory("agent_perm"),
    createProfileId: createSequenceIdFactory("agent_profile"),
    createRunId: createSequenceIdFactory("agent_run"),
    createStepId: createSequenceIdFactory("agent_step"),
    createToolInvocationId: createSequenceIdFactory("agent_tool"),
    cursorSigningKey: "agent-run-cursor-test-signing-key-1234567890",
    executionLinks,
    getRepository: () => agentsRepository,
    now: () => testDate,
    persistenceMode: "direct",
    tools: createWeatherToolsService(),
  })

  return {
    audit,
    repository: agentsRepository,
    service: createAgentsApiService({ agents }),
  }
}

function createTestAgentApp(service: ReturnType<typeof createAgentsApiService>) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route(
    "/",
    createAgentRoutes({
      service,
      verifyApiKey: async () => validActor,
    })
  )

  return app
}

async function startRun(
  app: TestAgentApp,
  input: {
    readonly agentProfileId: string
    readonly objective: string
  }
) {
  return startAgentRunResponseSchema.parse(
    await postJson(
      app,
      "/runs",
      {
        agentProfileId: input.agentProfileId,
        allowedToolIds: ["weather.lookup"],
        objective: input.objective,
        origin: "api",
        permissions: ["weather:read"],
      },
      201
    )
  )
}

async function getJson(app: TestAgentApp, path: string): Promise<unknown> {
  const response = await app.request(path, {
    headers: {
      [apiKeyHeaderName]: "valid-key",
    },
  })

  expect(response.status).toBe(200)

  return response.json()
}

async function postJson(
  app: TestAgentApp,
  path: string,
  body: unknown,
  expectedStatus: number
): Promise<unknown> {
  const response = await app.request(path, {
    body: JSON.stringify(body),
    headers: {
      [apiKeyHeaderName]: "valid-key",
      "content-type": "application/json",
    },
    method: "POST",
  })

  expect(response.status).toBe(expectedStatus)

  return response.json()
}

async function postEmpty(app: TestAgentApp, path: string): Promise<unknown> {
  const response = await app.request(path, {
    headers: {
      [apiKeyHeaderName]: "valid-key",
    },
    method: "POST",
  })

  expect(response.status).toBe(200)

  return response.json()
}

function createWeatherToolsService() {
  const health = {
    ok: true,
    packageName: "@repo/tools",
    toolCount: 1,
  } satisfies {
    readonly ok: true
    readonly packageName: string
    readonly toolCount: number
  }
  const descriptor = {
    description: "Look up weather.",
    id: "weather.lookup",
    needsApproval: false,
    requiredActionIds: [],
    requiredPermissions: [
      {
        permissions: ["read"],
        resource: "weather",
      },
    ],
    strict: true,
    toolName: "weather_lookup",
  }
  const tool = {
    descriptor,
    executeEffect: (request: { readonly input: unknown }) =>
      Effect.succeed({
        forecast: "sunny",
        inputPresent: request.input !== undefined,
      }),
    inputSchema: {},
    outputSchema: {},
    prepareExecutionEffect: (request: { readonly input: unknown }) =>
      Effect.succeed({
        approvalRequired: false,
        executeEffect: Effect.succeed({
          forecast: "sunny",
          inputPresent: request.input !== undefined,
        }),
        preparedInput: request.input,
      }),
  }

  return {
    checkHealthEffect: () => Effect.succeed(health),
    executeToolEffect: (request: { readonly input: unknown }) => tool.executeEffect(request),
    getToolEffect: () => Effect.succeed(tool),
    listToolsEffect: () => Effect.succeed([descriptor]),
  }
}

function createSequenceIdFactory(prefix: string) {
  let sequence = 0

  return () => {
    sequence += 1

    return `${prefix}_${sequence}`
  }
}
