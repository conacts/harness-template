import {
  buildChat,
  buildChatMessage,
  buildChatStream,
  buildOrganization,
  buildUser,
  buildWorkspace,
  cleanupTestDatabaseResources,
} from "@repo/db/testing"
import {
  agentRun,
  chat,
  chatMessage,
  chatStream,
  organization,
  user,
  workspace,
} from "@repo/db/schema"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { createDrizzleAgentsRepository, type AgentsRepository } from "./repository/index.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: AgentsRepository

const createdAgentProfileIds: string[] = []
const createdAgentRunIds: string[] = []
const createdChatIds: string[] = []
const createdChatMessageIds: string[] = []
const createdChatStreamIds: string[] = []
const createdOrganizationIds: string[] = []
const createdUserIds: string[] = []
const createdWorkspaceIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  repository = createDrizzleAgentsRepository(dbClient.db)

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    agentProfileIds: createdAgentProfileIds,
    agentRunIds: createdAgentRunIds,
    chatIds: createdChatIds,
    chatMessageIds: createdChatMessageIds,
    chatStreamIds: createdChatStreamIds,
    organizationIds: createdOrganizationIds,
    userIds: createdUserIds,
    workspaceIds: createdWorkspaceIds,
  })

  createdAgentProfileIds.length = 0
  createdAgentRunIds.length = 0
  createdChatIds.length = 0
  createdChatMessageIds.length = 0
  createdChatStreamIds.length = 0
  createdOrganizationIds.length = 0
  createdUserIds.length = 0
  createdWorkspaceIds.length = 0
})

