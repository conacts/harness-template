import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  auditEvent,
  chat,
  chatMessage,
  chatMessageCitation,
  chatParticipant,
  chatStream,
  organization,
  user,
} from "@repo/db/schema"
import { buildOrganization, buildUser, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { chatAuditActions } from "./audit/index.js"
import { ChatAuditRecordError } from "./errors.js"
import type { ChatAccessAuthorizationInput } from "./access.js"
import type { ChatActor } from "./chat.js"
import { createChatService, type ChatOrganizationContext } from "./service/index.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdChatIds: string[] = []
const createdOrganizationIds: string[] = []
const createdUserIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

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

describe("chat service transaction integration", () => {
  it("commits chat creation and required audit together", async () => {
    const { context, userRecord } = await createTestContext("create_commit")
    const chatId = `chat_service_tx_${crypto.randomUUID().slice(0, 8)}`
    const service = createChatService({
      createChatId: () => chatId,
    })

    const record = await Effect.runPromise(
      service.createChatEffect(context, {
        ownerUserId: userRecord.id,
        title: "Evidence review",
        visibility: "organization",
      })
    )
    const persistedChat = await getChat(chatId, context.organizationId)
    const auditEvents = await listChatAuditEvents(chatId, context.organizationId)

    createdChatIds.push(chatId)

    expect(record.id).toBe(chatId)
    expect(persistedChat?.id).toBe(chatId)
    expect(auditEvents.map((event) => event.action)).toEqual([chatAuditActions.chatCreated])
  })

  it("rolls back chat creation when required audit fails", async () => {
    const { context, userRecord } = await createTestContext("create_rollback", {
      context: {
        requestId: " ",
      },
    })
    const chatId = `chat_service_tx_${crypto.randomUUID().slice(0, 8)}`
    const service = createChatService({
      createChatId: () => chatId,
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createChatEffect(context, {
          ownerUserId: userRecord.id,
          title: "Audit failure",
        })
      )
    )
    const persistedChat = await getChat(chatId, context.organizationId)
    const auditEvents = await listOrganizationAuditEvents(context.organizationId)

    expect(error).toBeInstanceOf(ChatAuditRecordError)
    expect(persistedChat).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back chat archive when required audit fails", async () => {
    const { context, userRecord } = await createTestContext("archive_rollback")
    const chatRecord = await createChatFixture(context, userRecord.id)
    const service = createChatService({
      now: () => new Date("2026-05-23T18:30:00.000Z"),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.archiveChatEffect(
          {
            ...context,
            context: {
              requestId: " ",
            },
          },
          {
            chatId: chatRecord.id,
          }
        )
      )
    )
    const persistedChat = await getChat(chatRecord.id, context.organizationId)
    const archivedAuditEvents = await listAuditEventsByAction({
      action: chatAuditActions.chatArchived,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(ChatAuditRecordError)
    expect(persistedChat?.status).toBe("active")
    expect(persistedChat?.archivedAt).toBeNull()
    expect(archivedAuditEvents).toEqual([])
  })

  it("rolls back participant add when required audit fails", async () => {
    const { context, userRecord } = await createTestContext("participant_rollback")
    const chatRecord = await createChatFixture(context, userRecord.id)
    const participantId = `chatpart_service_tx_${crypto.randomUUID().slice(0, 8)}`
    const service = createChatService({
      createParticipantId: () => participantId,
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.addChatParticipantEffect(
          {
            ...context,
            context: {
              requestId: " ",
            },
          },
          {
            chatId: chatRecord.id,
            participantType: "user",
            userId: userRecord.id,
          }
        )
      )
    )
    const persistedParticipant = await getChatParticipant(participantId, context.organizationId)
    const participantAuditEvents = await listAuditEventsByAction({
      action: chatAuditActions.participantAdded,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(ChatAuditRecordError)
    expect(persistedParticipant).toBeNull()
    expect(participantAuditEvents).toEqual([])
  })

  it("rolls back message append when required audit fails", async () => {
    const { context, userRecord } = await createTestContext("message_rollback")
    const chatRecord = await createChatFixture(context, userRecord.id)
    const messageId = `chatmsg_service_tx_${crypto.randomUUID().slice(0, 8)}`
    const service = createChatService({
      createMessageId: () => messageId,
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.postChatMessageEffect(
          {
            ...context,
            context: {
              requestId: " ",
            },
          },
          {
            chatId: chatRecord.id,
            parts: [{ text: "Will this persist?", type: "text" }],
            role: "user",
            source: "human",
          }
        )
      )
    )
    const persistedMessage = await getChatMessage(messageId, context.organizationId)
    const messageAuditEvents = await listAuditEventsByAction({
      action: chatAuditActions.messagePosted,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(ChatAuditRecordError)
    expect(persistedMessage).toBeNull()
    expect(messageAuditEvents).toEqual([])
  })

  it("rolls back citation record when required audit fails", async () => {
    const { context, userRecord } = await createTestContext("citation_rollback")
    const chatRecord = await createChatFixture(context, userRecord.id)
    const service = createChatService({
      createCitationId: () => `chatcite_service_tx_${crypto.randomUUID().slice(0, 8)}`,
      createMessageId: () => `chatmsg_service_tx_${crypto.randomUUID().slice(0, 8)}`,
      executionLinks: {
        validateEffect: () => Effect.void,
      },
    })
    const responseMessage = await Effect.runPromise(
      service.postChatMessageEffect(context, {
        agentRunId: "agent_run_tx_1",
        chatId: chatRecord.id,
        parts: [{ text: "The answer is ready.", type: "text" }],
        role: "assistant",
        source: "agent",
      })
    )
    const citationId = `chatcite_service_tx_${crypto.randomUUID().slice(0, 8)}`
    const citationService = createChatService({
      createCitationId: () => citationId,
      linkedResources: {
        validateAttachmentEffect: () => Effect.void,
        validateCitationEffect: () => Effect.void,
      },
    })

    const error = await Effect.runPromise(
      Effect.flip(
        citationService.recordChatMessageCitationEffect(
          {
            ...context,
            context: {
              requestId: " ",
            },
          },
          {
            chatId: chatRecord.id,
            chatMessageId: responseMessage.id,
            resourceId: "doc_1",
            resourceType: "document",
          }
        )
      )
    )
    const persistedCitation = await getChatCitation(citationId, context.organizationId)
    const citationAuditEvents = await listAuditEventsByAction({
      action: chatAuditActions.messageCitationRecorded,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(ChatAuditRecordError)
    expect(persistedCitation).toBeNull()
    expect(citationAuditEvents).toEqual([])
  })

  it("rolls back stream start when required audit fails", async () => {
    const { context, userRecord } = await createTestContext("stream_start_rollback")
    const chatRecord = await createChatFixture(context, userRecord.id)
    const streamId = `chatstream_service_tx_${crypto.randomUUID().slice(0, 8)}`
    const service = createChatService({
      createStreamId: () => streamId,
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.startChatStreamEffect(
          {
            ...context,
            context: {
              requestId: " ",
            },
          },
          {
            chatId: chatRecord.id,
          }
        )
      )
    )
    const persistedStream = await getChatStream(streamId, context.organizationId)
    const streamAuditEvents = await listAuditEventsByAction({
      action: chatAuditActions.streamStarted,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(ChatAuditRecordError)
    expect(persistedStream).toBeNull()
    expect(streamAuditEvents).toEqual([])
  })

  it("rolls back stream completion when required audit fails", async () => {
    const { context, userRecord } = await createTestContext("stream_complete_rollback")
    const chatRecord = await createChatFixture(context, userRecord.id)
    const service = createChatService({
      createMessageId: () => `chatmsg_service_tx_${crypto.randomUUID().slice(0, 8)}`,
      createStreamId: () => `chatstream_service_tx_${crypto.randomUUID().slice(0, 8)}`,
      executionLinks: {
        validateEffect: () => Effect.void,
      },
    })
    const stream = await Effect.runPromise(
      service.startChatStreamEffect(context, {
        chatId: chatRecord.id,
      })
    )
    const responseMessage = await Effect.runPromise(
      service.postChatMessageEffect(context, {
        agentRunId: "agent_run_tx_1",
        chatId: chatRecord.id,
        parts: [{ text: "The answer is ready.", type: "text" }],
        role: "assistant",
        source: "agent",
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.completeChatStreamEffect(
          {
            ...context,
            context: {
              requestId: " ",
            },
          },
          {
            chatId: chatRecord.id,
            responseMessageId: responseMessage.id,
            streamId: stream.id,
          }
        )
      )
    )
    const persistedStream = await getChatStream(stream.id, context.organizationId)
    const completedAuditEvents = await listAuditEventsByAction({
      action: chatAuditActions.streamCompleted,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(ChatAuditRecordError)
    expect(persistedStream?.status).toBe("streaming")
    expect(persistedStream?.completedAt).toBeNull()
    expect(persistedStream?.responseMessageId).toBeNull()
    expect(completedAuditEvents).toEqual([])
  })

  it("rolls back stream failure when required audit fails", async () => {
    const { context, userRecord } = await createTestContext("stream_fail_rollback")
    const chatRecord = await createChatFixture(context, userRecord.id)
    const service = createChatService({
      createStreamId: () => `chatstream_service_tx_${crypto.randomUUID().slice(0, 8)}`,
    })
    const stream = await Effect.runPromise(
      service.startChatStreamEffect(context, {
        chatId: chatRecord.id,
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.failChatStreamEffect(
          {
            ...context,
            context: {
              requestId: " ",
            },
          },
          {
            chatId: chatRecord.id,
            errorMessage: "Provider failed.",
            streamId: stream.id,
          }
        )
      )
    )
    const persistedStream = await getChatStream(stream.id, context.organizationId)
    const failedAuditEvents = await listAuditEventsByAction({
      action: chatAuditActions.streamFailed,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(ChatAuditRecordError)
    expect(persistedStream?.status).toBe("streaming")
    expect(persistedStream?.failedAt).toBeNull()
    expect(failedAuditEvents).toEqual([])
  })

  it("rolls back stream cancellation when required audit fails", async () => {
    const { context, userRecord } = await createTestContext("stream_cancel_rollback")
    const chatRecord = await createChatFixture(context, userRecord.id)
    const service = createChatService({
      createStreamId: () => `chatstream_service_tx_${crypto.randomUUID().slice(0, 8)}`,
    })
    const stream = await Effect.runPromise(
      service.startChatStreamEffect(context, {
        chatId: chatRecord.id,
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.cancelChatStreamEffect(
          {
            ...context,
            context: {
              requestId: " ",
            },
          },
          {
            chatId: chatRecord.id,
            streamId: stream.id,
          }
        )
      )
    )
    const persistedStream = await getChatStream(stream.id, context.organizationId)
    const canceledAuditEvents = await listAuditEventsByAction({
      action: chatAuditActions.streamCanceled,
      organizationId: context.organizationId,
    })

    expect(error).toBeInstanceOf(ChatAuditRecordError)
    expect(persistedStream?.status).toBe("streaming")
    expect(persistedStream?.canceledAt).toBeNull()
    expect(canceledAuditEvents).toEqual([])
  })
})

async function createTestContext(label: string, overrides: Partial<ChatOrganizationContext> = {}) {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_chat_service_${label}_${runId}`,
    slug: `chat-service-${label}-${runId}`,
  })
  const userRecord = buildUser({
    email: `chat-service-${label}-${runId}@example.test`,
    id: `user_chat_service_${label}_${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)
  createdUserIds.push(userRecord.id)

  await dbClient.db.insert(user).values(userRecord)
  await dbClient.db.insert(organization).values(organizationRecord)

  return {
    context: {
      actor: {
        id: userRecord.id,
        type: "user",
      },
      authorization: createTestAuthorization(
        {
          id: userRecord.id,
          type: "user",
        },
        organizationRecord.id
      ),
      organizationId: organizationRecord.id,
      ...overrides,
    } satisfies ChatOrganizationContext,
    organizationRecord,
    userRecord,
  }
}

async function createChatFixture(context: ChatOrganizationContext, ownerUserId: string) {
  const chatId = `chat_service_fixture_${crypto.randomUUID().slice(0, 8)}`
  const service = createChatService({
    createChatId: () => chatId,
  })
  const record = await Effect.runPromise(
    service.createChatEffect(context, {
      ownerUserId,
      title: "Fixture chat",
    })
  )

  createdChatIds.push(record.id)

  return record
}

function createTestAuthorization(
  actor: ChatActor,
  organizationId: string
): ChatAccessAuthorizationInput {
  return {
    actor: {
      organizationId,
      type: "user",
      userId: actor.id ?? "user_1",
    },
    permissionGrants: [
      { permissions: ["create", "read", "update"], resource: "chat" },
      { permissions: ["create"], resource: "chat_message" },
      { permissions: ["read"], resource: "chat_message" },
      { permissions: ["create"], resource: "chat_message_attachment" },
      { permissions: ["create"], resource: "chat_message_citation" },
      { permissions: ["create"], resource: "chat_participant" },
      { permissions: ["create", "update"], resource: "chat_stream" },
    ],
  }
}

async function getChat(chatId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(chat)
    .where(and(eq(chat.id, chatId), eq(chat.organizationId, organizationId)))
    .limit(1)

  return rows[0] ?? null
}

async function getChatMessage(chatMessageId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(chatMessage)
    .where(and(eq(chatMessage.id, chatMessageId), eq(chatMessage.organizationId, organizationId)))
    .limit(1)

  return rows[0] ?? null
}

async function getChatParticipant(chatParticipantId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(chatParticipant)
    .where(
      and(
        eq(chatParticipant.id, chatParticipantId),
        eq(chatParticipant.organizationId, organizationId)
      )
    )
    .limit(1)

  return rows[0] ?? null
}

async function getChatCitation(chatCitationId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(chatMessageCitation)
    .where(
      and(
        eq(chatMessageCitation.id, chatCitationId),
        eq(chatMessageCitation.organizationId, organizationId)
      )
    )
    .limit(1)

  return rows[0] ?? null
}

async function getChatStream(streamId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(chatStream)
    .where(and(eq(chatStream.id, streamId), eq(chatStream.organizationId, organizationId)))
    .limit(1)

  return rows[0] ?? null
}

function listChatAuditEvents(chatId: string, organizationId: string) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(and(eq(auditEvent.organizationId, organizationId), eq(auditEvent.resourceId, chatId)))
}

function listAuditEventsByAction(input: {
  readonly action: string
  readonly organizationId: string
}) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(eq(auditEvent.action, input.action), eq(auditEvent.organizationId, input.organizationId))
    )
}

function listOrganizationAuditEvents(organizationId: string) {
  return dbClient.db.select().from(auditEvent).where(eq(auditEvent.organizationId, organizationId))
}
