import type { ApiActorContext } from "@repo/auth"
import {
  createChatService,
  type ChatOrganizationContext,
  type ChatService,
  type ChatActor,
  type ChatJsonObject,
  type ChatJsonValue,
  type ChatMessageAttachmentRecord,
  type ChatMessageCitationRecord,
  type ChatMessagePart,
  type ChatMessageParts,
  type ChatMessageRecord,
  type ChatParticipantRecord,
  type ChatRecord,
  type ChatStreamRecord,
} from "@repo/chat"
import { Effect } from "effect"

import { ChatOrganizationRequiredError, type ChatsApiServiceError } from "./errors.js"
import type {
  AddChatParticipantRequest,
  AttachChatResourceRequest,
  CompleteChatStreamRequest,
  ChatAttachmentResponse,
  ChatCitationResponse,
  ChatListQuery,
  ChatListResponse,
  ChatMessageListResponse,
  ChatMessageResponse,
  ChatParticipantResponse,
  ChatResponse,
  ChatStreamResponse,
  CreateChatRequest,
  FailChatStreamRequest,
  PostChatMessageRequest,
  RecordChatCitationRequest,
  StartChatStreamRequest,
} from "./schemas.js"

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

export function createChatsApiService(options: CreateChatsApiServiceOptions = {}): ChatsApiService {
  const chatService = options.chat ?? createChatService()

  return {
    addParticipantEffect: (actor, input) => addParticipantEffect(chatService, actor, input),
    archiveChatEffect: (actor, input) => archiveChatEffect(chatService, actor, input),
    attachResourceEffect: (actor, input) => attachResourceEffect(chatService, actor, input),
    cancelStreamEffect: (actor, input) => cancelStreamEffect(chatService, actor, input),
    completeStreamEffect: (actor, input) => completeStreamEffect(chatService, actor, input),
    createChatEffect: (actor, input) => createChatEffect(chatService, actor, input),
    failStreamEffect: (actor, input) => failStreamEffect(chatService, actor, input),
    getChatEffect: (actor, input) => getChatEffect(chatService, actor, input),
    listChatsEffect: (actor, input) => listChatsEffect(chatService, actor, input),
    listMessagesEffect: (actor, input) => listMessagesEffect(chatService, actor, input),
    postMessageEffect: (actor, input) => postMessageEffect(chatService, actor, input),
    recordCitationEffect: (actor, input) => recordCitationEffect(chatService, actor, input),
    startStreamEffect: (actor, input) => startStreamEffect(chatService, actor, input),
  }
}

const createChatEffect = Effect.fn("api.chats.service.createChat")(function* (
  chatService: ChatService,
  actor: ApiActorContext,
  input: CreateChatRequest
) {
  const context = yield* createChatContextEffect(actor)
  const createdChat = yield* chatService.createChatEffect(context, input)

  return serializeChat(createdChat)
})

