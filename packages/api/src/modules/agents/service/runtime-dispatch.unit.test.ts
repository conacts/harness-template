import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { AgentRuntimeDispatchError } from "../errors.js"
import { createAgentRunDispatchClient, type AgentRunDispatchInput } from "./runtime-dispatch.js"

describe("agent runtime dispatch client", () => {
  it("posts accepted durable run dispatches to the AI runtime", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 202 }))
    const client = createAgentRunDispatchClient({
      baseUrl: "https://ai.example.com/",
      fetch: fetcher,
      serviceToken: "0".repeat(40),
    })

    await expect(
      Effect.runPromise(client.dispatchAgentRunEffect(buildDispatchInput()))
    ).resolves.toBe(undefined)

    expect(fetcher).toHaveBeenCalledWith(
      "https://ai.example.com/internal/agent-runs/agent_run_123/execute",
      expect.objectContaining({
        headers: {
          authorization: `Bearer ${"0".repeat(40)}`,
          "content-type": "application/json",
        },
        method: "POST",
      })
    )
    const [, init] = fetcher.mock.calls[0] ?? []
    expect(JSON.parse(String(init?.body))).toMatchObject({
      agentRunId: "agent_run_123",
      allowedToolIds: ["documents.parse"],
      correlationId: null,
      modelProfile: "fast",
      objective: "Draft questionnaire answers.",
      organizationId: "org_123",
      origin: "api",
      permissions: ["documents:read"],
      requestId: null,
      workspaceId: null,
    })
  })

  it("maps non-accepted runtime responses to dispatch errors", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response("runtime unavailable", { status: 503 })
    )
    const client = createAgentRunDispatchClient({
      baseUrl: "https://ai.example.com",
      fetch: fetcher,
      serviceToken: "0".repeat(40),
    })
    const error = await Effect.runPromise(
      client.dispatchAgentRunEffect(buildDispatchInput()).pipe(Effect.flip)
    )

    expect(error).toBeInstanceOf(AgentRuntimeDispatchError)
    expect(error).toMatchObject({
      agentRunId: "agent_run_123",
      cause: "runtime unavailable",
      status: 503,
    })
  })
})

function buildDispatchInput(): AgentRunDispatchInput {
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
    run: {
      agentProfileId: null,
      allowedToolIdsJson: ["documents.parse"],
      budgetJson: null,
      canceledAt: null,
      chatId: null,
      chatStreamId: null,
      completedAt: null,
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
    },
  }
}
