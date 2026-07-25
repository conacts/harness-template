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
import { chatMessageResourceType, chatResourceType, type ChatActor } from "./chat.js"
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
    expect(auditEvents).toHaveLength(1)
    expect(auditEvents[0]).toMatchObject({
      action: chatAuditActions.chatCreated,
      resourceId: chatId,
      resourceType: chatResourceType,
      targetId: null,
      targetType: null,
    })
  })

  it("commits the remaining audited Chat lifecycle transitions with their rows", async () => {
    const { context, userRecord } = await createTestContext("lifecycle_commit")
    const runId = crypto.randomUUID().slice(0, 8)
    const now = new Date("2026-05-23T19:00:00.000Z")
    const chatId = `chat_service_lifecycle_${runId}`
    const participantId = `chatpart_service_lifecycle_${runId}`
    const messageId = `chatmsg_service_lifecycle_${runId}`
    const citationId = `chatcite_service_lifecycle_${runId}`
    let streamIdSequence = 0
    const service = createChatService({
      createChatId: () => chatId,
      createCitationId: () => citationId,
      createMessageId: () => messageId,
      createParticipantId: () => participantId,
      createStreamId: () => {
        streamIdSequence += 1

        return `chatstream_service_lifecycle_${runId}_${streamIdSequence}`
      },
      executionLinks: {
        validateEffect: () => Effect.void,
      },
      linkedResources: {
        validateAttachmentEffect: () => Effect.void,
        validateCitationEffect: () => Effect.void,
      },
      now: () => now,
    })

    const chatRecord = await Effect.runPromise(
      service.createChatEffect(context, {
        ownerUserId: userRecord.id,
        title: "Complete Chat lifecycle",
      })
    )

    createdChatIds.push(chatRecord.id)

    const participant = await Effect.runPromise(
      service.addChatParticipantEffect(context, {
        chatId: chatRecord.id,
        displayName: "Lifecycle reviewer",
        participantType: "user",
        userId: userRecord.id,
      })
    )
    const responseMessage = await Effect.runPromise(
      service.postChatMessageEffect(context, {
        agentRunId: "agent_run_lifecycle_commit",
        chatId: chatRecord.id,
        parts: [{ text: "The lifecycle response is ready.", type: "text" }],
        role: "assistant",
        source: "agent",
      })
    )
    const citation = await Effect.runPromise(
      service.recordChatMessageCitationEffect(context, {
        chatId: chatRecord.id,
        chatMessageId: responseMessage.id,
        partIndex: 0,
        resourceId: "source_lifecycle_commit",
        resourceType: "opaque_source",
      })
    )
    const runningStream = await Effect.runPromise(
      service.startChatStreamEffect(context, {
        chatId: chatRecord.id,
      })
    )
    const completingStream = await Effect.runPromise(
      service.startChatStreamEffect(context, {
        agentRunId: "agent_run_lifecycle_commit",
        chatId: chatRecord.id,
      })
    )
    const completedStream = await Effect.runPromise(
      service.completeChatStreamEffect(context, {
        chatId: chatRecord.id,
        responseMessageId: responseMessage.id,
        streamId: completingStream.id,
      })
    )
    const failingStream = await Effect.runPromise(
      service.startChatStreamEffect(context, {
        chatId: chatRecord.id,
      })
    )
    const failedStream = await Effect.runPromise(
      service.failChatStreamEffect(context, {
        chatId: chatRecord.id,
        errorCode: "provider_error",
        errorMessage: "Provider failed during the lifecycle journey.",
        streamId: failingStream.id,
      })
    )
    const cancelingStream = await Effect.runPromise(
      service.startChatStreamEffect(context, {
        chatId: chatRecord.id,
      })
    )
    const canceledStream = await Effect.runPromise(
      service.cancelChatStreamEffect(context, {
        chatId: chatRecord.id,
        streamId: cancelingStream.id,
      })
    )
    const archivedChat = await Effect.runPromise(
      service.archiveChatEffect(context, {
        chatId: chatRecord.id,
      })
    )

    const [
      persistedChat,
      persistedParticipant,
      persistedMessage,
      persistedCitation,
      persistedRunningStream,
      persistedCompletedStream,
      persistedFailedStream,
      persistedCanceledStream,
      auditEvents,
    ] = await Promise.all([
      getChat(chatRecord.id, context.organizationId),
      getChatParticipant(participant.id, context.organizationId),
      getChatMessage(responseMessage.id, context.organizationId),
      getChatCitation(citation.id, context.organizationId),
      getChatStream(runningStream.id, context.organizationId),
      getChatStream(completedStream.id, context.organizationId),
      getChatStream(failedStream.id, context.organizationId),
      getChatStream(canceledStream.id, context.organizationId),
      listOrganizationAuditEvents(context.organizationId),
    ])
    const auditReferences = auditEvents
      .map(
        (event) =>
          `${event.action}|${event.resourceType}:${event.resourceId}|${event.targetType ?? "none"}:${event.targetId ?? "none"}`
      )
      .sort()

    expect(archivedChat.status).toBe("archived")
    expect(persistedChat?.status).toBe("archived")
    expect(persistedChat?.archivedAt).toEqual(now)
    expect(persistedParticipant).toMatchObject({
      chatId: chatRecord.id,
      displayName: "Lifecycle reviewer",
      id: participantId,
      participantType: "user",
      userId: userRecord.id,
    })
    expect(persistedMessage).toMatchObject({
      agentRunId: "agent_run_lifecycle_commit",
      chatId: chatRecord.id,
      id: messageId,
      role: "assistant",
      source: "agent",
    })
    expect(persistedCitation).toMatchObject({
      chatId: chatRecord.id,
      chatMessageId: messageId,
      id: citationId,
      partIndex: 0,
      resourceId: "source_lifecycle_commit",
      resourceType: "opaque_source",
    })
    expect(persistedRunningStream).toMatchObject({
      chatId: chatRecord.id,
      id: runningStream.id,
      status: "streaming",
    })
    expect(persistedCompletedStream).toMatchObject({
      chatId: chatRecord.id,
      id: completedStream.id,
      responseMessageId: messageId,
      status: "completed",
    })
    expect(persistedFailedStream).toMatchObject({
      chatId: chatRecord.id,
      errorCode: "provider_error",
      errorMessage: "Provider failed during the lifecycle journey.",
      id: failedStream.id,
      status: "failed",
    })
    expect(persistedCanceledStream).toMatchObject({
      chatId: chatRecord.id,
      id: canceledStream.id,
      status: "canceled",
    })
    expect(auditReferences).toEqual(
      [
        `${chatAuditActions.chatArchived}|${chatResourceType}:${chatRecord.id}|none:none`,
        `${chatAuditActions.chatCreated}|${chatResourceType}:${chatRecord.id}|none:none`,
        `${chatAuditActions.messageCitationRecorded}|${chatResourceType}:${chatRecord.id}|chat_message_citation:${citation.id}`,
        `${chatAuditActions.messagePosted}|${chatResourceType}:${chatRecord.id}|${chatMessageResourceType}:${responseMessage.id}`,
        `${chatAuditActions.participantAdded}|${chatResourceType}:${chatRecord.id}|chat_participant:${participant.id}`,
        `${chatAuditActions.streamCanceled}|${chatResourceType}:${chatRecord.id}|chat_stream:${canceledStream.id}`,
        `${chatAuditActions.streamCompleted}|${chatResourceType}:${chatRecord.id}|chat_stream:${completedStream.id}`,
        `${chatAuditActions.streamFailed}|${chatResourceType}:${chatRecord.id}|chat_stream:${failedStream.id}`,
        `${chatAuditActions.streamStarted}|${chatResourceType}:${chatRecord.id}|chat_stream:${runningStream.id}`,
        `${chatAuditActions.streamStarted}|${chatResourceType}:${chatRecord.id}|chat_stream:${completingStream.id}`,
        `${chatAuditActions.streamStarted}|${chatResourceType}:${chatRecord.id}|chat_stream:${failingStream.id}`,
        `${chatAuditActions.streamStarted}|${chatResourceType}:${chatRecord.id}|chat_stream:${cancelingStream.id}`,
      ].sort()
    )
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