const getChatEffect = Effect.fn("api.chats.service.getChat")(function* (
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

const listChatsEffect = Effect.fn("api.chats.service.listChats")(function* (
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

const archiveChatEffect = Effect.fn("api.chats.service.archiveChat")(function* (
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

const addParticipantEffect = Effect.fn("api.chats.service.addParticipant")(function* (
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

const postMessageEffect = Effect.fn("api.chats.service.postMessage")(function* (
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

const listMessagesEffect = Effect.fn("api.chats.service.listMessages")(function* (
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

const recordCitationEffect = Effect.fn("api.chats.service.recordCitation")(function* (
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

const attachResourceEffect = Effect.fn("api.chats.service.attachResource")(function* (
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

const startStreamEffect = Effect.fn("api.chats.service.startStream")(function* (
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

const completeStreamEffect = Effect.fn("api.chats.service.completeStream")(function* (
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

const failStreamEffect = Effect.fn("api.chats.service.failStream")(function* (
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

const cancelStreamEffect = Effect.fn("api.chats.service.cancelStream")(function* (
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

const createChatContextEffect = Effect.fn("api.chats.service.createChatContext")(function* (
  actor: ApiActorContext
) {
  if (!actor.organizationId) {
    return yield* Effect.fail(new ChatOrganizationRequiredError())
  }

  return {
    actor: createChatActor(actor),
    organizationId: actor.organizationId,
  } satisfies ChatOrganizationContext
})

function createChatActor(actor: ApiActorContext): ChatActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

function serializeChat(chat: ChatRecord): ChatResponse {
  return {
    archivedAt: chat.archivedAt?.toISOString() ?? null,
    createdAt: chat.createdAt.toISOString(),
    createdByActor: serializeActor(chat.createdByActor),
    forkedFromChatId: chat.forkedFromChatId,
    id: chat.id,
    organizationId: chat.organizationId,
    origin: chat.origin,
    ownerUserId: chat.ownerUserId,
    status: chat.status,
    title: chat.title,
    updatedAt: chat.updatedAt.toISOString(),
    visibility: chat.visibility,
    workspaceId: chat.workspaceId,
  }
}

function serializeMessage(message: ChatMessageRecord): ChatMessageResponse {
  return {
    agentRunId: message.agentRunId,
    aiGenerationId: message.aiGenerationId,
    chatId: message.chatId,
    createdAt: message.createdAt.toISOString(),
    createdByActor: serializeActor(message.createdByActor),
    id: message.id,
    metadata: cloneOptionalJsonObject(message.metadata),
    organizationId: message.organizationId,
    parts: cloneMessageParts(message.parts),
    role: message.role,
    source: message.source,
    workspaceId: message.workspaceId,
  }
}

function serializeParticipant(participant: ChatParticipantRecord): ChatParticipantResponse {
  return {
    agentProfileId: participant.agentProfileId,
    chatId: participant.chatId,
    displayName: participant.displayName,
    id: participant.id,
    joinedAt: participant.joinedAt.toISOString(),
    leftAt: participant.leftAt?.toISOString() ?? null,
    organizationId: participant.organizationId,
    participantType: participant.participantType,
    userId: participant.userId,
    workspaceId: participant.workspaceId,
  }
}

function serializeAttachment(attachment: ChatMessageAttachmentRecord): ChatAttachmentResponse {
  return {
    chatId: attachment.chatId,
    chatMessageId: attachment.chatMessageId,
    createdAt: attachment.createdAt.toISOString(),
    id: attachment.id,
    label: attachment.label,
    metadata: cloneOptionalJsonObject(attachment.metadata),
    organizationId: attachment.organizationId,
    resourceId: attachment.resourceId,
    resourceType: attachment.resourceType,
    storageObjectId: attachment.storageObjectId,
    workspaceId: attachment.workspaceId,
  }
}

function serializeCitation(citation: ChatMessageCitationRecord): ChatCitationResponse {
  return {
    chatId: citation.chatId,
    chatMessageId: citation.chatMessageId,
    createdAt: citation.createdAt.toISOString(),
    documentChunkId: citation.documentChunkId,
    documentId: citation.documentId,
    documentSourceSpanId: citation.documentSourceSpanId,
    id: citation.id,
    metadata: cloneOptionalJsonObject(citation.metadata),
    organizationId: citation.organizationId,
    partIndex: citation.partIndex,
    quoteHash: citation.quoteHash,
    resourceId: citation.resourceId,
    resourceType: citation.resourceType,
    workspaceId: citation.workspaceId,
  }
}

function serializeStream(stream: ChatStreamRecord): ChatStreamResponse {
  return {
    agentRunId: stream.agentRunId,
    aiGenerationId: stream.aiGenerationId,
    canceledAt: stream.canceledAt?.toISOString() ?? null,
    completedAt: stream.completedAt?.toISOString() ?? null,
    chatId: stream.chatId,
    createdAt: stream.createdAt.toISOString(),
    errorCode: stream.errorCode,
    errorMessage: stream.errorMessage,
    failedAt: stream.failedAt?.toISOString() ?? null,
    id: stream.id,
    organizationId: stream.organizationId,
    responseMessageId: stream.responseMessageId,
    startedAt: stream.startedAt?.toISOString() ?? null,
    status: stream.status,
    updatedAt: stream.updatedAt.toISOString(),
    workspaceId: stream.workspaceId,
  }
}

function serializeActor(actor: ChatActor): ChatResponse["createdByActor"] {
  return {
    id: actor.id ?? null,
    type: actor.type,
  }
}

type ChatJsonResponseObject = NonNullable<ChatMessageResponse["metadata"]>
type ChatJsonResponseValue = ChatJsonResponseObject[string]
type ChatMessagePartResponse = ChatMessageResponse["parts"][number]

function cloneOptionalJsonObject(value: ChatJsonObject | null): ChatJsonResponseObject | null {
  return value ? serializeJsonObject(value) : null
}

function cloneMessageParts(parts: ChatMessageParts): ChatMessageResponse["parts"] {
  return parts.map(serializeMessagePart)
}

function serializeMessagePart(part: ChatMessagePart): ChatMessagePartResponse {
  return {
    ...serializeJsonObject(part),
    type: part.type,
  }
}

function serializeJsonObject(value: ChatJsonObject): ChatJsonResponseObject {
  const serialized: ChatJsonResponseObject = {}

  for (const [key, item] of Object.entries(value)) {
    serialized[key] = serializeJsonValue(item)
  }

  return serialized
}

function serializeJsonValue(value: ChatJsonValue): ChatJsonResponseValue {
  if (isChatJsonArray(value)) {
    return value.map(serializeJsonValue)
  }

  if (isChatJsonObject(value)) {
    return serializeJsonObject(value)
  }

  return value
}

function isChatJsonArray(value: ChatJsonValue): value is readonly ChatJsonValue[] {
  return Array.isArray(value)
}

function isChatJsonObject(value: ChatJsonValue): value is ChatJsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
