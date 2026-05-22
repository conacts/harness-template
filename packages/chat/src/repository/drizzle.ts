import { and, asc, desc, eq, isNull, type SQL } from "drizzle-orm"
import { Effect } from "effect"

import {
  conversation,
  conversationMessage,
  conversationMessageAttachment,
  conversationMessageCitation,
  conversationParticipant,
  conversationStream,
  type ConversationStream as ConversationStreamRow,
} from "@repo/db/schema"

import type { ConversationStreamStatus, ConversationTranscript } from "../chat.js"
import { ChatRepositoryError } from "../errors.js"
import {
  mapAttachmentRowEffect,
  mapCitationRowEffect,
  mapConversationRow,
  mapMessageRowEffect,
  mapParticipantRow,
  mapStreamRow,
  requireSingleRecord,
} from "./mappers.js"
import type {
  ArchiveConversationRecordInput,
  CancelConversationStreamRecordInput,
  ChatDatabase,
  ChatRepository,
  CompleteConversationStreamRecordInput,
  CreateConversationMessageAttachmentRecordInput,
  CreateConversationMessageCitationRecordInput,
  CreateConversationMessageRecordInput,
  CreateConversationParticipantRecordInput,
  CreateConversationRecordInput,
  CreateConversationStreamRecordInput,
  FailConversationStreamRecordInput,
  GetConversationMessageRecordInput,
  GetConversationRecordInput,
  GetConversationStreamRecordInput,
  ListConversationMessageAttachmentRecordsInput,
  ListConversationMessageCitationRecordsInput,
  ListConversationMessageRecordsInput,
  ListConversationParticipantRecordsInput,
  ListConversationRecordsInput,
} from "./types.js"

type ConversationStreamStatusUpdateValues = Partial<
  Pick<
    ConversationStreamRow,
    "canceledAt" | "completedAt" | "errorCode" | "errorMessage" | "failedAt" | "responseMessageId"
  >
>

const transcriptMessageLimit = 500

