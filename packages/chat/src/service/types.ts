import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { ChatAuditContext } from "../audit/index.js"
import type { ChatAccessAuthorizationInput } from "../access.js"
import type {
  ChatActor,
  ChatMessageAttachmentRecord,
  ChatMessageCitationRecord,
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
import type { ChatServiceError } from "../errors.js"
import type { ChatRepository } from "../repository/index.js"
import type { ChatExecutionLinkValidator } from "./execution-links.js"
import type { ChatLinkedResourceValidator } from "./resource-validation.js"
import type { RunChatLifecycleTransactionEffect } from "./transactions/types.js"

export type { RunChatLifecycleTransactionEffect } from "./transactions/types.js"

export type ChatHealth = {
  readonly ok: true
  readonly packageName: string
}

export type ChatOrganizationContext = ChatAuditContext & {
  readonly actor: ChatActor
  readonly authorization: ChatAccessAuthorizationInput
  readonly organizationId: string
  readonly workspaceId?: string | null
}

export type CreateChatChatInput = {
  readonly forkedFromChatId?: string | null
  readonly origin?: ChatOrigin
  readonly ownerUserId: string
  readonly title: string
  readonly visibility?: ChatVisibility
  readonly workspaceId?: string | null
}

export type ListChatChatsInput = {
  readonly limit?: number
  readonly ownerUserId?: string | null
  readonly status?: ChatStatus
  readonly visibility?: ChatVisibility
  readonly workspaceId?: string | null
}

export type GetChatChatInput = {
  readonly chatId: string
}

export type ArchiveChatChatInput = {
  readonly chatId: string
}

export type AddChatParticipantInput = {
  readonly agentProfileId?: string | null
  readonly chatId: string
  readonly displayName?: string | null
  readonly participantType: ChatParticipantType
  readonly userId?: string | null
  readonly workspaceId?: string | null
}

export type PostChatMessageInput = {
  readonly agentRunId?: string | null
  readonly aiGenerationId?: string | null
  readonly chatId: string
  readonly metadata?: unknown
  readonly parts: unknown
  readonly role: ChatMessageRole
  readonly source: ChatMessageSource
  readonly workspaceId?: string | null
}

export type AttachChatMessageResourceInput = {
  readonly chatId: string
  readonly chatMessageId: string
  readonly label?: string | null
  readonly metadata?: unknown
  readonly resourceId: string
  readonly resourceType: string
  readonly storageObjectId?: string | null
  readonly workspaceId?: string | null
}

export type RecordChatMessageCitationInput = {
  readonly chatId: string
  readonly chatMessageId: string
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
  readonly chatId: string
  readonly workspaceId?: string | null
}

export type CompleteChatStreamInput = {
  readonly chatId: string
  readonly responseMessageId: string
  readonly streamId: string
}

export type FailChatStreamInput = {
  readonly chatId: string
  readonly errorCode?: string | null
  readonly errorMessage: string
  readonly streamId: string
}

export type CancelChatStreamInput = {
  readonly chatId: string
  readonly streamId: string
}

export type ChatServiceEffect<T> = Effect.Effect<T, ChatServiceError>

export type ChatService = {
  readonly addChatParticipantEffect: (
    context: ChatOrganizationContext,
    input: AddChatParticipantInput
  ) => ChatServiceEffect<ChatParticipantRecord>
  readonly archiveChatEffect: (
    context: ChatOrganizationContext,
    input: ArchiveChatChatInput
  ) => ChatServiceEffect<ChatRecord>
  readonly attachChatMessageResourceEffect: (
    context: ChatOrganizationContext,
    input: AttachChatMessageResourceInput
  ) => ChatServiceEffect<ChatMessageAttachmentRecord>
  readonly cancelChatStreamEffect: (
    context: ChatOrganizationContext,
    input: CancelChatStreamInput
  ) => ChatServiceEffect<ChatStreamRecord>
  readonly checkHealthEffect: () => ChatServiceEffect<ChatHealth>
  readonly completeChatStreamEffect: (
    context: ChatOrganizationContext,
    input: CompleteChatStreamInput
  ) => ChatServiceEffect<ChatStreamRecord>
  readonly createChatEffect: (
    context: ChatOrganizationContext,
    input: CreateChatChatInput
  ) => ChatServiceEffect<ChatRecord>
  readonly failChatStreamEffect: (
    context: ChatOrganizationContext,
    input: FailChatStreamInput
  ) => ChatServiceEffect<ChatStreamRecord>
  readonly getChatEffect: (
    context: ChatOrganizationContext,
    input: GetChatChatInput
  ) => ChatServiceEffect<ChatRecord>
  readonly getChatTranscriptEffect: (
    context: ChatOrganizationContext,
    input: GetChatChatInput
  ) => ChatServiceEffect<ChatTranscript>
  readonly listChatsEffect: (
    context: ChatOrganizationContext,
    input?: ListChatChatsInput
  ) => ChatServiceEffect<ChatRecord[]>
  readonly postChatMessageEffect: (
    context: ChatOrganizationContext,
    input: PostChatMessageInput
  ) => ChatServiceEffect<ChatMessageRecord>
  readonly recordChatMessageCitationEffect: (
    context: ChatOrganizationContext,
    input: RecordChatMessageCitationInput
  ) => ChatServiceEffect<ChatMessageCitationRecord>
  readonly startChatStreamEffect: (
    context: ChatOrganizationContext,
    input: StartChatStreamInput
  ) => ChatServiceEffect<ChatStreamRecord>
}

export type ChatPersistenceMode = "custom-transaction" | "database" | "direct"

export type ChatRepositoryResolver = () => ChatRepository | Promise<ChatRepository>

type CreateChatServiceCommonOptions = {
  readonly createAttachmentId?: () => string
  readonly createCitationId?: () => string
  readonly createChatId?: () => string
  readonly createMessageId?: () => string
  readonly createParticipantId?: () => string
  readonly createStreamId?: () => string
  readonly executionLinks?: ChatExecutionLinkValidator
  readonly linkedResources?: ChatLinkedResourceValidator
  readonly now?: () => Date
  readonly packageName?: string
}

type CreateDatabaseChatServiceOptions = {
  readonly audit?: never
  readonly getRepository?: never
  readonly persistenceMode?: "database"
  readonly runLifecycleTransactionEffect?: never
}

type CreateDirectChatServiceOptions = {
  readonly audit?: AuditService
  readonly getRepository?: ChatRepositoryResolver
  readonly persistenceMode: "direct"
  readonly runLifecycleTransactionEffect?: never
}

type CreateCustomTransactionChatServiceOptions = {
  readonly audit?: never
  readonly getRepository: ChatRepositoryResolver
  readonly persistenceMode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunChatLifecycleTransactionEffect
}

export type CreateChatServiceOptions = CreateChatServiceCommonOptions &
  (
    | CreateCustomTransactionChatServiceOptions
    | CreateDatabaseChatServiceOptions
    | CreateDirectChatServiceOptions
  )
