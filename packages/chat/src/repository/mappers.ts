import { Effect, Schema } from "effect"

import type {
  Conversation as ConversationRow,
  ConversationMessage as ConversationMessageRow,
  ConversationMessageAttachment as ConversationMessageAttachmentRow,
  ConversationMessageCitation as ConversationMessageCitationRow,
  ConversationParticipant as ConversationParticipantRow,
  ConversationStream as ConversationStreamRow,
} from "@repo/db/schema"

import {
  conversationJsonObjectSchema,
  conversationMessagePartsSchema,
  type ConversationJsonObject,
  type ConversationMessageAttachmentRecord,
  type ConversationMessageCitationRecord,
  type ConversationMessageParts,
  type ConversationMessageRecord,
  type ConversationParticipantRecord,
  type ConversationRecord,
  type ConversationStreamRecord,
} from "../chat.js"
import { ChatRepositoryError } from "../errors.js"

export function mapConversationRow(row: ConversationRow): ConversationRecord {
  return {
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    createdByActor: {
      id: row.createdByActorId,
      type: row.createdByActorType,
    },
    forkedFromConversationId: row.forkedFromConversationId,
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

export function mapParticipantRow(row: ConversationParticipantRow): ConversationParticipantRecord {
  return {
    agentProfileId: row.agentProfileId,
    conversationId: row.conversationId,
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
  row: ConversationMessageRow
) {
  const parts = yield* decodeMessagePartsEffect(row.partsJson, "mapConversationMessage")
  const metadata = yield* decodeNullableJsonObjectEffect(row.metadataJson, "mapConversationMessage")

  return {
    agentRunId: row.agentRunId,
    aiGenerationId: row.aiGenerationId,
    conversationId: row.conversationId,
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
  } satisfies ConversationMessageRecord
})

export const mapAttachmentRowEffect = Effect.fn("chat.repository.mapAttachment")(function* (
  row: ConversationMessageAttachmentRow
) {
  const metadata = yield* decodeNullableJsonObjectEffect(
    row.metadataJson,
    "mapConversationMessageAttachment"
  )

  return {
    conversationId: row.conversationId,
    conversationMessageId: row.conversationMessageId,
    createdAt: row.createdAt,
    id: row.id,
    label: row.label,
    metadata,
    organizationId: row.organizationId,
    resourceId: row.resourceId,
    resourceType: row.resourceType,
    storageObjectId: row.storageObjectId,
    workspaceId: row.workspaceId,
  } satisfies ConversationMessageAttachmentRecord
})

export const mapCitationRowEffect = Effect.fn("chat.repository.mapCitation")(function* (
  row: ConversationMessageCitationRow
) {
  const metadata = yield* decodeNullableJsonObjectEffect(
    row.metadataJson,
    "mapConversationMessageCitation"
  )

  return {
    conversationId: row.conversationId,
    conversationMessageId: row.conversationMessageId,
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
  } satisfies ConversationMessageCitationRecord
})

export function mapStreamRow(row: ConversationStreamRow): ConversationStreamRecord {
  return {
    agentRunId: row.agentRunId,
    aiGenerationId: row.aiGenerationId,
    canceledAt: row.canceledAt,
    completedAt: row.completedAt,
    conversationId: row.conversationId,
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

  if (!row) {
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
): Effect.Effect<ConversationJsonObject | null, ChatRepositoryError> {
  return Schema.decodeUnknownEffect(Schema.NullOr(conversationJsonObjectSchema))(value).pipe(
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
): Effect.Effect<ConversationMessageParts, ChatRepositoryError> {
  return Schema.decodeUnknownEffect(conversationMessagePartsSchema)(value).pipe(
    Effect.mapError(
      (cause) =>
        new ChatRepositoryError({
          cause,
          operation,
        })
    )
  )
}