export function createDrizzleChatRepository(database: ChatDatabase): ChatRepository {
  const createConversationEffect = Effect.fn("chat.repository.createConversation")(function* (
    input: CreateConversationRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .insert(conversation)
          .values({
            archivedAt: input.archivedAt ?? null,
            createdAt: input.createdAt,
            createdByActorId: input.createdByActor.id ?? null,
            createdByActorType: input.createdByActor.type,
            forkedFromConversationId: input.forkedFromConversationId ?? null,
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
          operation: "createConversation",
        }),
    })

    return mapConversationRow(
      yield* requireSingleRecord(rows, {
        message: "Conversation insert did not return a row.",
        operation: "createConversation",
      })
    )
  })

  const getConversationEffect = Effect.fn("chat.repository.getConversation")(function* (
    input: GetConversationRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(conversation)
          .where(
            and(
              eq(conversation.id, input.conversationId),
              eq(conversation.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "getConversation",
        }),
    })

    return rows[0] ? mapConversationRow(rows[0]) : null
  })

  const listConversationsEffect = Effect.fn("chat.repository.listConversations")(function* (
    input: ListConversationRecordsInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(conversation)
          .where(and(...createConversationListConditions(input)))
          .orderBy(desc(conversation.createdAt), desc(conversation.id))
          .limit(input.limit),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "listConversations",
        }),
    })

    return rows.map(mapConversationRow)
  })

  const archiveConversationEffect = Effect.fn("chat.repository.archiveConversation")(function* (
    input: ArchiveConversationRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(conversation)
          .set({
            archivedAt: input.archivedAt,
            status: "archived",
          })
          .where(
            and(
              eq(conversation.id, input.conversationId),
              eq(conversation.organizationId, input.organizationId)
            )
          )
          .returning(),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "archiveConversation",
        }),
    })

    return rows[0] ? mapConversationRow(rows[0]) : null
  })

  const addConversationParticipantEffect = Effect.fn("chat.repository.addConversationParticipant")(
    function* (input: CreateConversationParticipantRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .insert(conversationParticipant)
            .values({
              agentProfileId: input.agentProfileId ?? null,
              conversationId: input.conversationId,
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
            operation: "addConversationParticipant",
          }),
      })

      return mapParticipantRow(
        yield* requireSingleRecord(rows, {
          message: "Conversation participant insert did not return a row.",
          operation: "addConversationParticipant",
        })
      )
    }
  )

  const listConversationParticipantsEffect = Effect.fn(
    "chat.repository.listConversationParticipants"
  )(function* (input: ListConversationParticipantRecordsInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(conversationParticipant)
          .where(
            and(
              eq(conversationParticipant.conversationId, input.conversationId),
              eq(conversationParticipant.organizationId, input.organizationId)
            )
          )
          .orderBy(asc(conversationParticipant.joinedAt), asc(conversationParticipant.id)),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "listConversationParticipants",
        }),
    })

    return rows.map(mapParticipantRow)
  })

  const postConversationMessageEffect = Effect.fn("chat.repository.postMessage")(function* (
    input: CreateConversationMessageRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .insert(conversationMessage)
          .values({
            agentRunId: input.agentRunId ?? null,
            aiGenerationId: input.aiGenerationId ?? null,
            conversationId: input.conversationId,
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
          operation: "postConversationMessage",
        }),
    })

    return yield* mapMessageRowEffect(
      yield* requireSingleRecord(rows, {
        message: "Conversation message insert did not return a row.",
        operation: "postConversationMessage",
      })
    )
  })

  const listConversationMessagesEffect = Effect.fn("chat.repository.listConversationMessages")(
    function* (input: ListConversationMessageRecordsInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(conversationMessage)
            .where(
              and(
                eq(conversationMessage.conversationId, input.conversationId),
                eq(conversationMessage.organizationId, input.organizationId)
              )
            )
            .orderBy(asc(conversationMessage.createdAt), asc(conversationMessage.id))
            .limit(input.limit),
        catch: (cause) =>
          new ChatRepositoryError({
            cause,
            operation: "listConversationMessages",
          }),
      })

      return yield* Effect.forEach(rows, mapMessageRowEffect)
    }
  )

  const getConversationMessageEffect = Effect.fn("chat.repository.getConversationMessage")(
    function* (input: GetConversationMessageRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(conversationMessage)
            .where(
              and(
                eq(conversationMessage.id, input.conversationMessageId),
                eq(conversationMessage.conversationId, input.conversationId),
                eq(conversationMessage.organizationId, input.organizationId)
              )
            )
            .limit(1),
        catch: (cause) =>
          new ChatRepositoryError({
            cause,
            operation: "getConversationMessage",
          }),
      })

      return rows[0] ? yield* mapMessageRowEffect(rows[0]) : null
    }
  )

  const attachConversationMessageResourceEffect = Effect.fn(
    "chat.repository.attachMessageResource"
  )(function* (input: CreateConversationMessageAttachmentRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .insert(conversationMessageAttachment)
          .values({
            conversationId: input.conversationId,
            conversationMessageId: input.conversationMessageId,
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
          operation: "attachConversationMessageResource",
        }),
    })

    return yield* mapAttachmentRowEffect(
      yield* requireSingleRecord(rows, {
        message: "Conversation message attachment insert did not return a row.",
        operation: "attachConversationMessageResource",
      })
    )
  })

  const listConversationMessageAttachmentsEffect = Effect.fn(
    "chat.repository.listMessageAttachments"
  )(function* (input: ListConversationMessageAttachmentRecordsInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(conversationMessageAttachment)
          .where(
            and(
              eq(conversationMessageAttachment.conversationId, input.conversationId),
              eq(conversationMessageAttachment.organizationId, input.organizationId)
            )
          )
          .orderBy(
            asc(conversationMessageAttachment.createdAt),
            asc(conversationMessageAttachment.id)
          ),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "listConversationMessageAttachments",
        }),
    })

    return yield* Effect.forEach(rows, mapAttachmentRowEffect)
  })

  const recordConversationMessageCitationEffect = Effect.fn(
    "chat.repository.recordMessageCitation"
  )(function* (input: CreateConversationMessageCitationRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .insert(conversationMessageCitation)
          .values({
            conversationId: input.conversationId,
            conversationMessageId: input.conversationMessageId,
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
          operation: "recordConversationMessageCitation",
        }),
    })

    return yield* mapCitationRowEffect(
      yield* requireSingleRecord(rows, {
        message: "Conversation message citation insert did not return a row.",
        operation: "recordConversationMessageCitation",
      })
    )
  })

  const listConversationMessageCitationsEffect = Effect.fn("chat.repository.listMessageCitations")(
    function* (input: ListConversationMessageCitationRecordsInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(conversationMessageCitation)
            .where(
              and(
                eq(conversationMessageCitation.conversationId, input.conversationId),
                eq(conversationMessageCitation.organizationId, input.organizationId)
              )
            )
            .orderBy(
              asc(conversationMessageCitation.createdAt),
              asc(conversationMessageCitation.id)
            ),
        catch: (cause) =>
          new ChatRepositoryError({
            cause,
            operation: "listConversationMessageCitations",
          }),
      })

      return yield* Effect.forEach(rows, mapCitationRowEffect)
    }
  )

  const startConversationStreamEffect = Effect.fn("chat.repository.startStream")(function* (
    input: CreateConversationStreamRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .insert(conversationStream)
          .values({
            agentRunId: input.agentRunId ?? null,
            aiGenerationId: input.aiGenerationId ?? null,
            conversationId: input.conversationId,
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
          operation: "startConversationStream",
        }),
    })

    return mapStreamRow(
      yield* requireSingleRecord(rows, {
        message: "Conversation stream insert did not return a row.",
        operation: "startConversationStream",
      })
    )
  })

  const getConversationStreamEffect = Effect.fn("chat.repository.getStream")(function* (
    input: GetConversationStreamRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(conversationStream)
          .where(
            and(
              eq(conversationStream.id, input.streamId),
              eq(conversationStream.conversationId, input.conversationId),
              eq(conversationStream.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "getConversationStream",
        }),
    })

    return rows[0] ? mapStreamRow(rows[0]) : null
  })

  const completeConversationStreamEffect = Effect.fn("chat.repository.completeStream")(function* (
    input: CompleteConversationStreamRecordInput
  ) {
    const rows = yield* updateConversationStreamStatusEffect({
      database,
      input,
      operation: "completeConversationStream",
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

  const failConversationStreamEffect = Effect.fn("chat.repository.failStream")(function* (
    input: FailConversationStreamRecordInput
  ) {
    const rows = yield* updateConversationStreamStatusEffect({
      database,
      input,
      operation: "failConversationStream",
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

  const cancelConversationStreamEffect = Effect.fn("chat.repository.cancelStream")(function* (
    input: CancelConversationStreamRecordInput
  ) {
    const rows = yield* updateConversationStreamStatusEffect({
      database,
      input,
      operation: "cancelConversationStream",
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

  const getConversationTranscriptEffect = Effect.fn("chat.repository.getConversationTranscript")(
    function* (input: GetConversationRecordInput) {
      const record = yield* getConversationEffect(input)

      if (!record) {
        return null
      }

      const [participants, messages, attachments, citations] = yield* Effect.all([
        listConversationParticipantsEffect(input),
        listConversationMessagesEffect({
          ...input,
          limit: transcriptMessageLimit,
        }),
        listConversationMessageAttachmentsEffect(input),
        listConversationMessageCitationsEffect(input),
      ])

      return {
        attachments,
        citations,
        conversation: record,
        messages,
        participants,
      } satisfies ConversationTranscript
    }
  )

  return {
    addConversationParticipantEffect,
    archiveConversationEffect,
    attachConversationMessageResourceEffect,
    cancelConversationStreamEffect,
    completeConversationStreamEffect,
    createConversationEffect,
    failConversationStreamEffect,
    getConversationEffect,
    getConversationMessageEffect,
    getConversationStreamEffect,
    getConversationTranscriptEffect,
    listConversationMessageAttachmentsEffect,
    listConversationMessageCitationsEffect,
    listConversationMessagesEffect,
    listConversationParticipantsEffect,
    listConversationsEffect,
    postConversationMessageEffect,
    recordConversationMessageCitationEffect,
    startConversationStreamEffect,
  }
}

function createConversationListConditions(input: ListConversationRecordsInput): SQL[] {
  const conditions: SQL[] = [eq(conversation.organizationId, input.organizationId)]

  if (input.ownerUserId) {
    conditions.push(eq(conversation.ownerUserId, input.ownerUserId))
  }

  if (input.status) {
    conditions.push(eq(conversation.status, input.status))
  }

  if (input.visibility) {
    conditions.push(eq(conversation.visibility, input.visibility))
  }

  if (input.workspaceId !== undefined) {
    conditions.push(
      input.workspaceId === null
        ? isNull(conversation.workspaceId)
        : eq(conversation.workspaceId, input.workspaceId)
    )
  }

  return conditions
}

function updateConversationStreamStatusEffect(input: {
  readonly database: ChatDatabase
  readonly input:
    | CancelConversationStreamRecordInput
    | CompleteConversationStreamRecordInput
    | FailConversationStreamRecordInput
  readonly operation: string
  readonly status: ConversationStreamStatus
  readonly values: ConversationStreamStatusUpdateValues
}) {
  return Effect.tryPromise({
    try: () =>
      input.database
        .update(conversationStream)
        .set({
          ...input.values,
          status: input.status,
        })
        .where(
          and(
            eq(conversationStream.id, input.input.streamId),
            eq(conversationStream.conversationId, input.input.conversationId),
            eq(conversationStream.organizationId, input.input.organizationId),
            eq(conversationStream.status, "streaming")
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
