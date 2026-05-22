import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { ChatAuditContext } from "../audit/index.js"
import type {
  ConversationActor,
  ConversationMessageAttachmentRecord,
  ConversationMessageCitationRecord,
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
import type { ChatServiceError } from "../errors.js"
import type { ChatRepository } from "../repository/index.js"

export type ChatHealth = {
  readonly ok: true
  readonly packageName: string
}

export type ChatOrganizationContext = ChatAuditContext & {
  readonly actor: ConversationActor
  readonly organizationId: string
  readonly workspaceId?: string | null
}

export type CreateChatConversationInput = {
  readonly forkedFromConversationId?: string | null
  readonly origin?: ConversationOrigin
  readonly ownerUserId: string
  readonly title: string
  readonly visibility?: ConversationVisibility
  readonly workspaceId?: string | null
}

export type ListChatConversationsInput = {
  readonly limit?: number
  readonly ownerUserId?: string | null
  readonly status?: ConversationStatus
  readonly visibility?: ConversationVisibility
  readonly workspaceId?: string | null
}

export type GetChatConversationInput = {
  readonly conversationId: string
}

export type ArchiveChatConversationInput = {
  readonly conversationId: string
}

export type AddChatParticipantInput = {
  readonly agentProfileId?: string | null
  readonly conversationId: string
  readonly displayName?: string | null
  readonly participantType: ConversationParticipantType
  readonly userId?: string | null
  readonly workspaceId?: string | null
}

export type PostChatMessageInput = {
  readonly agentRunId?: string | null
  readonly aiGenerationId?: string | null
  readonly conversationId: string
  readonly metadata?: unknown
  readonly parts: unknown
  readonly role: ConversationMessageRole
  readonly source: ConversationMessageSource
  readonly workspaceId?: string | null
}

export type AttachChatMessageResourceInput = {
  readonly conversationId: string
  readonly conversationMessageId: string
  readonly label?: string | null
  readonly metadata?: unknown
  readonly resourceId: string
  readonly resourceType: string
  readonly storageObjectId?: string | null
  readonly workspaceId?: string | null
}

export type RecordChatMessageCitationInput = {
  readonly conversationId: string
  readonly conversationMessageId: string
  readonly documentChunkId?: string | null
  readonly documentId?: string | null
  readonly documentSourceSpanId?: string | null
  readonly metadata?: unknown
  readonly partIndex?: number | null
  readonly quoteHash?: string | null
  readonly resourceId: string
  readonly resourceType: string
  readonly workspaceId?: string | null
}

export type StartChatStreamInput = {
  readonly agentRunId?: string | null
  readonly aiGenerationId?: string | null
  readonly conversationId: string
  readonly workspaceId?: string | null
}

export type CompleteChatStreamInput = {
  readonly conversationId: string
  readonly responseMessageId: string
  readonly streamId: string
}

export type FailChatStreamInput = {
  readonly conversationId: string
  readonly errorCode?: string | null
  readonly errorMessage: string
  readonly streamId: string
}

export type CancelChatStreamInput = {
  readonly conversationId: string
  readonly streamId: string
}

export type ChatServiceEffect<T> = Effect.Effect<T, ChatServiceError>

export type ChatService = {
  readonly addConversationParticipantEffect: (
    context: ChatOrganizationContext,
    input: AddChatParticipantInput
  ) => ChatServiceEffect<ConversationParticipantRecord>
  readonly archiveConversationEffect: (
    context: ChatOrganizationContext,
    input: ArchiveChatConversationInput
  ) => ChatServiceEffect<ConversationRecord>
  readonly attachConversationMessageResourceEffect: (
    context: ChatOrganizationContext,
    input: AttachChatMessageResourceInput
  ) => ChatServiceEffect<ConversationMessageAttachmentRecord>
  readonly cancelConversationStreamEffect: (
    context: ChatOrganizationContext,
    input: CancelChatStreamInput
  ) => ChatServiceEffect<ConversationStreamRecord>
  readonly checkHealthEffect: () => ChatServiceEffect<ChatHealth>
  readonly completeConversationStreamEffect: (
    context: ChatOrganizationContext,
    input: CompleteChatStreamInput
  ) => ChatServiceEffect<ConversationStreamRecord>
  readonly createConversationEffect: (
    context: ChatOrganizationContext,
    input: CreateChatConversationInput
  ) => ChatServiceEffect<ConversationRecord>
  readonly failConversationStreamEffect: (
    context: ChatOrganizationContext,
    input: FailChatStreamInput
  ) => ChatServiceEffect<ConversationStreamRecord>
  readonly getConversationEffect: (
    context: ChatOrganizationContext,
    input: GetChatConversationInput
  ) => ChatServiceEffect<ConversationRecord>
  readonly getConversationTranscriptEffect: (
    context: ChatOrganizationContext,
    input: GetChatConversationInput
  ) => ChatServiceEffect<ConversationTranscript>
  readonly listConversationsEffect: (
    context: ChatOrganizationContext,
    input?: ListChatConversationsInput
  ) => ChatServiceEffect<ConversationRecord[]>
  readonly postConversationMessageEffect: (
    context: ChatOrganizationContext,
    input: PostChatMessageInput
  ) => ChatServiceEffect<ConversationMessageRecord>
  readonly recordConversationMessageCitationEffect: (
    context: ChatOrganizationContext,
    input: RecordChatMessageCitationInput
  ) => ChatServiceEffect<ConversationMessageCitationRecord>
  readonly startConversationStreamEffect: (
    context: ChatOrganizationContext,
    input: StartChatStreamInput
  ) => ChatServiceEffect<ConversationStreamRecord>
}

export type CreateChatServiceOptions = {
  readonly audit?: AuditService
  readonly createAttachmentId?: () => string
  readonly createCitationId?: () => string
  readonly createConversationId?: () => string
  readonly createMessageId?: () => string
  readonly createParticipantId?: () => string
  readonly createStreamId?: () => string
  readonly getRepository?: () => Promise<ChatRepository> | ChatRepository
  readonly now?: () => Date
  readonly packageName?: string
}
