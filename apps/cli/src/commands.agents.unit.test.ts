import { parseOptionalJsonRequestBody, readFetchInputUrl } from "@repo/vitest-config/fetch"
import { describe, expect, it } from "vitest"

import {
  runAgentApprovalRequest,
  runAgentApprovalResolve,
  runAgentArtifactRecord,
  runAgentProfileCreate,
  runAgentRunCancel,
  runAgentRunComplete,
  runAgentRunFail,
  runAgentRunGet,
  runAgentRunList,
  runAgentRunStart,
  runAgentStepRecord,
  runAgentToolApprovalRequest,
  runAgentToolInvocationRecord,
} from "./commands.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

const actor = {
  id: "key_123",
  type: "api_key",
}

const agentProfileResponse = {
  createdAt: "2026-05-21T00:00:00.000Z",
  defaultModelProfile: "fast",
  description: "Handles questionnaire preparation.",
  id: "agent_profile_123",
  instructionsVersion: "v1",
  metadataJson: {
    owner: "security",
  },
  name: "Questionnaire Assistant",
  organizationId: "org_123",
  slug: "questionnaire-assistant",
  status: "active",
  updatedAt: "2026-05-21T00:00:00.000Z",
}

const agentRunResponse = {
  agentProfileId: "agent_profile_123",
  allowedToolIdsJson: ["documents.parse"],
  budgetJson: {
    maxSteps: 8,
  },
  canceledAt: null,
  chatId: null,
  chatStreamId: null,
  completedAt: null,
  correlationId: "corr_123",
  createdAt: "2026-05-21T00:00:00.000Z",
  errorCode: null,
  errorMessage: null,
  failedAt: null,
  id: "agent_run_123",
  idempotencyKey: "request_123",
  initiatingActor: actor,
  modelProfile: "fast",
  objective: "Draft questionnaire answers.",
  organizationId: "org_123",
  origin: "api",
  policyJson: {
    mode: "read_only",
  },
  requestId: "req_123",
  startedAt: "2026-05-21T00:00:00.000Z",
  status: "running",
  triggerMessageId: null,
  updatedAt: "2026-05-21T00:00:00.000Z",
  workflowRunId: null,
  workspaceId: "workspace_123",
}

const permissionSnapshot = {
  actor,
  agentRunId: "agent_run_123",
  allowedToolIdsJson: ["documents.parse"],
  approvalPolicyJson: {
    requireApprovalForWrites: true,
  },
  budgetJson: {
    maxSteps: 8,
  },
  createdAt: "2026-05-21T00:00:00.000Z",
  id: "agent_perm_123",
  organizationId: "org_123",
  permissionsJson: ["documents:read"],
  workspaceId: "workspace_123",
}

const stepResponse = {
  agentRunId: "agent_run_123",
  aiGenerationId: "aigen_123",
  approvalRequestId: null,
  completedAt: "2026-05-21T00:00:02.000Z",
  createdAt: "2026-05-21T00:00:00.000Z",
  errorCode: null,
  errorMessage: null,
  failedAt: null,
  id: "agent_step_123",
  kind: "tool_call",
  metadataJson: {
    provider: "fake",
  },
  organizationId: "org_123",
  sequence: 1,
  startedAt: "2026-05-21T00:00:01.000Z",
  status: "completed",
  summary: "Fetched document chunks.",
  title: "Fetch evidence",
  toolInvocationId: "agent_tool_123",
  workspaceId: "workspace_123",
}

const toolInvocationResponse = {
  agentRunId: "agent_run_123",
  aiGenerationId: "aigen_123",
  approvalRequired: true,
  canceledAt: null,
  completedAt: null,
  createdAt: "2026-05-21T00:00:00.000Z",
  deniedAt: null,
  errorCode: null,
  errorMessage: null,
  failedAt: null,
  id: "agent_tool_123",
  inputHash: "sha256:input",
  organizationId: "org_123",
  outputHash: null,
  redactedInputJson: {
    documentId: "doc_123",
  },
  redactedOutputJson: null,
  startedAt: "2026-05-21T00:00:00.000Z",
  status: "waiting_for_approval",
  toolCallId: "call_123",
  toolId: "documents.parse",
  toolName: "parseDocument",
  updatedAt: "2026-05-21T00:00:00.000Z",
  workspaceId: "workspace_123",
}

const approvalResponse = {
  agentRunId: "agent_run_123",
  createdAt: "2026-05-21T00:00:00.000Z",
  expiresAt: null,
  id: "agent_approval_123",
  metadataJson: {
    channel: "api",
  },
  organizationId: "org_123",
  reason: "Tool modifies external state.",
  requestedByActor: actor,
  resolvedAt: null,
  resolvedByUserId: null,
  status: "pending",
  toolInvocationId: "agent_tool_123",
  updatedAt: "2026-05-21T00:00:00.000Z",
  workspaceId: "workspace_123",
}

