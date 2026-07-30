import { OpenAPIHono } from "@hono/zod-openapi"
import { AccessDeniedError } from "@repo/access"
import { AgentsArtifactLinkNotFoundError, AgentsStateError } from "@repo/agents"
import type { ApiActorContext } from "@repo/auth"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createAgentRoutes } from "./routes.js"
import type {
  AgentApprovalRequestResponse,
  AgentArtifactResponse,
  AgentProfileResponse,
  AgentRunListResponse,
  AgentRunResponse,
  AgentRunStepResponse,
  AgentToolInvocationResponse,
  RequestAgentToolApprovalResponse,
  StartAgentRunResponse,
} from "./schemas.js"
import type { AgentsApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("agent routes", () => {
  it("creates profiles and starts runs through the service", async () => {
    const service = createAgentsServiceStub()
    const app = createTestAgentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const profileResponse = await app.request("/profiles", {
      body: JSON.stringify({
        defaultModelProfile: "fast",
        name: "Questionnaire Assistant",
        slug: "questionnaire-assistant",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const runResponse = await app.request("/runs", {
      body: JSON.stringify({
        allowedToolIds: ["documents.parse"],
        modelProfile: "fast",
        objective: "Draft questionnaire answers.",
        origin: "api",
        permissions: ["documents:read"],
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(profileResponse.json()).resolves.toEqual(buildProfileResponse())
    expect(profileResponse.status).toBe(201)
    expect(service.createProfileEffect).toHaveBeenCalledWith(validActor, {
      defaultModelProfile: "fast",
      name: "Questionnaire Assistant",
      slug: "questionnaire-assistant",
    })
    await expect(runResponse.json()).resolves.toEqual(buildStartRunResponse())
    expect(runResponse.status).toBe(201)
    expect(service.startRunEffect).toHaveBeenCalledWith(validActor, {
      allowedToolIds: ["documents.parse"],
      modelProfile: "fast",
      objective: "Draft questionnaire answers.",
      origin: "api",
      permissions: ["documents:read"],
    })
  })

  it("lists, fetches, and transitions runs through the service", async () => {
    const service = createAgentsServiceStub()
    const app = createTestAgentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const listResponse = await app.request("/runs?cursor=cursor_123&limit=10&status=running", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })
    const getResponse = await app.request("/runs/agent_run_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })
    const completeResponse = await app.request("/runs/agent_run_123/complete", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
      method: "POST",
    })
    const failResponse = await app.request("/runs/agent_run_123/fail", {
      body: JSON.stringify({
        errorMessage: "Provider failed.",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const cancelResponse = await app.request("/runs/agent_run_123/cancel", {
      body: JSON.stringify({
        errorCode: "user_canceled",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(listResponse.json()).resolves.toEqual(buildRunListResponse())
    expect(listResponse.status).toBe(200)
    expect(service.listRunsEffect).toHaveBeenCalledWith(validActor, {
      cursor: "cursor_123",
      limit: 10,
      status: "running",
    })
    await expect(getResponse.json()).resolves.toEqual(buildRunResponse())
    expect(getResponse.status).toBe(200)
    expect(service.getRunEffect).toHaveBeenCalledWith(validActor, {
      agentRunId: "agent_run_123",
    })
    await expect(completeResponse.json()).resolves.toEqual(buildRunResponse())
    expect(completeResponse.status).toBe(200)
    await expect(failResponse.json()).resolves.toEqual(buildRunResponse())
    expect(failResponse.status).toBe(200)
    expect(service.failRunEffect).toHaveBeenCalledWith(validActor, {
      agentRunId: "agent_run_123",
      values: {
        errorMessage: "Provider failed.",
      },
    })
    await expect(cancelResponse.json()).resolves.toEqual(buildRunResponse())
    expect(cancelResponse.status).toBe(200)
    expect(service.cancelRunEffect).toHaveBeenCalledWith(validActor, {
      agentRunId: "agent_run_123",
      values: {
        errorCode: "user_canceled",
      },
    })
  })

  it("records run ledger entries and approvals through the service", async () => {
    const service = createAgentsServiceStub()
    const app = createTestAgentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const stepResponse = await app.request("/runs/agent_run_123/steps", {
      body: JSON.stringify({
        kind: "tool_call",
        sequence: 1,
        status: "completed",
        title: "Fetch evidence",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const toolResponse = await app.request("/runs/agent_run_123/tool-invocations", {
      body: JSON.stringify({
        status: "waiting_for_approval",
        toolCallId: "call_123",
        toolId: "documents.parse",
        toolName: "parseDocument",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const artifactResponse = await app.request("/runs/agent_run_123/artifacts", {
      body: JSON.stringify({
        artifactType: "document_summary",
        resourceId: "doc_123",
        resourceType: "document",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const approvalResponse = await app.request("/runs/agent_run_123/approvals", {
      body: JSON.stringify({
        reason: "Tool modifies external state.",
        toolInvocationId: "agent_tool_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const toolApprovalResponse = await app.request("/runs/agent_run_123/tool-approvals", {
      body: JSON.stringify({
        reason: "Tool modifies external state.",
        toolCallId: "call_123",
        toolId: "documents.parse",
        toolName: "parseDocument",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const resolveResponse = await app.request("/approvals/agent_approval_123/resolve", {
      body: JSON.stringify({
        resolvedByUserId: "user_123",
        status: "approved",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(stepResponse.json()).resolves.toEqual(buildStepResponse())
    expect(stepResponse.status).toBe(201)
    await expect(toolResponse.json()).resolves.toEqual(buildToolInvocationResponse())
    expect(toolResponse.status).toBe(201)
    await expect(artifactResponse.json()).resolves.toEqual(buildArtifactResponse())
    expect(artifactResponse.status).toBe(201)
    await expect(approvalResponse.json()).resolves.toEqual(buildApprovalResponse())
    expect(approvalResponse.status).toBe(201)
    await expect(toolApprovalResponse.json()).resolves.toEqual(buildToolApprovalResponse())
    expect(toolApprovalResponse.status).toBe(201)
    await expect(resolveResponse.json()).resolves.toEqual(buildApprovalResponse())
    expect(resolveResponse.status).toBe(200)
    expect(service.resolveApprovalEffect).toHaveBeenCalledWith(validActor, {
      approvalRequestId: "agent_approval_123",
      values: {
        resolvedByUserId: "user_123",
        status: "approved",
      },
    })
  })

  it("rejects invalid start-run requests before calling the service", async () => {
    const service = createAgentsServiceStub()
    const app = createTestAgentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/runs", {
      body: JSON.stringify({
        objective: "   ",
        origin: "api",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    expect(response.status).toBe(400)
    expect(service.startRunEffect).not.toHaveBeenCalled()
  })

  it("maps agent service errors to JSON responses", async () => {
    const service = createAgentsServiceStub({
      completeRunEffect: vi.fn<AgentsApiService["completeRunEffect"]>(() =>
        Effect.fail(
          new AgentsStateError({
            action: "complete",
            resourceId: "agent_run_123",
            resourceType: "agent_run",
            status: "completed",
          })
        )
      ),
    })
    const app = createTestAgentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/runs/agent_run_123/complete", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "AGENT_INVALID_STATE",
      error: "Cannot complete agent_run agent_run_123 while status is completed.",
    })
    expect(response.status).toBe(409)
  })

  it("maps hidden artifact link failures to the stable public error", async () => {
    const service = createAgentsServiceStub({
      recordArtifactEffect: vi.fn<AgentsApiService["recordArtifactEffect"]>(() =>
        Effect.fail(new AgentsArtifactLinkNotFoundError({ resourceType: "export_artifact" }))
      ),
    })
    const app = createTestAgentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/runs/agent_run_123/artifacts", {
      body: JSON.stringify({
        artifactType: "markdown_export",
        resourceId: "export_foreign",
        resourceType: "export_artifact",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "AGENT_ARTIFACT_LINK_NOT_FOUND",
      error: "Agent artifact linked resource was not found or is unavailable.",
    })
    expect(response.status).toBe(404)
  })

  it("maps package access denials to JSON responses", async () => {
    const service = createAgentsServiceStub({
      startRunEffect: vi.fn<AgentsApiService["startRunEffect"]>(() =>
        Effect.fail(
          new AccessDeniedError({
            actionId: "agents.run.start",
            actorType: "api_key",
            organizationId: "org_123",
            reasonCode: "permission_missing",
            safeSummary: "API key is missing required permission agent_run:create.",
          })
        )
      ),
    })
    const app = createTestAgentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/runs", {
      body: JSON.stringify({
        modelProfile: "fast",
        objective: "Draft questionnaire answers.",
        origin: "api",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "AGENT_ACCESS_DENIED",
      error: "API key is missing required permission agent_run:create.",
    })
    expect(response.status).toBe(403)
  })

  it("rejects missing API keys before calling the service", async () => {
    const service = createAgentsServiceStub()
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = createTestAgentApp({
      service,
      verifyApiKey,
    })
    const response = await app.request("/runs", {
      body: JSON.stringify({
        modelProfile: "fast",
        objective: "Draft questionnaire answers.",
        origin: "api",
      }),
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(response.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()
    expect(service.startRunEffect).not.toHaveBeenCalled()
  })
})

function createTestAgentApp(options: Parameters<typeof createAgentRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createAgentRoutes(options))

  return app
}

function createAgentsServiceStub(overrides: Partial<AgentsApiService> = {}): AgentsApiService {
  return {
    cancelRunEffect:
      overrides.cancelRunEffect ??
      vi.fn<AgentsApiService["cancelRunEffect"]>(() => Effect.succeed(buildRunResponse())),
    completeRunEffect:
      overrides.completeRunEffect ??
      vi.fn<AgentsApiService["completeRunEffect"]>(() => Effect.succeed(buildRunResponse())),
    createProfileEffect:
      overrides.createProfileEffect ??
      vi.fn<AgentsApiService["createProfileEffect"]>(() => Effect.succeed(buildProfileResponse())),
    failRunEffect:
      overrides.failRunEffect ??
      vi.fn<AgentsApiService["failRunEffect"]>(() => Effect.succeed(buildRunResponse())),
    getRunEffect:
      overrides.getRunEffect ??
      vi.fn<AgentsApiService["getRunEffect"]>(() => Effect.succeed(buildRunResponse())),
    listRunsEffect:
      overrides.listRunsEffect ??
      vi.fn<AgentsApiService["listRunsEffect"]>(() => Effect.succeed(buildRunListResponse())),
    recordArtifactEffect:
      overrides.recordArtifactEffect ??
      vi.fn<AgentsApiService["recordArtifactEffect"]>(() =>
        Effect.succeed(buildArtifactResponse())
      ),
    recordStepEffect:
      overrides.recordStepEffect ??
      vi.fn<AgentsApiService["recordStepEffect"]>(() => Effect.succeed(buildStepResponse())),
    recordToolInvocationEffect:
      overrides.recordToolInvocationEffect ??
      vi.fn<AgentsApiService["recordToolInvocationEffect"]>(() =>
        Effect.succeed(buildToolInvocationResponse())
      ),
    requestApprovalEffect:
      overrides.requestApprovalEffect ??
      vi.fn<AgentsApiService["requestApprovalEffect"]>(() =>
        Effect.succeed(buildApprovalResponse())
      ),
    requestToolApprovalEffect:
      overrides.requestToolApprovalEffect ??
      vi.fn<AgentsApiService["requestToolApprovalEffect"]>(() =>
        Effect.succeed(buildToolApprovalResponse())
      ),
    resolveApprovalEffect:
      overrides.resolveApprovalEffect ??
      vi.fn<AgentsApiService["resolveApprovalEffect"]>(() =>
        Effect.succeed(buildApprovalResponse())
      ),
    startRunEffect:
      overrides.startRunEffect ??
      vi.fn<AgentsApiService["startRunEffect"]>(() => Effect.succeed(buildStartRunResponse())),
  }
}

function buildProfileResponse(): AgentProfileResponse {
  return {
    createdAt: "2026-05-21T00:00:00.000Z",
    defaultModelProfile: "fast",
    description: null,
    id: "agent_profile_123",
    instructionsVersion: null,
    metadataJson: null,
    name: "Questionnaire Assistant",
    organizationId: "org_123",
    slug: "questionnaire-assistant",
    status: "active",
    updatedAt: "2026-05-21T00:00:00.000Z",
  }
}

function buildRunResponse(): AgentRunResponse {
  return {
    agentProfileId: "agent_profile_123",
    allowedToolIdsJson: ["documents.parse"],
    budgetJson: null,
    canceledAt: null,
    completedAt: null,
    chatId: null,
    chatStreamId: null,
    correlationId: null,
    createdAt: "2026-05-21T00:00:00.000Z",
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: "agent_run_123",
    idempotencyKey: null,
    initiatingActor: {
      id: "key_123",
      type: "api_key",
    },
    modelProfile: "fast",
    objective: "Draft questionnaire answers.",
    organizationId: "org_123",
    origin: "api",
    policyJson: null,
    requestId: null,
    startedAt: "2026-05-21T00:00:00.000Z",
    status: "running",
    triggerMessageId: null,
    updatedAt: "2026-05-21T00:00:00.000Z",
    workflowRunId: null,
    workspaceId: null,
  }
}

function buildStartRunResponse(): StartAgentRunResponse {
  return {
    permissionSnapshot: {
      actor: {
        id: "key_123",
        type: "api_key",
      },
      agentRunId: "agent_run_123",
      allowedToolIdsJson: ["documents.parse"],
      approvalPolicyJson: null,
      budgetJson: null,
      createdAt: "2026-05-21T00:00:00.000Z",
      id: "agent_perm_123",
      organizationId: "org_123",
      permissionsJson: ["documents:read"],
      workspaceId: null,
    },
    run: buildRunResponse(),
  }
}

function buildRunListResponse(): AgentRunListResponse {
  return {
    nextCursor: null,
    runs: [buildRunResponse()],
    total: 1,
  }
}

function buildStepResponse(): AgentRunStepResponse {
  return {
    agentRunId: "agent_run_123",
    aiGenerationId: null,
    approvalRequestId: null,
    completedAt: "2026-05-21T00:00:00.000Z",
    createdAt: "2026-05-21T00:00:00.000Z",
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: "agent_step_123",
    kind: "tool_call",
    metadataJson: null,
    organizationId: "org_123",
    sequence: 1,
    startedAt: "2026-05-21T00:00:00.000Z",
    status: "completed",
    summary: null,
    title: "Fetch evidence",
    toolInvocationId: null,
    workspaceId: null,
  }
}

function buildToolInvocationResponse(): AgentToolInvocationResponse {
  return {
    agentRunId: "agent_run_123",
    aiGenerationId: null,
    approvalRequired: true,
    canceledAt: null,
    completedAt: null,
    createdAt: "2026-05-21T00:00:00.000Z",
    deniedAt: null,
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: "agent_tool_123",
    inputHash: null,
    organizationId: "org_123",
    outputHash: null,
    redactedInputJson: null,
    redactedOutputJson: null,
    startedAt: null,
    status: "waiting_for_approval",
    toolCallId: "call_123",
    toolId: "documents.parse",
    toolName: "parseDocument",
    updatedAt: "2026-05-21T00:00:00.000Z",
    workspaceId: null,
  }
}

function buildApprovalResponse(): AgentApprovalRequestResponse {
  return {
    agentRunId: "agent_run_123",
    createdAt: "2026-05-21T00:00:00.000Z",
    expiresAt: null,
    id: "agent_approval_123",
    metadataJson: null,
    organizationId: "org_123",
    reason: "Tool modifies external state.",
    requestedByActor: {
      id: "key_123",
      type: "api_key",
    },
    resolvedAt: null,
    resolvedByUserId: null,
    status: "pending",
    toolInvocationId: "agent_tool_123",
    updatedAt: "2026-05-21T00:00:00.000Z",
    workspaceId: null,
  }
}

function buildToolApprovalResponse(): RequestAgentToolApprovalResponse {
  return {
    approval: buildApprovalResponse(),
    toolInvocation: buildToolInvocationResponse(),
  }
}

function buildArtifactResponse(): AgentArtifactResponse {
  return {
    agentRunId: "agent_run_123",
    artifactType: "document_summary",
    chatMessageId: null,
    createdAt: "2026-05-21T00:00:00.000Z",
    documentId: null,
    id: "agent_artifact_123",
    label: null,
    metadataJson: null,
    organizationId: "org_123",
    resourceId: "doc_123",
    resourceType: "document",
    storageObjectId: null,
    workspaceId: null,
  }
}
