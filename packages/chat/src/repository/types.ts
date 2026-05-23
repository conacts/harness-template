import type { Effect } from "effect"

import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"

import type {
  ChatActor,
  ChatJsonObject,
  ChatMessageAttachmentRecord,
  ChatMessageCitationRecord,
  ChatMessageParts,
  ChatMessageRecord,
  ChatMessageRole,
  ChatMessageSource,
  ChatOrigin,
  ChatParticipantRecord,
  ChatParticipantType,
  ChatRecord,
  ChatStatus,
  ChatStreamRecord,
  ChatTranscript,
  ChatVisibility,
} from "../chat.js"
import type { ChatRepositoryError } from "../errors.js"

export type ChatDatabase = Pick<DatabaseRepositoryExecutor, "insert" | "select" | "update">

export type CreateChatRecordInput = {
  readonly archivedAt?: Date | null
  readonly createdAt?: Date
  readonly createdByActor: ChatActor
  readonly forkedFromChatId?: string | null
  readonly id: string
  readonly organizationId: string
  readonly origin?: ChatOrigin
  readonly ownerUserId: string
  readonly status?: ChatStatus
  readonly title: string
  readonly updatedAt?: Date
  readonly visibility?: ChatVisibility
  readonly workspaceId?: string | null
}

export type GetChatRecordInput = {
  readonly chatId: string
  readonly organizationId: string
}

export type GetChatMessageRecordInput = {
  readonly chatId: string
  readonly chatMessageId: string
  readonly organizationId: string
}

export type GetChatStreamRecordInput = {
  readonly chatId: string
  readonly organizationId: string
  readonly streamId: string
}

export type ListChatRecordsInput = {
  readonly limit: number
  readonly organizationId: string
  readonly ownerUserId?: string | null
  readonly status?: ChatStatus
  readonly visibility?: ChatVisibility
  readonly workspaceId?: string | null
}

export type ArchiveChatRecordInput = {
  readonly archivedAt: Date
  readonly chatId: string
  readonly organizationId: string
}

export type CreateChatParticipantRecordInput = {
  readonly agentProfileId?: string | null
  readonly chatId: string
  readonly displayName?: string | null
  readonly id: string
  readonly joinedAt?: Date
  readonly leftAt?: Date | null
  readonly organizationId: string
  readonly participantType: ChatParticipantType
  readonly userId?: string | null
  readonly workspaceId?: string | null
}

export type ListChatParticipantRecordsInput = {
  readonly chatId: string
  readonly organizationId: string
}

export type CreateChatMessageRecordInput = {
  readonly agentRunId?: string | null
  readonly aiGenerationId?: string | null
  readonly chatId: string
  readonly createdAt?: Date
  readonly createdByActor: ChatActor
  readonly id: string
  readonly metadata?: ChatJsonObject | null
  readonly organizationId: string
  readonly parts: ChatMessageParts
  readonly role: ChatMessageRole
  readonly source: ChatMessageSource
  readonly workspaceId?: string | null
}

export type ListChatMessageRecordsInput = {
  readonly chatId: string
  readonly limit: number
  readonly organizationId: string
}

export type CreateChatMessageAttachmentRecordInput = {
  readonly chatId: string
  readonly chatMessageId: string
  readonly createdAt?: Date
  readonly id: string
  readonly label?: string | null
  readonly metadata?: ChatJsonObject | null
  readonly organizationId: string
  readonly resourceId: string
  readonly resourceType: string
  readonly storageObjectId?: string | null
  readonly workspaceId?: string | null
}

export type ListChatMessageAttachmentRecordsInput = {
  readonly chatId: string
  readonly organizationId: string
}

export type CreateChatMessageCitationRecordInput = {
  readonly chatId: string
  readonly chatMessageId: string
  readonly createdAt?: Date
  readonly documentChunkId?: string | null
  readonly documentId?: string | null
  readonly documentSourceSpanId?: string | null
  readonly id: string
  readonly metadata?: ChatJsonObject | null
  readonly organizationId: string
  readonly partIndex?: number | null
  readonly quoteHash?: string | null
  readonly resourceId: string
  readonly resourceType: string
  readonly workspaceId?: string | null
}

export type ListChatMessageCitationRecordsInput = {
  readonly chatId: string
  readonly organizationId: string
}

