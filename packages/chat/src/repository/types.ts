import type { Effect } from "effect"

import type { db as databaseClient } from "@repo/db/client"

import type {
  ConversationActor,
  ConversationJsonObject,
  ConversationMessageAttachmentRecord,
  ConversationMessageCitationRecord,
  ConversationMessageParts,
  ConversationMessageRecord,
  ConversationMessageRole,
  ConversationMessageSource,
  ConversationOrigin,
  ConversationParticipantRecord,
  ConversationParticipantType,
  ConversationRecord,
  ConversationStatus,
  ConversationStreamRecord,
  ConversationTranscript,
  ConversationVisibility,
} from "../chat.js"
import type { ChatRepositoryError } from "../errors.js"

export type ChatDatabase = typeof databaseClient

export type CreateConversationRecordInput = {
  readonly archivedAt?: Date | null
  readonly createdAt?: Date
  readonly createdByActor: ConversationActor
  readonly forkedFromConversationId?: string | null
  readonly id: string
  readonly organizationId: string
  readonly origin?: ConversationOrigin
  readonly ownerUserId: string
  readonly status?: ConversationStatus
  readonly title: string
  readonly updatedAt?: Date
  readonly visibility?: ConversationVisibility
  readonly workspaceId?: string | null
}

export type GetConversationRecordInput = {
  readonly conversationId: string
  readonly organizationId: string
}

export type GetConversationMessageRecordInput = {
  readonly conversationId: string
  readonly conversationMessageId: string
  readonly organizationId: string
}

export type GetConversationStreamRecordInput = {
  readonly conversationId: string
  readonly organizationId: string
  readonly streamId: string
}

export type ListConversationRecordsInput = {
  readonly limit: number
  readonly organizationId: string
  readonly ownerUserId?: string | null
  readonly status?: ConversationStatus
  readonly visibility?: ConversationVisibility
  readonly workspaceId?: string | null
}

export type ArchiveConversationRecordInput = {
  readonly archivedAt: Date
  readonly conversationId: string
  readonly organizationId: string
}

export type CreateConversationParticipantRecordInput = {
  readonly agentProfileId?: string | null
  readonly conversationId: string
  readonly displayName?: string | null
  readonly id: string
  readonly joinedAt?: Date
  readonly leftAt?: Date | null
  readonly organizationId: string
  readonly participantType: ConversationParticipantType
  readonly userId?: string | null
  readonly workspaceId?: string | null
}

export type ListConversationParticipantRecordsInput = {
  readonly conversationId: string
  readonly organizationId: string
}

export type CreateConversationMessageRecordInput = {
  readonly agentRunId?: string | null
  readonly aiGenerationId?: string | null
  readonly conversationId: string
  readonly createdAt?: Date
  readonly createdByActor: ConversationActor
  readonly id: string
  readonly metadata?: ConversationJsonObject | null
  readonly organizationId: string
  readonly parts: ConversationMessageParts
  readonly role: ConversationMessageRole
  readonly source: ConversationMessageSource
  readonly workspaceId?: string | null
}

export type ListConversationMessageRecordsInput = {
  readonly conversationId: string
  readonly limit: number
  readonly organizationId: string
}

export type CreateConversationMessageAttachmentRecordInput = {
  readonly conversationId: string
  readonly conversationMessageId: string
  readonly createdAt?: Date
  readonly id: string
  readonly label?: string | null
  readonly metadata?: ConversationJsonObject | null
  readonly organizationId: string
  readonly resourceId: string
  readonly resourceType: string
  readonly storageObjectId?: string | null
  readonly workspaceId?: string | null
}

export type ListConversationMessageAttachmentRecordsInput = {
  readonly conversationId: string
  readonly organizationId: string
}

export type CreateConversationMessageCitationRecordInput = {
  readonly conversationId: string
  readonly conversationMessageId: string
  readonly createdAt?: Date
  readonly documentChunkId?: string | null
  readonly documentId?: string | null
  readonly documentSourceSpanId?: string | null
  readonly id: string
  readonly metadata?: ConversationJsonObject | null
  readonly organizationId: string
  readonly partIndex?: number | null
  readonly quoteHash?: string | null
  readonly resourceId: string
  readonly resourceType: string
  readonly workspaceId?: string | null
}

export type ListConversationMessageCitationRecordsInput = {
  readonly conversationId: string
  readonly organizationId: string
}