const artifactResponse = {
  agentRunId: "agent_run_123",
  artifactType: "document_summary",
  chatMessageId: "chatmsg_123",
  createdAt: "2026-05-21T00:00:00.000Z",
  documentId: "doc_123",
  id: "agent_artifact_123",
  label: "Draft answers",
  metadataJson: {
    source: "agent",
  },
  organizationId: "org_123",
  resourceId: "doc_123",
  resourceType: "document",
  storageObjectId: "stobj_123",
  workspaceId: "workspace_123",
}

describe("agent CLI command handlers", () => {
  it("creates profiles and starts, lists, and reads runs through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers)

      expect(headers.get("x-api-key")).toBe("test-key")
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      if (readFetchInputUrl(input).endsWith("/profiles")) {
        return Response.json(agentProfileResponse, {
          status: 201,
        })
      }

      if (readFetchInputUrl(input).endsWith("/runs") && init?.method === "POST") {
        return Response.json(
          {
            permissionSnapshot,
            run: agentRunResponse,
          },
          {
            status: 201,
          }
        )
      }

      if (readFetchInputUrl(input).includes("/runs?")) {
        return Response.json({
          nextCursor: "cursor_next",
          runs: [agentRunResponse],
          total: 1,
        })
      }

      return Response.json(agentRunResponse)
    }

    await expect(
      runAgentProfileCreate({
        apiKey: "test-key",
        defaultModelProfile: "fast",
        description: "Handles questionnaire preparation.",
        env,
        fetch,
        instructionsVersion: "v1",
        metadataJson: {
          owner: "security",
        },
        name: "Questionnaire Assistant",
        slug: "questionnaire-assistant",
      })
    ).resolves.toMatchObject({
      command: "agents create-profile",
      ok: true,
      status: 201,
    })
    await expect(
      runAgentRunStart({
        agentProfileId: "agent_profile_123",
        allowedToolIds: ["documents.parse"],
        apiKey: "test-key",
        approvalPolicyJson: {
          requireApprovalForWrites: true,
        },
        budgetJson: {
          maxSteps: 8,
        },
        correlationId: "corr_123",
        env,
        fetch,
        idempotencyKey: "request_123",
        modelProfile: "fast",
        objective: "Draft questionnaire answers.",
        origin: "api",
        permissions: ["documents:read"],
        policyJson: {
          mode: "read_only",
        },
        requestId: "req_123",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "agents start-run",
      data: {
        run: {
          id: "agent_run_123",
        },
      },
      ok: true,
      status: 201,
    })
    await expect(
      runAgentRunList({
        apiKey: "test-key",
        cursor: "cursor_123",
        env,
        fetch,
        limit: 25,
        status: "running",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "agents list-runs",
      data: {
        nextCursor: "cursor_next",
        total: 1,
      },
      ok: true,
    })
    await expect(
      runAgentRunGet({
        agentRunId: "agent_run_123",
        apiKey: "test-key",
        env,
        fetch,
      })
    ).resolves.toMatchObject({
      command: "agents get-run",
      data: {
        id: "agent_run_123",
      },
      ok: true,
    })

    expect(requests).toEqual([
      {
        body: {
          defaultModelProfile: "fast",
          description: "Handles questionnaire preparation.",
          instructionsVersion: "v1",
          metadataJson: {
            owner: "security",
          },
          name: "Questionnaire Assistant",
          slug: "questionnaire-assistant",
        },
        method: "POST",
        target: "https://api.example.test/agents/profiles",
      },
      {
        body: {
          agentProfileId: "agent_profile_123",
          allowedToolIds: ["documents.parse"],
          approvalPolicyJson: {
            requireApprovalForWrites: true,
          },
          budgetJson: {
            maxSteps: 8,
          },
          chatId: undefined,
          chatStreamId: undefined,
          correlationId: "corr_123",
          idempotencyKey: "request_123",
          modelProfile: "fast",
          objective: "Draft questionnaire answers.",
          origin: "api",
          permissions: ["documents:read"],
          policyJson: {
            mode: "read_only",
          },
          requestId: "req_123",
          triggerMessageId: undefined,
          workflowRunId: undefined,
          workspaceId: "workspace_123",
        },
        method: "POST",
        target: "https://api.example.test/agents/runs",
      },
      {
        body: undefined,
        method: "GET",
        target:
          "https://api.example.test/agents/runs?cursor=cursor_123&limit=25&status=running&workspaceId=workspace_123",
      },
      {
        body: undefined,
        method: "GET",
        target: "https://api.example.test/agents/runs/agent_run_123",
      },
    ])
  })

  it("records steps, tool invocations, approvals, and artifacts through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      if (readFetchInputUrl(input).endsWith("/steps")) {
        return Response.json(stepResponse, {
          status: 201,
        })
      }

      if (readFetchInputUrl(input).endsWith("/tool-invocations")) {
        return Response.json(toolInvocationResponse, {
          status: 201,
        })
      }

      if (readFetchInputUrl(input).endsWith("/tool-approvals")) {
        return Response.json(
          {
            approval: approvalResponse,
            toolInvocation: toolInvocationResponse,
          },
          {
            status: 201,
          }
        )
      }

      if (readFetchInputUrl(input).endsWith("/approvals")) {
        return Response.json(approvalResponse, {
          status: 201,
        })
      }

      if (readFetchInputUrl(input).includes("/approvals/")) {
        return Response.json(
          {
            ...approvalResponse,
            resolvedAt: "2026-05-21T00:00:03.000Z",
            resolvedByUserId: "user_123",
            status: "approved",
          },
          {
            status: 200,
          }
        )
      }

      return Response.json(artifactResponse, {
        status: 201,
      })
    }

    await expect(
      runAgentStepRecord({
        agentRunId: "agent_run_123",
        aiGenerationId: "aigen_123",
        apiKey: "test-key",
        completedAt: "2026-05-21T00:00:02.000Z",
        env,
        fetch,
        kind: "tool_call",
        metadataJson: {
          provider: "fake",
        },
        sequence: 1,
        startedAt: "2026-05-21T00:00:01.000Z",
        status: "completed",
        summary: "Fetched document chunks.",
        title: "Fetch evidence",
        toolInvocationId: "agent_tool_123",
      })
    ).resolves.toMatchObject({
      command: "agents record-step",
      ok: true,
      status: 201,
    })
    await expect(
      runAgentToolInvocationRecord({
        agentRunId: "agent_run_123",
        aiGenerationId: "aigen_123",
        apiKey: "test-key",
        approvalRequired: true,
        env,
        fetch,
        input: {
          documentId: "doc_123",
        },
        inputHash: "sha256:input",
        redactedInputJson: {
          documentId: "doc_123",
        },
        startedAt: "2026-05-21T00:00:00.000Z",
        status: "waiting_for_approval",
        toolCallId: "call_123",
        toolId: "documents.parse",
        toolName: "parseDocument",
      })
    ).resolves.toMatchObject({
      command: "agents record-tool-invocation",
      ok: true,
      status: 201,
    })
    await expect(
      runAgentApprovalRequest({
        agentRunId: "agent_run_123",
        apiKey: "test-key",
        env,
        fetch,
        metadataJson: {
          channel: "api",
        },
        reason: "Tool modifies external state.",
        toolInvocationId: "agent_tool_123",
      })
    ).resolves.toMatchObject({
      command: "agents request-approval",
      ok: true,
      status: 201,
    })
    await expect(
      runAgentToolApprovalRequest({
        agentRunId: "agent_run_123",
        apiKey: "test-key",
        env,
        fetch,
        input: {
          documentId: "doc_123",
        },
        inputHash: "sha256:input",
        metadataJson: {
          channel: "api",
        },
        reason: "Tool modifies external state.",
        redactedInputJson: {
          documentId: "doc_123",
        },
        toolCallId: "call_123",
        toolId: "documents.parse",
        toolName: "parseDocument",
      })
    ).resolves.toMatchObject({
      command: "agents request-tool-approval",
      ok: true,
      status: 201,
    })
    await expect(
      runAgentApprovalResolve({
        apiKey: "test-key",
        approvalRequestId: "agent_approval_123",
        env,
        fetch,
        resolvedByUserId: "user_123",
        status: "approved",
      })
    ).resolves.toMatchObject({
      command: "agents resolve-approval",
      ok: true,
      status: 200,
    })
    await expect(
      runAgentArtifactRecord({
        agentRunId: "agent_run_123",
        apiKey: "test-key",
        artifactType: "document_summary",
        chatMessageId: "chatmsg_123",
        documentId: "doc_123",
        env,
        fetch,
        label: "Draft answers",
        metadataJson: {
          source: "agent",
        },
        resourceId: "doc_123",
        resourceType: "document",
        storageObjectId: "stobj_123",
      })
    ).resolves.toMatchObject({
      command: "agents record-artifact",
      ok: true,
      status: 201,
    })

    expect(requests).toEqual([
      {
        body: {
          aiGenerationId: "aigen_123",
          approvalRequestId: undefined,
          completedAt: "2026-05-21T00:00:02.000Z",
          errorCode: undefined,
          errorMessage: undefined,
          failedAt: undefined,
          kind: "tool_call",
          metadataJson: {
            provider: "fake",
          },
          sequence: 1,
          startedAt: "2026-05-21T00:00:01.000Z",
          status: "completed",
          summary: "Fetched document chunks.",
          title: "Fetch evidence",
          toolInvocationId: "agent_tool_123",
        },
        method: "POST",
        target: "https://api.example.test/agents/runs/agent_run_123/steps",
      },
      {
        body: {
          aiGenerationId: "aigen_123",
          approvalRequired: true,
          canceledAt: undefined,
          completedAt: undefined,
          deniedAt: undefined,
          errorCode: undefined,
          errorMessage: undefined,
          failedAt: undefined,
          input: {
            documentId: "doc_123",
          },
          inputHash: "sha256:input",
          output: undefined,
          outputHash: undefined,
          redactedInputJson: {
            documentId: "doc_123",
          },
          redactedOutputJson: undefined,
          startedAt: "2026-05-21T00:00:00.000Z",
          status: "waiting_for_approval",
          toolCallId: "call_123",
          toolId: "documents.parse",
          toolName: "parseDocument",
        },
        method: "POST",
        target: "https://api.example.test/agents/runs/agent_run_123/tool-invocations",
      },
      {
        body: {
          expiresAt: undefined,
          metadataJson: {
            channel: "api",
          },
          reason: "Tool modifies external state.",
          toolInvocationId: "agent_tool_123",
        },
        method: "POST",
        target: "https://api.example.test/agents/runs/agent_run_123/approvals",
      },
      {
        body: {
          aiGenerationId: undefined,
          expiresAt: undefined,
          input: {
            documentId: "doc_123",
          },
          inputHash: "sha256:input",
          metadataJson: {
            channel: "api",
          },
          reason: "Tool modifies external state.",
          redactedInputJson: {
            documentId: "doc_123",
          },
          toolCallId: "call_123",
          toolId: "documents.parse",
          toolName: "parseDocument",
        },
        method: "POST",
        target: "https://api.example.test/agents/runs/agent_run_123/tool-approvals",
      },
      {
        body: {
          resolvedByUserId: "user_123",
          status: "approved",
        },
        method: "POST",
        target: "https://api.example.test/agents/approvals/agent_approval_123/resolve",
      },
      {
        body: {
          artifactType: "document_summary",
          chatMessageId: "chatmsg_123",
          documentId: "doc_123",
          label: "Draft answers",
          metadataJson: {
            source: "agent",
          },
          resourceId: "doc_123",
          resourceType: "document",
          storageObjectId: "stobj_123",
        },
        method: "POST",
        target: "https://api.example.test/agents/runs/agent_run_123/artifacts",
      },
    ])
  })

  it("exposes agent run lifecycle transitions through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      return Response.json({
        ...agentRunResponse,
        errorMessage: readFetchInputUrl(input).endsWith("/complete") ? null : "Provider failed.",
        status: readFetchInputUrl(input).endsWith("/complete")
          ? "completed"
          : readFetchInputUrl(input).endsWith("/cancel")
            ? "canceled"
            : "failed",
      })
    }

    await expect(
      runAgentRunComplete({
        agentRunId: "agent_run_123",
        apiKey: "test-key",
        env,
        fetch,
      })
    ).resolves.toMatchObject({
      command: "agents complete-run",
      ok: true,
      status: 200,
    })
    await expect(
      runAgentRunFail({
        agentRunId: "agent_run_123",
        apiKey: "test-key",
        env,
        errorCode: "provider_error",
        errorMessage: "Provider failed.",
        fetch,
      })
    ).resolves.toMatchObject({
      command: "agents fail-run",
      ok: true,
      status: 200,
    })
    await expect(
      runAgentRunCancel({
        agentRunId: "agent_run_123",
        apiKey: "test-key",
        env,
        errorMessage: "User canceled run.",
        fetch,
      })
    ).resolves.toMatchObject({
      command: "agents cancel-run",
      ok: true,
      status: 200,
    })

    expect(requests).toEqual([
      {
        body: undefined,
        method: "POST",
        target: "https://api.example.test/agents/runs/agent_run_123/complete",
      },
      {
        body: {
          errorCode: "provider_error",
          errorMessage: "Provider failed.",
        },
        method: "POST",
        target: "https://api.example.test/agents/runs/agent_run_123/fail",
      },
      {
        body: {
          errorCode: undefined,
          errorMessage: "User canceled run.",
        },
        method: "POST",
        target: "https://api.example.test/agents/runs/agent_run_123/cancel",
      },
    ])
  })
})