export type CreateChatStreamRecordInput = {
  readonly agentRunId?: string | null
  readonly aiGenerationId?: string | null
  readonly chatId: string
  readonly createdAt?: Date
  readonly id: string
  readonly organizationId: string
  readonly startedAt: Date
  readonly updatedAt?: Date
  readonly workspaceId?: string | null
}

export type CompleteChatStreamRecordInput = {
  readonly completedAt: Date
  readonly chatId: string
  readonly organizationId: string
  readonly responseMessageId: string
  readonly streamId: string
}

export type FailChatStreamRecordInput = {
  readonly chatId: string
  readonly errorCode?: string | null
  readonly errorMessage: string
  readonly failedAt: Date
  readonly organizationId: string
  readonly streamId: string
}

export type CancelChatStreamRecordInput = {
  readonly canceledAt: Date
  readonly chatId: string
  readonly organizationId: string
  readonly streamId: string
}

export type ChatRepository = {
  readonly archiveChatEffect: (
    input: ArchiveChatRecordInput
  ) => Effect.Effect<ChatRecord | null, ChatRepositoryError>
  readonly attachChatMessageResourceEffect: (
    input: CreateChatMessageAttachmentRecordInput
  ) => Effect.Effect<ChatMessageAttachmentRecord, ChatRepositoryError>
  readonly cancelChatStreamEffect: (
    input: CancelChatStreamRecordInput
  ) => Effect.Effect<ChatStreamRecord | null, ChatRepositoryError>
  readonly completeChatStreamEffect: (
    input: CompleteChatStreamRecordInput
  ) => Effect.Effect<ChatStreamRecord | null, ChatRepositoryError>
  readonly createChatEffect: (
    input: CreateChatRecordInput
  ) => Effect.Effect<ChatRecord, ChatRepositoryError>
  readonly addChatParticipantEffect: (
    input: CreateChatParticipantRecordInput
  ) => Effect.Effect<ChatParticipantRecord, ChatRepositoryError>
  readonly failChatStreamEffect: (
    input: FailChatStreamRecordInput
  ) => Effect.Effect<ChatStreamRecord | null, ChatRepositoryError>
  readonly getChatEffect: (
    input: GetChatRecordInput
  ) => Effect.Effect<ChatRecord | null, ChatRepositoryError>
  readonly getChatMessageEffect: (
    input: GetChatMessageRecordInput
  ) => Effect.Effect<ChatMessageRecord | null, ChatRepositoryError>
  readonly getChatStreamEffect: (
    input: GetChatStreamRecordInput
  ) => Effect.Effect<ChatStreamRecord | null, ChatRepositoryError>
  readonly getChatTranscriptEffect: (
    input: GetChatRecordInput
  ) => Effect.Effect<ChatTranscript | null, ChatRepositoryError>
  readonly listChatMessageAttachmentsEffect: (
    input: ListChatMessageAttachmentRecordsInput
  ) => Effect.Effect<ChatMessageAttachmentRecord[], ChatRepositoryError>
  readonly listChatMessageCitationsEffect: (
    input: ListChatMessageCitationRecordsInput
  ) => Effect.Effect<ChatMessageCitationRecord[], ChatRepositoryError>
  readonly listChatMessagesEffect: (
    input: ListChatMessageRecordsInput
  ) => Effect.Effect<ChatMessageRecord[], ChatRepositoryError>
  readonly listChatParticipantsEffect: (
    input: ListChatParticipantRecordsInput
  ) => Effect.Effect<ChatParticipantRecord[], ChatRepositoryError>
  readonly listChatsEffect: (
    input: ListChatRecordsInput
  ) => Effect.Effect<ChatRecord[], ChatRepositoryError>
  readonly postChatMessageEffect: (
    input: CreateChatMessageRecordInput
  ) => Effect.Effect<ChatMessageRecord, ChatRepositoryError>
  readonly recordChatMessageCitationEffect: (
    input: CreateChatMessageCitationRecordInput
  ) => Effect.Effect<ChatMessageCitationRecord, ChatRepositoryError>
  readonly startChatStreamEffect: (
    input: CreateChatStreamRecordInput
  ) => Effect.Effect<ChatStreamRecord, ChatRepositoryError>
}
