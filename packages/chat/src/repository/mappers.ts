import { Effect, Schema } from "effect"

import type {
  Chat as ChatRow,
  ChatMessage as ChatMessageRow,
  ChatMessageAttachment as ChatMessageAttachmentRow,
  ChatMessageCitation as ChatMessageCitationRow,
  ChatParticipant as ChatParticipantRow,
  ChatStream as ChatStreamRow,
} from "@repo/db/schema"

import {
  chatJsonObjectSchema,
  chatMessagePartsSchema,
  type ChatJsonObject,
  type ChatMessageAttachmentRecord,
  type ChatMessageCitationRecord,
  type ChatMessageParts,
  type ChatMessageRecord,
  type ChatParticipantRecord,
  type ChatRecord,
  type ChatStreamRecord,
} from "../chat.js"
import { ChatRepositoryError } from "../errors.js"

export function mapChatRow(row: ChatRow): ChatRecord {
  return {
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    createdByActor: {
      id: row.createdByActorId,
      type: row.createdByActorType,
    },
    forkedFromChatId: row.forkedFromChatId,
    id: row.id,
    organizationId: row.organizationId,
    origin: row.origin,
    ownerUserId: row.ownerUserId,
    status: row.status,
    title: row.title,
    updatedAt: row.updatedAt,
    visibility: row.visibility,
    workspaceId: row.workspaceId,
  }
}

export function mapParticipantRow(row: ChatParticipantRow): ChatParticipantRecord {
  return {
    agentProfileId: row.agentProfileId,
    chatId: row.chatId,
    displayName: row.displayName,
    id: row.id,
    joinedAt: row.joinedAt,
    leftAt: row.leftAt,
    organizationId: row.organizationId,
    participantType: row.participantType,
    userId: row.userId,
    workspaceId: row.workspaceId,
  }
}

export const mapMessageRowEffect = Effect.fn("chat.repository.mapMessage")(function* (
  row: ChatMessageRow
) {
  const parts = yield* decodeMessagePartsEffect(row.partsJson, "mapChatMessage")
  const metadata = yield* decodeNullableJsonObjectEffect(row.metadataJson, "mapChatMessage")

  return {
    agentRunId: row.agentRunId,
    aiGenerationId: row.aiGenerationId,
    chatId: row.chatId,
    createdAt: row.createdAt,
    createdByActor: {
      id: row.createdByActorId,
      type: row.createdByActorType,
    },
    id: row.id,
    metadata,
    organizationId: row.organizationId,
    parts,
    role: row.role,
    source: row.source,
    workspaceId: row.workspaceId,
  } satisfies ChatMessageRecord
})

export const mapAttachmentRowEffect = Effect.fn("chat.repository.mapAttachment")(function* (
  row: ChatMessageAttachmentRow
) {
  const metadata = yield* decodeNullableJsonObjectEffect(
    row.metadataJson,
    "mapChatMessageAttachment"
  )

  return {
    chatId: row.chatId,
    chatMessageId: row.chatMessageId,
    createdAt: row.createdAt,
    id: row.id,
    label: row.label,
    metadata,
    organizationId: row.organizationId,
    resourceId: row.resourceId,
    resourceType: row.resourceType,
    storageObjectId: row.storageObjectId,
    workspaceId: row.workspaceId,
  } satisfies ChatMessageAttachmentRecord
})

export const mapCitationRowEffect = Effect.fn("chat.repository.mapCitation")(function* (
  row: ChatMessageCitationRow
) {
  const metadata = yield* decodeNullableJsonObjectEffect(row.metadataJson, "mapChatMessageCitation")

  return {
    chatId: row.chatId,
    chatMessageId: row.chatMessageId,
    createdAt: row.createdAt,
    documentChunkId: row.documentChunkId,
    documentId: row.documentId,
    documentSourceSpanId: row.documentSourceSpanId,
    id: row.id,
    metadata,
    organizationId: row.organizationId,
    partIndex: row.partIndex,
    quoteHash: row.quoteHash,
    resourceId: row.resourceId,
    resourceType: row.resourceType,
    workspaceId: row.workspaceId,
  } satisfies ChatMessageCitationRecord
})

export function mapStreamRow(row: ChatStreamRow): ChatStreamRecord {
  return {
    agentRunId: row.agentRunId,
    aiGenerationId: row.aiGenerationId,
    canceledAt: row.canceledAt,
    completedAt: row.completedAt,
    chatId: row.chatId,
    createdAt: row.createdAt,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    failedAt: row.failedAt,
    id: row.id,
    organizationId: row.organizationId,
    responseMessageId: row.responseMessageId,
    startedAt: row.startedAt,
    status: row.status,
    updatedAt: row.updatedAt,
    workspaceId: row.workspaceId,
  }
}

export function requireSingleRecord<T>(
  rows: readonly T[],
  args: {
    readonly message: string
    readonly operation: string
  }
): Effect.Effect<T, ChatRepositoryError> {
  const row = rows[0]

  if (row === undefined) {
    return Effect.fail(
      new ChatRepositoryError({
        cause: new Error(args.message),
        operation: args.operation,
      })
    )
  }

  return Effect.succeed(row)
}

function decodeNullableJsonObjectEffect(
  value: unknown,
  operation: string
): Effect.Effect<ChatJsonObject | null, ChatRepositoryError> {
  return Schema.decodeUnknownEffect(Schema.NullOr(chatJsonObjectSchema))(value).pipe(
    Effect.mapError(
      (cause) =>
        new ChatRepositoryError({
          cause,
          operation,
        })
    )
  )
}

function decodeMessagePartsEffect(
  value: unknown,
  operation: string
): Effect.Effect<ChatMessageParts, ChatRepositoryError> {
  return Schema.decodeUnknownEffect(chatMessagePartsSchema)(value).pipe(
    Effect.mapError(
      (cause) =>
        new ChatRepositoryError({
          cause,
          operation,
        })
    )
  )
}