describe("Drizzle agents repository", () => {
  it("traverses truthful deterministic run pages with equal timestamps", async () => {
    const testId = crypto.randomUUID().slice(0, 8)
    const testOrganization = buildOrganization({
      id: `org_agents_page_${testId}`,
      slug: `agents-page-${testId}`,
    })
    const testWorkspace = buildWorkspace({
      id: `workspace_agents_page_${testId}`,
      organizationId: testOrganization.id,
      slug: `agents-page-${testId}`,
    })
    const createdAt = new Date("2026-01-02T00:00:00.000Z")
    const runIds = [5, 4, 3, 2, 1].map((sequence) => `agent_run_page_${testId}_${sequence}`)

    createdOrganizationIds.push(testOrganization.id)
    createdWorkspaceIds.push(testWorkspace.id)
    createdAgentRunIds.push(...runIds)

    await dbClient.db.insert(organization).values(testOrganization)
    await dbClient.db.insert(workspace).values(testWorkspace)

    for (const id of runIds) {
      await Effect.runPromise(
        repository.createAgentRunEffect({
          allowedToolIdsJson: [],
          id,
          initiatingActorType: "system",
          modelProfile: "fast",
          objective: `Paginate ${id}.`,
          organizationId: testOrganization.id,
          origin: "api",
          startedAt: createdAt,
          workspaceId: testWorkspace.id,
        })
      )
      await dbClient.db.update(agentRun).set({ createdAt }).where(eq(agentRun.id, id))
    }

    const first = await Effect.runPromise(
      repository.listAgentRunsPageEffect({
        limit: 2,
        organizationId: testOrganization.id,
        workspaceId: testWorkspace.id,
      })
    )
    const second = await Effect.runPromise(
      repository.listAgentRunsPageEffect({
        cursor: first.nextAnchor ?? undefined,
        limit: 2,
        organizationId: testOrganization.id,
        workspaceId: testWorkspace.id,
      })
    )
    const third = await Effect.runPromise(
      repository.listAgentRunsPageEffect({
        cursor: second.nextAnchor ?? undefined,
        limit: 2,
        organizationId: testOrganization.id,
        workspaceId: testWorkspace.id,
      })
    )

    expect(first.runs.map(({ id }) => id)).toEqual(runIds.slice(0, 2))
    expect(second.runs.map(({ id }) => id)).toEqual(runIds.slice(2, 4))
    expect(third.runs.map(({ id }) => id)).toEqual(runIds.slice(4))
    expect([first.total, second.total, third.total]).toEqual([5, 5, 5])
    expect(first.nextAnchor).not.toBeNull()
    expect(second.nextAnchor).not.toBeNull()
    expect(third.nextAnchor).toBeNull()
  })

  it("preserves sub-millisecond timestamp anchors across page boundaries", async () => {
    const testId = crypto.randomUUID().slice(0, 8)
    const testOrganization = buildOrganization({
      id: `org_agents_precision_${testId}`,
      slug: `agents-precision-${testId}`,
    })
    const testWorkspace = buildWorkspace({
      id: `workspace_agents_precision_${testId}`,
      organizationId: testOrganization.id,
      slug: `agents-precision-${testId}`,
    })
    const runTimestamps = [
      [`agent_run_precision_${testId}_newest`, "2026-01-02T00:00:00.000900Z"],
      [`agent_run_precision_${testId}_middle`, "2026-01-02T00:00:00.000500Z"],
      [`agent_run_precision_${testId}_oldest`, "2026-01-02T00:00:00.000100Z"],
    ] as const

    createdOrganizationIds.push(testOrganization.id)
    createdWorkspaceIds.push(testWorkspace.id)
    createdAgentRunIds.push(...runTimestamps.map(([id]) => id))

    await dbClient.db.insert(organization).values(testOrganization)
    await dbClient.db.insert(workspace).values(testWorkspace)

    for (const [id, createdAt] of runTimestamps) {
      await Effect.runPromise(
        repository.createAgentRunEffect({
          allowedToolIdsJson: [],
          id,
          initiatingActorType: "system",
          modelProfile: "fast",
          objective: `Paginate ${id}.`,
          organizationId: testOrganization.id,
          origin: "api",
          startedAt: new Date(createdAt),
          workspaceId: testWorkspace.id,
        })
      )
      await dbClient.pool.query(
        'update "agent_run" set "created_at" = $1::timestamptz where "id" = $2',
        [createdAt, id]
      )
    }

    const first = await Effect.runPromise(
      repository.listAgentRunsPageEffect({
        limit: 1,
        organizationId: testOrganization.id,
        workspaceId: testWorkspace.id,
      })
    )
    const second = await Effect.runPromise(
      repository.listAgentRunsPageEffect({
        cursor: first.nextAnchor ?? undefined,
        limit: 1,
        organizationId: testOrganization.id,
        workspaceId: testWorkspace.id,
      })
    )
    const third = await Effect.runPromise(
      repository.listAgentRunsPageEffect({
        cursor: second.nextAnchor ?? undefined,
        limit: 1,
        organizationId: testOrganization.id,
        workspaceId: testWorkspace.id,
      })
    )

    expect(first.runs.map(({ id }) => id)).toEqual([runTimestamps[0][0]])
    expect(second.runs.map(({ id }) => id)).toEqual([runTimestamps[1][0]])
    expect(third.runs.map(({ id }) => id)).toEqual([runTimestamps[2][0]])
    expect(first.nextAnchor?.createdAt).toBe(runTimestamps[0][1])
    expect(second.nextAnchor?.createdAt).toBe(runTimestamps[1][1])
    expect(third.nextAnchor).toBeNull()
  })

  it("persists the agent ledger while enforcing organization scoping", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const startedAt = new Date("2026-01-01T00:00:00.000Z")
    const completedAt = new Date("2026-01-01T00:00:01.000Z")
    const primaryOrganization = buildOrganization({
      id: `org_agents_repo_${runId}_primary`,
      slug: `agents-repo-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_agents_repo_${runId}_other`,
      slug: `agents-repo-${runId}-other`,
    })
    const primaryUser = buildUser({
      email: `agents-repo-${runId}-primary@example.test`,
      id: `user_agents_repo_${runId}_primary`,
    })
    const otherUser = buildUser({
      email: `agents-repo-${runId}-other@example.test`,
      id: `user_agents_repo_${runId}_other`,
    })
    const primaryWorkspace = buildWorkspace({
      id: `workspace_agents_repo_${runId}_primary`,
      organizationId: primaryOrganization.id,
      slug: `agents-repo-${runId}-primary`,
    })
    const primaryChat = buildChat({
      id: `chat_agents_repo_${runId}_primary`,
      organizationId: primaryOrganization.id,
      ownerUserId: primaryUser.id,
      workspaceId: primaryWorkspace.id,
    })
    const triggerMessage = buildChatMessage({
      chatId: primaryChat.id,
      createdByActorId: primaryUser.id,
      id: `chatmsg_agents_repo_${runId}_trigger`,
      organizationId: primaryOrganization.id,
      workspaceId: primaryWorkspace.id,
    })
    const activeStream = buildChatStream({
      chatId: primaryChat.id,
      id: `chatstream_agents_repo_${runId}`,
      organizationId: primaryOrganization.id,
      startedAt,
      status: "streaming",
      workspaceId: primaryWorkspace.id,
    })

    createdChatIds.push(primaryChat.id)
    createdChatMessageIds.push(triggerMessage.id)
    createdChatStreamIds.push(activeStream.id)
    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)
    createdUserIds.push(primaryUser.id, otherUser.id)
    createdWorkspaceIds.push(primaryWorkspace.id)

    await dbClient.db.insert(user).values([primaryUser, otherUser])
    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])
    await dbClient.db.insert(workspace).values(primaryWorkspace)
    await dbClient.db.insert(chat).values(primaryChat)
    await dbClient.db.insert(chatMessage).values(triggerMessage)
    await dbClient.db.insert(chatStream).values(activeStream)

    const profile = await Effect.runPromise(
      repository.createAgentProfileEffect({
        defaultModelProfile: "reasoning",
        description: "Runs billing operations.",
        id: `agent_profile_repo_${runId}_primary`,
        instructionsVersion: "v1",
        metadataJson: { tier: "internal" },
        name: "Billing Agent",
        organizationId: primaryOrganization.id,
        slug: `billing-${runId}`,
      })
    )
    const otherProfile = await Effect.runPromise(
      repository.createAgentProfileEffect({
        defaultModelProfile: "fast",
        id: `agent_profile_repo_${runId}_other`,
        name: "Other Agent",
        organizationId: otherOrganization.id,
        slug: `other-${runId}`,
      })
    )

    createdAgentProfileIds.push(profile.id, otherProfile.id)

    const run = await Effect.runPromise(
      repository.createAgentRunEffect({
        agentProfileId: profile.id,
        allowedToolIdsJson: ["billing.charge"],
        budgetJson: { maxToolCalls: 1 },
        chatId: primaryChat.id,
        chatStreamId: activeStream.id,
        correlationId: `corr_${runId}`,
        id: `agent_run_repo_${runId}_primary`,
        initiatingActorId: primaryUser.id,
        initiatingActorType: "user",
        modelProfile: "reasoning",
        objective: "Charge an approved invoice.",
        organizationId: primaryOrganization.id,
        origin: "chat",
        policyJson: { approval: "required" },
        requestId: `req_${runId}`,
        startedAt,
        triggerMessageId: triggerMessage.id,
        workspaceId: primaryWorkspace.id,
      })
    )
    const otherRun = await Effect.runPromise(
      repository.createAgentRunEffect({
        agentProfileId: otherProfile.id,
        allowedToolIdsJson: ["weather.lookup"],
        id: `agent_run_repo_${runId}_other`,
        initiatingActorId: otherUser.id,
        initiatingActorType: "user",
        modelProfile: "fast",
        objective: "Check the weather.",
        organizationId: otherOrganization.id,
        origin: "api",
        startedAt,
      })
    )

    createdAgentRunIds.push(run.id, otherRun.id)

    const permissionSnapshot = await Effect.runPromise(
      repository.createAgentPermissionSnapshotEffect({
        actorId: primaryUser.id,
        actorType: "user",
        agentRunId: run.id,
        allowedToolIdsJson: ["billing.charge"],
        approvalPolicyJson: { approval: "required" },
        budgetJson: { maxToolCalls: 1 },
        id: `agent_perm_repo_${runId}`,
        organizationId: primaryOrganization.id,
        permissionsJson: ["billing:charge"],
        workspaceId: primaryWorkspace.id,
      })
    )
    const toolInvocation = await Effect.runPromise(
      repository.createAgentToolInvocationEffect({
        agentRunId: run.id,
        approvalRequired: true,
        id: `agent_tool_repo_${runId}`,
        inputHash: "sha256:input",
        organizationId: primaryOrganization.id,
        redactedInputJson: { amount: 100, invoiceId: "invoice_1" },
        status: "waiting_for_approval",
        toolCallId: `tool_call_${runId}`,
        toolId: "billing.charge",
        toolName: "billing_charge",
        workspaceId: primaryWorkspace.id,
      })
    )
    const approvalRequest = await Effect.runPromise(
      repository.createAgentApprovalRequestEffect({
        agentRunId: run.id,
        createdAt: startedAt,
        id: `agent_approval_repo_${runId}`,
        metadataJson: { risk: "billing" },
        organizationId: primaryOrganization.id,
        reason: "Billing tools require approval.",
        requestedByActorId: primaryUser.id,
        requestedByActorType: "user",
        toolInvocationId: toolInvocation.id,
        workspaceId: primaryWorkspace.id,
      })
    )
    const step = await Effect.runPromise(
      repository.createAgentRunStepEffect({
        agentRunId: run.id,
        approvalRequestId: approvalRequest.id,
        completedAt,
        id: `agent_step_repo_${runId}`,
        kind: "approval",
        metadataJson: { toolCallId: toolInvocation.toolCallId },
        organizationId: primaryOrganization.id,
        sequence: 1,
        startedAt,
        status: "completed",
        summary: "Approval requested.",
        title: "Request approval",
        toolInvocationId: toolInvocation.id,
        workspaceId: primaryWorkspace.id,
      })
    )
    const resolvedApproval = await Effect.runPromise(
      repository.updateAgentApprovalRequestStatusEffect({
        approvalRequestId: approvalRequest.id,
        organizationId: primaryOrganization.id,
        values: {
          resolvedAt: completedAt,
          resolvedByUserId: primaryUser.id,
          status: "approved",
        },
      })
    )
    const completedTool = await Effect.runPromise(
      repository.updateAgentToolInvocationStatusEffect({
        organizationId: primaryOrganization.id,
        toolInvocationId: toolInvocation.id,
        values: {
          completedAt,
          outputHash: "sha256:output",
          redactedOutputJson: { charged: true, receiptId: "receipt_1" },
          startedAt,
          status: "completed",
        },
      })
    )
    const artifact = await Effect.runPromise(
      repository.createAgentArtifactEffect({
        agentRunId: run.id,
        artifactType: "receipt",
        id: `agent_artifact_repo_${runId}`,
        label: "Billing receipt",
        metadataJson: { toolInvocationId: toolInvocation.id },
        organizationId: primaryOrganization.id,
        resourceId: "receipt_1",
        resourceType: "billing_receipt",
        workspaceId: primaryWorkspace.id,
      })
    )
    const completedRun = await Effect.runPromise(
      repository.updateAgentRunStatusEffect({
        agentRunId: run.id,
        organizationId: primaryOrganization.id,
        values: {
          completedAt,
          status: "completed",
        },
      })
    )

    const wrongOrganizationProfile = await Effect.runPromise(
      repository.findAgentProfileByIdEffect({
        agentProfileId: profile.id,
        organizationId: otherOrganization.id,
      })
    )
    const wrongOrganizationRun = await Effect.runPromise(
      repository.findAgentRunByIdEffect({
        agentRunId: run.id,
        organizationId: otherOrganization.id,
      })
    )
    const fetchedArtifact = await Effect.runPromise(
      repository.findAgentArtifactByIdEffect({
        agentArtifactId: artifact.id,
        organizationId: primaryOrganization.id,
      })
    )
    const wrongOrganizationArtifact = await Effect.runPromise(
      repository.findAgentArtifactByIdEffect({
        agentArtifactId: artifact.id,
        organizationId: otherOrganization.id,
      })
    )
    const visibleRuns = await Effect.runPromise(
      repository.listAgentRunsPageEffect({
        limit: 10,
        organizationId: primaryOrganization.id,
      })
    )
    const completedRuns = await Effect.runPromise(
      repository.listAgentRunsPageEffect({
        limit: 10,
        organizationId: primaryOrganization.id,
        status: "completed",
      })
    )
    const fetchedPermissionSnapshot = await Effect.runPromise(
      repository.findAgentPermissionSnapshotByRunIdEffect({
        agentRunId: run.id,
        organizationId: primaryOrganization.id,
      })
    )
    const fetchedTool = await Effect.runPromise(
      repository.findAgentToolInvocationByIdEffect({
        organizationId: primaryOrganization.id,
        toolInvocationId: toolInvocation.id,
      })
    )
    const fetchedToolByCallId = await Effect.runPromise(
      repository.findAgentToolInvocationByToolCallIdEffect({
        agentRunId: run.id,
        organizationId: primaryOrganization.id,
        toolCallId: `tool_call_${runId}`,
      })
    )
    const latestApproval = await Effect.runPromise(
      repository.findLatestAgentApprovalRequestByToolInvocationIdEffect({
        organizationId: primaryOrganization.id,
        toolInvocationId: toolInvocation.id,
      })
    )
    const fetchedChat = await Effect.runPromise(
      repository.findChatByIdEffect({ chatId: primaryChat.id })
    )
    const fetchedMessage = await Effect.runPromise(
      repository.findChatMessageByIdEffect({ chatMessageId: triggerMessage.id })
    )
    const fetchedStream = await Effect.runPromise(
      repository.findChatStreamByIdEffect({ chatStreamId: activeStream.id })
    )

    expect(profile.organizationId).toBe(primaryOrganization.id)
    expect(run.status).toBe("running")
    expect(run.chatId).toBe(primaryChat.id)
    expect(run.triggerMessageId).toBe(triggerMessage.id)
    expect(run.chatStreamId).toBe(activeStream.id)
    expect(permissionSnapshot.permissionsJson).toEqual(["billing:charge"])
    expect(toolInvocation.status).toBe("waiting_for_approval")
    expect(approvalRequest.status).toBe("pending")
    expect(step.approvalRequestId).toBe(approvalRequest.id)
    expect(resolvedApproval?.status).toBe("approved")
    expect(resolvedApproval?.resolvedByUserId).toBe(primaryUser.id)
    expect(completedTool?.status).toBe("completed")
    expect(completedTool?.outputHash).toBe("sha256:output")
    expect(artifact.resourceId).toBe("receipt_1")
    expect(completedRun?.status).toBe("completed")
    expect(completedRun?.updatedAt).toBeInstanceOf(Date)
    expect(wrongOrganizationProfile).toBeNull()
    expect(wrongOrganizationRun).toBeNull()
    expect(fetchedArtifact?.id).toBe(artifact.id)
    expect(fetchedArtifact?.workspaceId).toBe(primaryWorkspace.id)
    expect(wrongOrganizationArtifact).toBeNull()
    expect(visibleRuns.runs.map((record) => record.id)).toEqual([run.id])
    expect(completedRuns.runs.map((record) => record.id)).toEqual([run.id])
    expect(fetchedPermissionSnapshot?.id).toBe(permissionSnapshot.id)
    expect(fetchedTool?.id).toBe(toolInvocation.id)
    expect(fetchedToolByCallId?.id).toBe(toolInvocation.id)
    expect(latestApproval?.id).toBe(approvalRequest.id)
    expect(fetchedChat).toEqual({
      id: primaryChat.id,
      organizationId: primaryOrganization.id,
      workspaceId: primaryWorkspace.id,
    })
    expect(fetchedMessage).toEqual({
      chatId: primaryChat.id,
      id: triggerMessage.id,
      organizationId: primaryOrganization.id,
      workspaceId: primaryWorkspace.id,
    })
    expect(fetchedStream).toEqual({
      chatId: primaryChat.id,
      id: activeStream.id,
      organizationId: primaryOrganization.id,
      workspaceId: primaryWorkspace.id,
    })
  })
})
