import type { ApiActorContext } from "@repo/auth"
import type { ChatService } from "@repo/chat"
import { Effect } from "effect"

import type {
  AddChatParticipantRequest,
  AttachChatResourceRequest,
  ChatListQuery,
  CompleteChatStreamRequest,
  CreateChatRequest,
  FailChatStreamRequest,
  PostChatMessageRequest,
  RecordChatCitationRequest,
  StartChatStreamRequest,
} from "../schemas.js"
import { createChatContextEffect } from "./context.js"
import {
  serializeAttachment,
  serializeChat,
  serializeCitation,
  serializeMessage,
  serializeParticipant,
  serializeStream,
} from "./serializers.js"

export const createChatEffect = Effect.fn("api.chats.service.createChat")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: CreateChatRequest
) {
  const context = yield* createChatContextEffect(actor)
  const createdChat = yield* chatService.createChatEffect(context, {
    ...input,
    visibility: input.visibility ?? "organization",
  })

  return serializeChat(createdChat)
})

export const getChatEffect = Effect.fn("api.chats.service.getChat")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: {
    readonly chatId: string
  }
) {
  const context = yield* createChatContextEffect(actor)
  const chat = yield* chatService.getChatEffect(context, {
    chatId: input.chatId,
  })

  return serializeChat(chat)
})

export const listChatsEffect = Effect.fn("api.chats.service.listChats")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: ChatListQuery
) {
  const context = yield* createChatContextEffect(actor)
  const chats = yield* chatService.listChatsEffect(context, input)

  return {
    chats: chats.map(serializeChat),
    total: chats.length,
  }
})

export const archiveChatEffect = Effect.fn("api.chats.service.archiveChat")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: {
    readonly chatId: string
  }
) {
  const context = yield* createChatContextEffect(actor)
  const chat = yield* chatService.archiveChatEffect(context, {
    chatId: input.chatId,
  })

  return serializeChat(chat)
})

export const addParticipantEffect = Effect.fn("api.chats.service.addParticipant")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: {
    readonly chatId: string
    readonly values: AddChatParticipantRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const participant = yield* chatService.addChatParticipantEffect(context, {
    ...input.values,
    chatId: input.chatId,
  })

  return serializeParticipant(participant)
})

export const postMessageEffect = Effect.fn("api.chats.service.postMessage")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: {
    readonly chatId: string
    readonly values: PostChatMessageRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const message = yield* chatService.postChatMessageEffect(context, {
    ...input.values,
    chatId: input.chatId,
  })

  return serializeMessage(message)
})

export const listMessagesEffect = Effect.fn("api.chats.service.listMessages")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: {
    readonly chatId: string
  }
) {
  const context = yield* createChatContextEffect(actor)
  const transcript = yield* chatService.getChatTranscriptEffect(context, {
    chatId: input.chatId,
  })

  return {
    messages: transcript.messages.map(serializeMessage),
    total: transcript.messages.length,
  }
})

export const recordCitationEffect = Effect.fn("api.chats.service.recordCitation")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: {
    readonly chatId: string
    readonly values: RecordChatCitationRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const citation = yield* chatService.recordChatMessageCitationEffect(context, {
    ...input.values,
    chatId: input.chatId,
  })

  return serializeCitation(citation)
})

export const attachResourceEffect = Effect.fn("api.chats.service.attachResource")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: {
    readonly chatId: string
    readonly values: AttachChatResourceRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const attachment = yield* chatService.attachChatMessageResourceEffect(context, {
    ...input.values,
    chatId: input.chatId,
  })

  return serializeAttachment(attachment)
})

export const startStreamEffect = Effect.fn("api.chats.service.startStream")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: {
    readonly chatId: string
    readonly values: StartChatStreamRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const stream = yield* chatService.startChatStreamEffect(context, {
    ...input.values,
    chatId: input.chatId,
  })

  return serializeStream(stream)
})

export const completeStreamEffect = Effect.fn("api.chats.service.completeStream")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: {
    readonly chatId: string
    readonly streamId: string
    readonly values: CompleteChatStreamRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const stream = yield* chatService.completeChatStreamEffect(context, {
    chatId: input.chatId,
    responseMessageId: input.values.responseMessageId,
    streamId: input.streamId,
  })

  return serializeStream(stream)
})

export const failStreamEffect = Effect.fn("api.chats.service.failStream")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: {
    readonly chatId: string
    readonly streamId: string
    readonly values: FailChatStreamRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const stream = yield* chatService.failChatStreamEffect(context, {
    chatId: input.chatId,
    errorCode: input.values.errorCode,
    errorMessage: input.values.errorMessage,
    streamId: input.streamId,
  })

  return serializeStream(stream)
})

export const cancelStreamEffect = Effect.fn("api.chats.service.cancelStream")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: {
    readonly chatId: string
    readonly streamId: string
  }
) {
  const context = yield* createChatContextEffect(actor)
  const stream = yield* chatService.cancelChatStreamEffect(context, {
    chatId: input.chatId,
    streamId: input.streamId,
  })

  return serializeStream(stream)
})
