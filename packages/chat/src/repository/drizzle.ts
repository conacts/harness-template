import { and, asc, desc, eq, isNull, type SQL } from "drizzle-orm"
import { Effect } from "effect"

import {
  chat,
  chatMessage,
  chatMessageAttachment,
  chatMessageCitation,
  chatParticipant,
  chatStream,
  type ChatStream as ChatStreamRow,
} from "@repo/db/schema"

import type { ChatStreamStatus, ChatTranscript } from "../chat.js"
import { ChatRepositoryError } from "../errors.js"
import {
  mapAttachmentRowEffect,
  mapCitationRowEffect,
  mapChatRow,
  mapMessageRowEffect,
  mapParticipantRow,
  mapStreamRow,
  requireSingleRecord,
} from "./mappers.js"
import type {
  ArchiveChatRecordInput,
  CancelChatStreamRecordInput,
  ChatDatabase,
  ChatRepository,
  CompleteChatStreamRecordInput,
  CreateChatMessageAttachmentRecordInput,
  CreateChatMessageCitationRecordInput,
  CreateChatMessageRecordInput,
  CreateChatParticipantRecordInput,
  CreateChatRecordInput,
  CreateChatStreamRecordInput,
  FailChatStreamRecordInput,
  GetChatMessageRecordInput,
  GetChatRecordInput,
  GetChatStreamRecordInput,
  ListChatMessageAttachmentRecordsInput,
  ListChatMessageCitationRecordsInput,
  ListChatMessageRecordsInput,
  ListChatParticipantRecordsInput,
  ListChatRecordsInput,
} from "./types.js"

type ChatStreamStatusUpdateValues = Partial<
  Pick<
    ChatStreamRow,
    "canceledAt" | "completedAt" | "errorCode" | "errorMessage" | "failedAt" | "responseMessageId"
  >
>

