import type { ApiActorContext } from "@repo/auth"
import type { AgentsService, StartAgentRunResult } from "@repo/agents"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { AgentRuntimeDispatchError } from "./errors.js"
import { createAgentsApiService } from "./service.js"
import type { AgentRunDispatcher } from "./service/runtime-dispatch.js"

const actor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("agents API service runtime dispatch", () => {
  it("dispatches newly started runs to the configured runtime", async () => {
    const agents = createAgentsServiceStub()
    const runtimeDispatcher = createRuntimeDispatcher()
    const service = createAgentsApiService({
      agents,
      runtimeDispatcher,
    })

    await expect(
      Effect.runPromise(
        service.startRunEffect(actor, {
          allowedToolIds: ["documents.parse"],
          modelProfile: "fast",
          objective: "Draft questionnaire answers.",
          origin: "api",
          permissions: ["documents:read"],
        })
      )
    ).resolves.toMatchObject({
      run: {
        id: "agent_run_123",
      },
    })
    expect(runtimeDispatcher.dispatchAgentRunEffect).toHaveBeenCalledWith(
      expect.objectContaining({
        run: expect.objectContaining({
          id: "agent_run_123",
          organizationId: "org_123",
        }),
      })
    )
  })

  it("marks the durable run failed when runtime dispatch fails", async () => {
    const agents = createAgentsServiceStub()
    const dispatchError = new AgentRuntimeDispatchError({
      agentRunId: "agent_run_123",
      message: "Runtime is unavailable.",
      status: 503,
    })
    const runtimeDispatcher = createRuntimeDispatcher({
      dispatchAgentRunEffect: vi.fn<AgentRunDispatcher["dispatchAgentRunEffect"]>(() =>
        Effect.fail(dispatchError)
      ),
    })
    const service = createAgentsApiService({
      agents,
      runtimeDispatcher,
    })
    const error = await Effect.runPromise(
      service
        .startRunEffect(actor, {
          objective: "Draft questionnaire answers.",
          origin: "api",
        })
        .pipe(Effect.flip)
    )

    expect(error).toBe(dispatchError)
    expect(agents.failAgentRunEffect).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org_123",
      }),
      {
        agentRunId: "agent_run_123",
        errorCode: "agent_runtime_dispatch_failed",
        errorMessage: "Runtime is unavailable.",
      }
    )
  })
})

function createRuntimeDispatcher(overrides: Partial<AgentRunDispatcher> = {}): AgentRunDispatcher {
  return {
    dispatchAgentRunEffect:
      overrides.dispatchAgentRunEffect ??
      vi.fn<AgentRunDispatcher["dispatchAgentRunEffect"]>(() => Effect.succeed(undefined)),
  }
}

function createAgentsServiceStub(): AgentsService {
  return {
    failAgentRunEffect: vi.fn<AgentsService["failAgentRunEffect"]>(() =>
      Effect.succeed(buildStartRunResult().run)
    ),
    startAgentRunEffect: vi.fn<AgentsService["startAgentRunEffect"]>(() =>
      Effect.succeed(buildStartRunResult())
    ),
  } as unknown as AgentsService
}

function buildStartRunResult(): StartAgentRunResult {
  const now = new Date("2026-05-21T00:00:00.000Z")

  return {
    permissionSnapshot: {
      actorId: "key_123",
      actorType: "api_key",
      agentRunId: "agent_run_123",
      allowedToolIdsJson: ["documents.parse"],
      approvalPolicyJson: null,
      budgetJson: null,
      createdAt: now,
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
      createdAt: now,
      errorCode: null,
      errorMessage: null,
      failedAt: null,
      id: "agent_run_123",
      idempotencyKey: null,
      initiatingActorId: "key_123",
      initiatingActorType: "api_key",
      modelProfile: "fast",
      objective: "Draft questionnaire answers.",
      organizationId: "org_123",
      origin: "api",
      policyJson: null,
      requestId: null,
      startedAt: now,
      status: "running",
      triggerMessageId: null,
      updatedAt: now,
      workflowRunId: null,
      workspaceId: null,
    },
  }
}