export type CreateConversationStreamRecordInput = {
  readonly agentRunId?: string | null
  readonly aiGenerationId?: string | null
  readonly conversationId: string
  readonly createdAt?: Date
  readonly id: string
  readonly organizationId: string
  readonly startedAt: Date
  readonly updatedAt?: Date
  readonly workspaceId?: string | null
}

export type CompleteConversationStreamRecordInput = {
  readonly completedAt: Date
  readonly conversationId: string
  readonly organizationId: string
  readonly responseMessageId: string
  readonly streamId: string
}

export type FailConversationStreamRecordInput = {
  readonly conversationId: string
  readonly errorCode?: string | null
  readonly errorMessage: string
  readonly failedAt: Date
  readonly organizationId: string
  readonly streamId: string
}

export type CancelConversationStreamRecordInput = {
  readonly canceledAt: Date
  readonly conversationId: string
  readonly organizationId: string
  readonly streamId: string
}

export type ChatRepository = {
  readonly archiveConversationEffect: (
    input: ArchiveConversationRecordInput
  ) => Effect.Effect<ConversationRecord | null, ChatRepositoryError>
  readonly attachConversationMessageResourceEffect: (
    input: CreateConversationMessageAttachmentRecordInput
  ) => Effect.Effect<ConversationMessageAttachmentRecord, ChatRepositoryError>
  readonly cancelConversationStreamEffect: (
    input: CancelConversationStreamRecordInput
  ) => Effect.Effect<ConversationStreamRecord | null, ChatRepositoryError>
  readonly completeConversationStreamEffect: (
    input: CompleteConversationStreamRecordInput
  ) => Effect.Effect<ConversationStreamRecord | null, ChatRepositoryError>
  readonly createConversationEffect: (
    input: CreateConversationRecordInput
  ) => Effect.Effect<ConversationRecord, ChatRepositoryError>
  readonly addConversationParticipantEffect: (
    input: CreateConversationParticipantRecordInput
  ) => Effect.Effect<ConversationParticipantRecord, ChatRepositoryError>
  readonly failConversationStreamEffect: (
    input: FailConversationStreamRecordInput
  ) => Effect.Effect<ConversationStreamRecord | null, ChatRepositoryError>
  readonly getConversationEffect: (
    input: GetConversationRecordInput
  ) => Effect.Effect<ConversationRecord | null, ChatRepositoryError>
  readonly getConversationMessageEffect: (
    input: GetConversationMessageRecordInput
  ) => Effect.Effect<ConversationMessageRecord | null, ChatRepositoryError>
  readonly getConversationStreamEffect: (
    input: GetConversationStreamRecordInput
  ) => Effect.Effect<ConversationStreamRecord | null, ChatRepositoryError>
  readonly getConversationTranscriptEffect: (
    input: GetConversationRecordInput
  ) => Effect.Effect<ConversationTranscript | null, ChatRepositoryError>
  readonly listConversationMessageAttachmentsEffect: (
    input: ListConversationMessageAttachmentRecordsInput
  ) => Effect.Effect<ConversationMessageAttachmentRecord[], ChatRepositoryError>
  readonly listConversationMessageCitationsEffect: (
    input: ListConversationMessageCitationRecordsInput
  ) => Effect.Effect<ConversationMessageCitationRecord[], ChatRepositoryError>
  readonly listConversationMessagesEffect: (
    input: ListConversationMessageRecordsInput
  ) => Effect.Effect<ConversationMessageRecord[], ChatRepositoryError>
  readonly listConversationParticipantsEffect: (
    input: ListConversationParticipantRecordsInput
  ) => Effect.Effect<ConversationParticipantRecord[], ChatRepositoryError>
  readonly listConversationsEffect: (
    input: ListConversationRecordsInput
  ) => Effect.Effect<ConversationRecord[], ChatRepositoryError>
  readonly postConversationMessageEffect: (
    input: CreateConversationMessageRecordInput
  ) => Effect.Effect<ConversationMessageRecord, ChatRepositoryError>
  readonly recordConversationMessageCitationEffect: (
    input: CreateConversationMessageCitationRecordInput
  ) => Effect.Effect<ConversationMessageCitationRecord, ChatRepositoryError>
  readonly startConversationStreamEffect: (
    input: CreateConversationStreamRecordInput
  ) => Effect.Effect<ConversationStreamRecord, ChatRepositoryError>
}