export function createDrizzleChatRepository(database: ChatDatabase): ChatRepository {
  const createChatEffect = Effect.fn("chat.repository.createChat")(function* (
    input: CreateChatRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .insert(chat)
          .values({
            archivedAt: input.archivedAt ?? null,
            createdAt: input.createdAt,
            createdByActorId: input.createdByActor.id ?? null,
            createdByActorType: input.createdByActor.type,
            forkedFromChatId: input.forkedFromChatId ?? null,
            id: input.id,
            organizationId: input.organizationId,
            origin: input.origin ?? "user",
            ownerUserId: input.ownerUserId,
            status: input.status ?? "active",
            title: input.title,
            updatedAt: input.updatedAt,
            visibility: input.visibility ?? "private",
            workspaceId: input.workspaceId ?? null,
          })
          .returning(),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "createChat",
        }),
    })

    return mapChatRow(
      yield* requireSingleRecord(rows, {
        message: "Chat insert did not return a row.",
        operation: "createChat",
      })
    )
  })

  const getChatEffect = Effect.fn("chat.repository.getChat")(function* (input: GetChatRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(chat)
          .where(and(eq(chat.id, input.chatId), eq(chat.organizationId, input.organizationId)))
          .limit(1),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "getChat",
        }),
    })

    return rows[0] ? mapChatRow(rows[0]) : null
  })

  const listChatsEffect = Effect.fn("chat.repository.listChats")(function* (
    input: ListChatRecordsInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(chat)
          .where(and(...createChatListConditions(input)))
          .orderBy(desc(chat.createdAt), desc(chat.id))
          .limit(input.limit),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "listChats",
        }),
    })

    return rows.map(mapChatRow)
  })

  const archiveChatEffect = Effect.fn("chat.repository.archiveChat")(function* (
    input: ArchiveChatRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(chat)
          .set({
            archivedAt: input.archivedAt,
            status: "archived",
          })
          .where(and(eq(chat.id, input.chatId), eq(chat.organizationId, input.organizationId)))
          .returning(),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "archiveChat",
        }),
    })

    return rows[0] ? mapChatRow(rows[0]) : null
  })

  const addChatParticipantEffect = Effect.fn("chat.repository.addChatParticipant")(function* (
    input: CreateChatParticipantRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .insert(chatParticipant)
          .values({
            agentProfileId: input.agentProfileId ?? null,
            chatId: input.chatId,
            displayName: input.displayName ?? null,
            id: input.id,
            joinedAt: input.joinedAt,
            leftAt: input.leftAt ?? null,
            organizationId: input.organizationId,
            participantType: input.participantType,
            userId: input.userId ?? null,
            workspaceId: input.workspaceId ?? null,
          })
          .returning(),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "addChatParticipant",
        }),
    })

    return mapParticipantRow(
      yield* requireSingleRecord(rows, {
        message: "Chat participant insert did not return a row.",
        operation: "addChatParticipant",
      })
    )
  })

  const listChatParticipantsEffect = Effect.fn("chat.repository.listChatParticipants")(function* (
    input: ListChatParticipantRecordsInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(chatParticipant)
          .where(
            and(
              eq(chatParticipant.chatId, input.chatId),
              eq(chatParticipant.organizationId, input.organizationId)
            )
          )
          .orderBy(asc(chatParticipant.joinedAt), asc(chatParticipant.id)),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "listChatParticipants",
        }),
    })

    return rows.map(mapParticipantRow)
  })

  const postChatMessageEffect = Effect.fn("chat.repository.postMessage")(function* (
    input: CreateChatMessageRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .insert(chatMessage)
          .values({
            agentRunId: input.agentRunId ?? null,
            aiGenerationId: input.aiGenerationId ?? null,
            chatId: input.chatId,
            createdAt: input.createdAt,
            createdByActorId: input.createdByActor.id ?? null,
            createdByActorType: input.createdByActor.type,
            id: input.id,
            metadataJson: input.metadata ?? null,
            organizationId: input.organizationId,
            partsJson: input.parts,
            role: input.role,
            source: input.source,
            workspaceId: input.workspaceId ?? null,
          })
          .returning(),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "postChatMessage",
        }),
    })

    return yield* mapMessageRowEffect(
      yield* requireSingleRecord(rows, {
        message: "Chat message insert did not return a row.",
        operation: "postChatMessage",
      })
    )
  })

  const listChatMessagesEffect = Effect.fn("chat.repository.listChatMessages")(function* (
    input: ListChatMessageRecordsInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.chatId, input.chatId),
              eq(chatMessage.organizationId, input.organizationId)
            )
          )
          .orderBy(asc(chatMessage.createdAt), asc(chatMessage.id))
          .limit(input.limit),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "listChatMessages",
        }),
    })

    return yield* Effect.forEach(rows, mapMessageRowEffect)
  })

  const getChatMessageEffect = Effect.fn("chat.repository.getChatMessage")(function* (
    input: GetChatMessageRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.id, input.chatMessageId),
              eq(chatMessage.chatId, input.chatId),
              eq(chatMessage.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "getChatMessage",
        }),
    })

    return rows[0] ? yield* mapMessageRowEffect(rows[0]) : null
  })

  const attachChatMessageResourceEffect = Effect.fn("chat.repository.attachMessageResource")(
    function* (input: CreateChatMessageAttachmentRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .insert(chatMessageAttachment)
            .values({
              chatId: input.chatId,
              chatMessageId: input.chatMessageId,
              createdAt: input.createdAt,
              id: input.id,
              label: input.label ?? null,
              metadataJson: input.metadata ?? null,
              organizationId: input.organizationId,
              resourceId: input.resourceId,
              resourceType: input.resourceType,
              storageObjectId: input.storageObjectId ?? null,
              workspaceId: input.workspaceId ?? null,
            })
            .returning(),
        catch: (cause) =>
          new ChatRepositoryError({
            cause,
            operation: "attachChatMessageResource",
          }),
      })

      return yield* mapAttachmentRowEffect(
        yield* requireSingleRecord(rows, {
          message: "Chat message attachment insert did not return a row.",
          operation: "attachChatMessageResource",
        })
      )
    }
  )

  const listChatMessageAttachmentsEffect = Effect.fn("chat.repository.listMessageAttachments")(
    function* (input: ListChatMessageAttachmentRecordsInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(chatMessageAttachment)
            .where(
              and(
                eq(chatMessageAttachment.chatId, input.chatId),
                eq(chatMessageAttachment.organizationId, input.organizationId)
              )
            )
            .orderBy(asc(chatMessageAttachment.createdAt), asc(chatMessageAttachment.id)),
        catch: (cause) =>
          new ChatRepositoryError({
            cause,
            operation: "listChatMessageAttachments",
          }),
      })

      return yield* Effect.forEach(rows, mapAttachmentRowEffect)
    }
  )

  const recordChatMessageCitationEffect = Effect.fn("chat.repository.recordMessageCitation")(
    function* (input: CreateChatMessageCitationRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .insert(chatMessageCitation)
            .values({
              chatId: input.chatId,
              chatMessageId: input.chatMessageId,
              createdAt: input.createdAt,
              documentChunkId: input.documentChunkId ?? null,
              documentId: input.documentId ?? null,
              documentSourceSpanId: input.documentSourceSpanId ?? null,
              id: input.id,
              metadataJson: input.metadata ?? null,
              organizationId: input.organizationId,
              partIndex: input.partIndex ?? null,
              quoteHash: input.quoteHash ?? null,
              resourceId: input.resourceId,
              resourceType: input.resourceType,
              workspaceId: input.workspaceId ?? null,
            })
            .returning(),
        catch: (cause) =>
          new ChatRepositoryError({
            cause,
            operation: "recordChatMessageCitation",
          }),
      })

      return yield* mapCitationRowEffect(
        yield* requireSingleRecord(rows, {
          message: "Chat message citation insert did not return a row.",
          operation: "recordChatMessageCitation",
        })
      )
    }
  )

  const listChatMessageCitationsEffect = Effect.fn("chat.repository.listMessageCitations")(
    function* (input: ListChatMessageCitationRecordsInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(chatMessageCitation)
            .where(
              and(
                eq(chatMessageCitation.chatId, input.chatId),
                eq(chatMessageCitation.organizationId, input.organizationId)
              )
            )
            .orderBy(asc(chatMessageCitation.createdAt), asc(chatMessageCitation.id)),
        catch: (cause) =>
          new ChatRepositoryError({
            cause,
            operation: "listChatMessageCitations",
          }),
      })

      return yield* Effect.forEach(rows, mapCitationRowEffect)
    }
  )

  const startChatStreamEffect = Effect.fn("chat.repository.startStream")(function* (
    input: CreateChatStreamRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .insert(chatStream)
          .values({
            agentRunId: input.agentRunId ?? null,
            aiGenerationId: input.aiGenerationId ?? null,
            chatId: input.chatId,
            createdAt: input.createdAt,
            id: input.id,
            organizationId: input.organizationId,
            startedAt: input.startedAt,
            status: "streaming",
            updatedAt: input.updatedAt,
            workspaceId: input.workspaceId ?? null,
          })
          .returning(),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "startChatStream",
        }),
    })

    return mapStreamRow(
      yield* requireSingleRecord(rows, {
        message: "Chat stream insert did not return a row.",
        operation: "startChatStream",
      })
    )
  })

  const getChatStreamEffect = Effect.fn("chat.repository.getStream")(function* (
    input: GetChatStreamRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(chatStream)
          .where(
            and(
              eq(chatStream.id, input.streamId),
              eq(chatStream.chatId, input.chatId),
              eq(chatStream.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "getChatStream",
        }),
    })

    return rows[0] ? mapStreamRow(rows[0]) : null
  })

  const completeChatStreamEffect = Effect.fn("chat.repository.completeStream")(function* (
    input: CompleteChatStreamRecordInput
  ) {
    const rows = yield* updateChatStreamStatusEffect({
      database,
      input,
      operation: "completeChatStream",
      status: "completed",
      values: {
        canceledAt: null,
        completedAt: input.completedAt,
        errorCode: null,
        errorMessage: null,
        failedAt: null,
        responseMessageId: input.responseMessageId,
      },
    })

    return rows[0] ? mapStreamRow(rows[0]) : null
  })

  const failChatStreamEffect = Effect.fn("chat.repository.failStream")(function* (
    input: FailChatStreamRecordInput
  ) {
    const rows = yield* updateChatStreamStatusEffect({
      database,
      input,
      operation: "failChatStream",
      status: "failed",
      values: {
        canceledAt: null,
        completedAt: null,
        errorCode: input.errorCode ?? null,
        errorMessage: input.errorMessage,
        failedAt: input.failedAt,
        responseMessageId: null,
      },
    })

    return rows[0] ? mapStreamRow(rows[0]) : null
  })

  const cancelChatStreamEffect = Effect.fn("chat.repository.cancelStream")(function* (
    input: CancelChatStreamRecordInput
  ) {
    const rows = yield* updateChatStreamStatusEffect({
      database,
      input,
      operation: "cancelChatStream",
      status: "canceled",
      values: {
        canceledAt: input.canceledAt,
        completedAt: null,
        errorCode: null,
        errorMessage: null,
        failedAt: null,
        responseMessageId: null,
      },
    })

    return rows[0] ? mapStreamRow(rows[0]) : null
  })

  const getChatTranscriptEffect = Effect.fn("chat.repository.getChatTranscript")(function* (
    input: GetChatRecordInput
  ) {
    const record = yield* getChatEffect(input)

    if (!record) {
      return null
    }

    const [participants, messages, attachments, citations] = yield* Effect.all([
      listChatParticipantsEffect(input),
      listAllChatMessagesEffect(database, input),
      listChatMessageAttachmentsEffect(input),
      listChatMessageCitationsEffect(input),
    ])

    return {
      attachments,
      citations,
      chat: record,
      messages,
      participants,
    } satisfies ChatTranscript
  })

  return {
    addChatParticipantEffect,
    archiveChatEffect,
    attachChatMessageResourceEffect,
    cancelChatStreamEffect,
    completeChatStreamEffect,
    createChatEffect,
    failChatStreamEffect,
    getChatEffect,
    getChatMessageEffect,
    getChatStreamEffect,
    getChatTranscriptEffect,
    listChatMessageAttachmentsEffect,
    listChatMessageCitationsEffect,
    listChatMessagesEffect,
    listChatParticipantsEffect,
    listChatsEffect,
    postChatMessageEffect,
    recordChatMessageCitationEffect,
    startChatStreamEffect,
  }
}

