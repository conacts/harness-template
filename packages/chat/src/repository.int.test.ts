import { buildOrganization, buildUser, cleanupTestDatabaseResources } from "@repo/db/testing"
import { chatMessage, organization, user } from "@repo/db/schema"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { createDrizzleChatRepository, type ChatRepository } from "./repository/index.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: ChatRepository

const createdChatIds: string[] = []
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
    chatIds: createdChatIds,
    organizationIds: createdOrganizationIds,
    userIds: createdUserIds,
  })

  createdChatIds.length = 0
  createdOrganizationIds.length = 0
  createdUserIds.length = 0
})

describe("Drizzle chat repository", () => {
  it("persists chat ledgers while enforcing organization scoping", async () => {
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

    const primaryChat = await Effect.runPromise(
      repository.createChatEffect({
        createdAt: firstCreatedAt,
        createdByActor: {
          id: primaryUser.id,
          type: "user",
        },
        id: `chat_repo_${runId}_primary`,
        organizationId: primaryOrganization.id,
        ownerUserId: primaryUser.id,
        title: "Evidence review",
        visibility: "organization",
      })
    )
    const otherChat = await Effect.runPromise(
      repository.createChatEffect({
        createdAt: firstCreatedAt,
        createdByActor: {
          id: otherUser.id,
          type: "user",
        },
        id: `chat_repo_${runId}_other`,
        organizationId: otherOrganization.id,
        ownerUserId: otherUser.id,
        title: "Other evidence review",
      })
    )

    createdChatIds.push(primaryChat.id, otherChat.id)

    const participant = await Effect.runPromise(
      repository.addChatParticipantEffect({
        chatId: primaryChat.id,
        id: `chatpart_repo_${runId}`,
        organizationId: primaryOrganization.id,
        participantType: "user",
        userId: primaryUser.id,
      })
    )
    const userMessage = await Effect.runPromise(
      repository.postChatMessageEffect({
        chatId: primaryChat.id,
        createdAt: firstCreatedAt,
        createdByActor: {
          id: primaryUser.id,
          type: "user",
        },
        id: `chatmsg_repo_${runId}_user`,
        organizationId: primaryOrganization.id,
        parts: [{ text: "Summarize this evidence.", type: "text" }],
        role: "user",
        source: "human",
      })
    )
    const stream = await Effect.runPromise(
      repository.startChatStreamEffect({
        chatId: primaryChat.id,
        id: `chatstream_repo_${runId}`,
        organizationId: primaryOrganization.id,
        startedAt: firstCreatedAt,
      })
    )
    const assistantMessage = await Effect.runPromise(
      repository.postChatMessageEffect({
        chatId: primaryChat.id,
        createdAt: secondCreatedAt,
        createdByActor: {
          id: "agent_1",
          type: "agent",
        },
        agentRunId: "agent_run_1",
        id: `chatmsg_repo_${runId}_assistant`,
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
      repository.completeChatStreamEffect({
        completedAt: secondCreatedAt,
        chatId: primaryChat.id,
        organizationId: primaryOrganization.id,
        responseMessageId: assistantMessage.id,
        streamId: stream.id,
      })
    )

    await Effect.runPromise(
      repository.attachChatMessageResourceEffect({
        chatId: primaryChat.id,
        chatMessageId: userMessage.id,
        id: `chatatt_repo_${runId}`,
        label: "Policy",
        organizationId: primaryOrganization.id,
        resourceId: "doc_1",
        resourceType: "document",
      })
    )
    await Effect.runPromise(
      repository.recordChatMessageCitationEffect({
        chatId: primaryChat.id,
        chatMessageId: assistantMessage.id,
        id: `chatcite_repo_${runId}`,
        organizationId: primaryOrganization.id,
        partIndex: 0,
        quoteHash: "sha256:quote",
        resourceId: "doc_1",
        resourceType: "document",
      })
    )

    const wrongOrganizationFetch = await Effect.runPromise(
      repository.getChatEffect({
        chatId: primaryChat.id,
        organizationId: otherOrganization.id,
      })
    )
    const visibleChats = await Effect.runPromise(
      repository.listChatsEffect({
        limit: 10,
        organizationId: primaryOrganization.id,
        ownerUserId: primaryUser.id,
      })
    )
    const fetchedUserMessage = await Effect.runPromise(
      repository.getChatMessageEffect({
        chatId: primaryChat.id,
        chatMessageId: userMessage.id,
        organizationId: primaryOrganization.id,
      })
    )
    const transcript = await Effect.runPromise(
      repository.getChatTranscriptEffect({
        chatId: primaryChat.id,
        organizationId: primaryOrganization.id,
      })
    )
    const archived = await Effect.runPromise(
      repository.archiveChatEffect({
        archivedAt: secondCreatedAt,
        chatId: primaryChat.id,
        organizationId: primaryOrganization.id,
      })
    )

    expect(wrongOrganizationFetch).toBeNull()
    expect(visibleChats.map((record) => record.id)).toEqual([primaryChat.id])
    expect(archived?.status).toBe("archived")
    expect(archived?.updatedAt).toBeInstanceOf(Date)
    expect(archived?.updatedAt.getTime()).toBeGreaterThanOrEqual(primaryChat.updatedAt.getTime())
    expect(fetchedUserMessage?.id).toBe(userMessage.id)
    expect(completedStream?.status).toBe("completed")
    expect(completedStream?.responseMessageId).toBe(assistantMessage.id)
    expect(completedStream?.updatedAt).toBeInstanceOf(Date)
    expect(completedStream?.updatedAt.getTime()).toBeGreaterThanOrEqual(stream.updatedAt.getTime())
    expect(transcript?.chat.id).toBe(primaryChat.id)
    expect(transcript?.participants.map((record) => record.id)).toEqual([participant.id])
    expect(transcript?.messages.map((record) => record.id)).toEqual([
      userMessage.id,
      assistantMessage.id,
    ])
    expect(transcript?.attachments.map((record) => record.id)).toEqual([`chatatt_repo_${runId}`])
    expect(transcript?.citations.map((record) => record.id)).toEqual([`chatcite_repo_${runId}`])
  })

  it("returns complete transcripts without dropping messages after 500 rows", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const createdAt = new Date("2026-01-01T00:00:00.000Z")
    const primaryOrganization = buildOrganization({
      id: `org_chat_transcript_${runId}`,
      slug: `chat-transcript-${runId}`,
    })
    const primaryUser = buildUser({
      email: `chat-transcript-${runId}@example.test`,
      id: `user_chat_transcript_${runId}`,
    })

    createdOrganizationIds.push(primaryOrganization.id)
    createdUserIds.push(primaryUser.id)

    await dbClient.db.insert(user).values(primaryUser)
    await dbClient.db.insert(organization).values(primaryOrganization)

    const primaryChat = await Effect.runPromise(
      repository.createChatEffect({
        createdAt,
        createdByActor: {
          id: primaryUser.id,
          type: "user",
        },
        id: `chat_transcript_${runId}`,
        organizationId: primaryOrganization.id,
        ownerUserId: primaryUser.id,
        title: "Long transcript review",
        visibility: "organization",
      })
    )
    const messageRows = Array.from({ length: 505 }, (_, index) => {
      const sequence = String(index).padStart(3, "0")

      return {
        chatId: primaryChat.id,
        createdAt,
        createdByActorId: primaryUser.id,
        createdByActorType: "user" as const,
        id: `chatmsg_transcript_${runId}_${sequence}`,
        organizationId: primaryOrganization.id,
        partsJson: [{ text: `Message ${sequence}`, type: "text" }],
        role: "user" as const,
        source: "human" as const,
      }
    })

    createdChatIds.push(primaryChat.id)

    await dbClient.db.insert(chatMessage).values(messageRows)

    const transcript = await Effect.runPromise(
      repository.getChatTranscriptEffect({
        chatId: primaryChat.id,
        organizationId: primaryOrganization.id,
      })
    )

    expect(transcript?.messages).toHaveLength(505)
    expect(transcript?.messages[0]?.id).toBe(`chatmsg_transcript_${runId}_000`)
    expect(transcript?.messages.at(-1)?.id).toBe(`chatmsg_transcript_${runId}_504`)
  })
})
