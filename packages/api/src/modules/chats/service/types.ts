import type { ApiActorContext } from "@repo/auth"
import type { ChatService } from "@repo/chat"
import type { Effect } from "effect"

import type { ChatsApiServiceError } from "../errors.js"
import type {
  AddChatParticipantRequest,
  AttachChatResourceRequest,
  ChatAttachmentResponse,
  ChatCitationResponse,
  ChatListQuery,
  ChatListResponse,
  ChatMessageListResponse,
  ChatMessageResponse,
  ChatParticipantResponse,
  ChatResponse,
  ChatStreamResponse,
  CompleteChatStreamRequest,
  CreateChatRequest,
  FailChatStreamRequest,
  PostChatMessageRequest,
  RecordChatCitationRequest,
  StartChatStreamRequest,
} from "../schemas.js"

export type ChatsApiServiceEffect<T> = Effect.Effect<T, ChatsApiServiceError>

export type ChatsApiService = {
  readonly addParticipantEffect: (
    actor: ApiActorContext,
    input: {
      readonly chatId: string
      readonly values: AddChatParticipantRequest
    }
  ) => ChatsApiServiceEffect<ChatParticipantResponse>
  readonly archiveChatEffect: (
    actor: ApiActorContext,
    input: {
      readonly chatId: string
    }
  ) => ChatsApiServiceEffect<ChatResponse>
  readonly attachResourceEffect: (
    actor: ApiActorContext,
    input: {
      readonly chatId: string
      readonly values: AttachChatResourceRequest
    }
  ) => ChatsApiServiceEffect<ChatAttachmentResponse>
  readonly cancelStreamEffect: (
    actor: ApiActorContext,
    input: {
      readonly chatId: string
      readonly streamId: string
    }
  ) => ChatsApiServiceEffect<ChatStreamResponse>
  readonly completeStreamEffect: (
    actor: ApiActorContext,
    input: {
      readonly chatId: string
      readonly streamId: string
      readonly values: CompleteChatStreamRequest
    }
  ) => ChatsApiServiceEffect<ChatStreamResponse>
  readonly createChatEffect: (
    actor: ApiActorContext,
    input: CreateChatRequest
  ) => ChatsApiServiceEffect<ChatResponse>
  readonly failStreamEffect: (
    actor: ApiActorContext,
    input: {
      readonly chatId: string
      readonly streamId: string
      readonly values: FailChatStreamRequest
    }
  ) => ChatsApiServiceEffect<ChatStreamResponse>
  readonly getChatEffect: (
    actor: ApiActorContext,
    input: {
      readonly chatId: string
    }
  ) => ChatsApiServiceEffect<ChatResponse>
  readonly listChatsEffect: (
    actor: ApiActorContext,
    input: ChatListQuery
  ) => ChatsApiServiceEffect<ChatListResponse>
  readonly listMessagesEffect: (
    actor: ApiActorContext,
    input: {
      readonly chatId: string
    }
  ) => ChatsApiServiceEffect<ChatMessageListResponse>
  readonly postMessageEffect: (
    actor: ApiActorContext,
    input: {
      readonly chatId: string
      readonly values: PostChatMessageRequest
    }
  ) => ChatsApiServiceEffect<ChatMessageResponse>
  readonly recordCitationEffect: (
    actor: ApiActorContext,
    input: {
      readonly chatId: string
      readonly values: RecordChatCitationRequest
    }
  ) => ChatsApiServiceEffect<ChatCitationResponse>
  readonly startStreamEffect: (
    actor: ApiActorContext,
    input: {
      readonly chatId: string
      readonly values: StartChatStreamRequest
    }
  ) => ChatsApiServiceEffect<ChatStreamResponse>
}

export type CreateChatsApiServiceOptions = {
  readonly chat?: ChatService
}