const listAllChatMessagesEffect = Effect.fn("chat.repository.listAllChatMessages")(function* (
  database: ChatDatabase,
  input: GetChatRecordInput
) {
  const rows = yield* Effect.tryPromise({
    try: () =>
      database
        .select()
        .from(chatMessage)
        .where(
          and(
            eq(chatMessage.chatId, input.chatId),
            eq(chatMessage.organizationId, input.organizationId)
          )
        )
        .orderBy(asc(chatMessage.createdAt), asc(chatMessage.id)),
    catch: (cause) =>
      new ChatRepositoryError({
        cause,
        operation: "listAllChatMessages",
      }),
  })

  return yield* Effect.forEach(rows, mapMessageRowEffect)
})

function createChatListConditions(input: ListChatRecordsInput): SQL[] {
  const conditions: SQL[] = [eq(chat.organizationId, input.organizationId)]

  if (
    input.ownerUserId !== null &&
    input.ownerUserId !== undefined &&
    input.ownerUserId.length > 0
  ) {
    conditions.push(eq(chat.ownerUserId, input.ownerUserId))
  }

  if (input.status) {
    conditions.push(eq(chat.status, input.status))
  }

  if (input.visibility) {
    conditions.push(eq(chat.visibility, input.visibility))
  }

  if (input.workspaceId !== undefined) {
    conditions.push(
      input.workspaceId === null
        ? isNull(chat.workspaceId)
        : eq(chat.workspaceId, input.workspaceId)
    )
  }

  return conditions
}

function updateChatStreamStatusEffect(input: {
  readonly database: ChatDatabase
  readonly input:
    | CancelChatStreamRecordInput
    | CompleteChatStreamRecordInput
    | FailChatStreamRecordInput
  readonly operation: string
  readonly status: ChatStreamStatus
  readonly values: ChatStreamStatusUpdateValues
}) {
  return Effect.tryPromise({
    try: () =>
      input.database
        .update(chatStream)
        .set({
          ...input.values,
          status: input.status,
        })
        .where(
          and(
            eq(chatStream.id, input.input.streamId),
            eq(chatStream.chatId, input.input.chatId),
            eq(chatStream.organizationId, input.input.organizationId),
            eq(chatStream.status, "streaming")
          )
        )
        .returning(),
    catch: (cause) =>
      new ChatRepositoryError({
        cause,
        operation: input.operation,
      }),
  })
}
