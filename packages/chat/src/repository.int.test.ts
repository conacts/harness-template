import { buildOrganization, buildUser, cleanupTestDatabaseResources } from "@repo/db/testing"
import { organization, user } from "@repo/db/schema"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { createDrizzleChatRepository, type ChatRepository } from "./repository/index.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: ChatRepository

const createdConversationIds: string[] = []
const createdOrganizationIds: string[] = []
const createdUserIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  repository = createDrizzleChatRepository(dbClient.db)

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    conversationIds: createdConversationIds,
    organizationIds: createdOrganizationIds,
    userIds: createdUserIds,
  })

  createdConversationIds.length = 0
  createdOrganizationIds.length = 0
  createdUserIds.length = 0
})

describe("Drizzle chat repository", () => {
  it("persists conversation ledgers while enforcing organization scoping", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const firstCreatedAt = new Date("2026-01-01T00:00:00.000Z")
    const secondCreatedAt = new Date("2026-01-01T00:00:01.000Z")
    const primaryOrganization = buildOrganization({
      id: `org_chat_repo_${runId}_primary`,
      slug: `chat-repo-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_chat_repo_${runId}_other`,
      slug: `chat-repo-${runId}-other`,
    })
    const primaryUser = buildUser({
      email: `chat-repo-${runId}-primary@example.test`,
      id: `user_chat_repo_${runId}_primary`,
    })
    const otherUser = buildUser({
      email: `chat-repo-${runId}-other@example.test`,
      id: `user_chat_repo_${runId}_other`,
    })

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)
    createdUserIds.push(primaryUser.id, otherUser.id)

    await dbClient.db.insert(user).values([primaryUser, otherUser])
    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])

    const primaryConversation = await Effect.runPromise(
      repository.createConversationEffect({
        createdAt: firstCreatedAt,
        createdByActor: {
          id: primaryUser.id,
          type: "user",
        },
        id: `conv_repo_${runId}_primary`,
        organizationId: primaryOrganization.id,
        ownerUserId: primaryUser.id,
        title: "Evidence review",
        visibility: "organization",
      })
    )
    const otherConversation = await Effect.runPromise(
      repository.createConversationEffect({
        createdAt: firstCreatedAt,
        createdByActor: {
          id: otherUser.id,
          type: "user",
        },
        id: `conv_repo_${runId}_other`,
        organizationId: otherOrganization.id,
        ownerUserId: otherUser.id,
        title: "Other evidence review",
      })
    )

    createdConversationIds.push(primaryConversation.id, otherConversation.id)

    const participant = await Effect.runPromise(
      repository.addConversationParticipantEffect({
        conversationId: primaryConversation.id,
        id: `convpart_repo_${runId}`,
        organizationId: primaryOrganization.id,
        participantType: "user",
        userId: primaryUser.id,
      })
    )
    const userMessage = await Effect.runPromise(
      repository.postConversationMessageEffect({
        conversationId: primaryConversation.id,
        createdAt: firstCreatedAt,
        createdByActor: {
          id: primaryUser.id,
          type: "user",
        },
        id: `convmsg_repo_${runId}_user`,
        organizationId: primaryOrganization.id,
        parts: [{ text: "Summarize this evidence.", type: "text" }],
        role: "user",
        source: "human",
      })
    )
    const stream = await Effect.runPromise(
      repository.startConversationStreamEffect({
        conversationId: primaryConversation.id,
        id: `convstream_repo_${runId}`,
        organizationId: primaryOrganization.id,
        startedAt: firstCreatedAt,
      })
    )
    const assistantMessage = await Effect.runPromise(
      repository.postConversationMessageEffect({
        conversationId: primaryConversation.id,
        createdAt: secondCreatedAt,
        createdByActor: {
          id: "agent_1",
          type: "agent",
        },
        agentRunId: "agent_run_1",
        id: `convmsg_repo_${runId}_assistant`,
        metadata: {
          confidence: 0.9,
        },
        organizationId: primaryOrganization.id,
        parts: [{ text: "The evidence is supported.", type: "text" }],
        role: "assistant",
        source: "agent",
      })
    )
    const completedStream = await Effect.runPromise(
      repository.completeConversationStreamEffect({
        completedAt: secondCreatedAt,
        conversationId: primaryConversation.id,
        organizationId: primaryOrganization.id,
        responseMessageId: assistantMessage.id,
        streamId: stream.id,
      })
    )

    await Effect.runPromise(
      repository.attachConversationMessageResourceEffect({
        conversationId: primaryConversation.id,
        conversationMessageId: userMessage.id,
        id: `convatt_repo_${runId}`,
        label: "Policy",
        organizationId: primaryOrganization.id,
        resourceId: "doc_1",
        resourceType: "document",
      })
    )
    await Effect.runPromise(
      repository.recordConversationMessageCitationEffect({
        conversationId: primaryConversation.id,
        conversationMessageId: assistantMessage.id,
        id: `convcite_repo_${runId}`,
        organizationId: primaryOrganization.id,
        partIndex: 0,
        quoteHash: "sha256:quote",
        resourceId: "doc_1",
        resourceType: "document",
      })
    )

    const wrongOrganizationFetch = await Effect.runPromise(
      repository.getConversationEffect({
        conversationId: primaryConversation.id,
        organizationId: otherOrganization.id,
      })
    )
    const visibleConversations = await Effect.runPromise(
      repository.listConversationsEffect({
        limit: 10,
        organizationId: primaryOrganization.id,
        ownerUserId: primaryUser.id,
      })
    )
    const fetchedUserMessage = await Effect.runPromise(
      repository.getConversationMessageEffect({
        conversationId: primaryConversation.id,
        conversationMessageId: userMessage.id,
        organizationId: primaryOrganization.id,
      })
    )
    const transcript = await Effect.runPromise(
      repository.getConversationTranscriptEffect({
        conversationId: primaryConversation.id,
        organizationId: primaryOrganization.id,
      })
    )
    const archived = await Effect.runPromise(
      repository.archiveConversationEffect({
        archivedAt: secondCreatedAt,
        conversationId: primaryConversation.id,
        organizationId: primaryOrganization.id,
      })
    )

    expect(wrongOrganizationFetch).toBeNull()
    expect(visibleConversations.map((record) => record.id)).toEqual([primaryConversation.id])
    expect(archived?.status).toBe("archived")
    expect(archived?.updatedAt).toBeInstanceOf(Date)
    expect(archived?.updatedAt.getTime()).toBeGreaterThanOrEqual(
      primaryConversation.updatedAt.getTime()
    )
    expect(fetchedUserMessage?.id).toBe(userMessage.id)
    expect(completedStream?.status).toBe("completed")
    expect(completedStream?.responseMessageId).toBe(assistantMessage.id)
    expect(completedStream?.updatedAt).toBeInstanceOf(Date)
    expect(completedStream?.updatedAt.getTime()).toBeGreaterThanOrEqual(stream.updatedAt.getTime())
    expect(transcript?.conversation.id).toBe(primaryConversation.id)
    expect(transcript?.participants.map((record) => record.id)).toEqual([participant.id])
    expect(transcript?.messages.map((record) => record.id)).toEqual([
      userMessage.id,
      assistantMessage.id,
    ])
    expect(transcript?.attachments.map((record) => record.id)).toEqual([`convatt_repo_${runId}`])
    expect(transcript?.citations.map((record) => record.id)).toEqual([`convcite_repo_${runId}`])
  })
})
