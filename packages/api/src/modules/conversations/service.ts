import type { ApiActorContext } from "@repo/auth"
import {
  createChatService,
  type ChatOrganizationContext,
  type ChatService,
  type ConversationActor,
  type ConversationJsonObject,
  type ConversationJsonValue,
  type ConversationMessageAttachmentRecord,
  type ConversationMessageCitationRecord,
  type ConversationMessagePart,
  type ConversationMessageParts,
  type ConversationMessageRecord,
  type ConversationParticipantRecord,
  type ConversationRecord,
  type ConversationStreamRecord,
} from "@repo/chat"
import { Effect } from "effect"

import {
  ConversationOrganizationRequiredError,
  type ConversationsApiServiceError,
} from "./errors.js"
import type {
  AddConversationParticipantRequest,
  AttachConversationResourceRequest,
  CompleteConversationStreamRequest,
  ConversationAttachmentResponse,
  ConversationCitationResponse,
  ConversationListQuery,
  ConversationListResponse,
  ConversationMessageListResponse,
  ConversationMessageResponse,
  ConversationParticipantResponse,
  ConversationResponse,
  ConversationStreamResponse,
  CreateConversationRequest,
  FailConversationStreamRequest,
  PostConversationMessageRequest,
  RecordConversationCitationRequest,
  StartConversationStreamRequest,
} from "./schemas.js"

export type ConversationsApiServiceEffect<T> = Effect.Effect<T, ConversationsApiServiceError>

export type ConversationsApiService = {
  readonly addParticipantEffect: (
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
      readonly values: AddConversationParticipantRequest
    }
  ) => ConversationsApiServiceEffect<ConversationParticipantResponse>
  readonly archiveConversationEffect: (
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
    }
  ) => ConversationsApiServiceEffect<ConversationResponse>
  readonly attachResourceEffect: (
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
      readonly values: AttachConversationResourceRequest
    }
  ) => ConversationsApiServiceEffect<ConversationAttachmentResponse>
  readonly cancelStreamEffect: (
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
      readonly streamId: string
    }
  ) => ConversationsApiServiceEffect<ConversationStreamResponse>
  readonly completeStreamEffect: (
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
      readonly streamId: string
      readonly values: CompleteConversationStreamRequest
    }
  ) => ConversationsApiServiceEffect<ConversationStreamResponse>
  readonly createConversationEffect: (
    actor: ApiActorContext,
    input: CreateConversationRequest
  ) => ConversationsApiServiceEffect<ConversationResponse>
  readonly failStreamEffect: (
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
      readonly streamId: string
      readonly values: FailConversationStreamRequest
    }
  ) => ConversationsApiServiceEffect<ConversationStreamResponse>
  readonly getConversationEffect: (
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
    }
  ) => ConversationsApiServiceEffect<ConversationResponse>
  readonly listConversationsEffect: (
    actor: ApiActorContext,
    input: ConversationListQuery
  ) => ConversationsApiServiceEffect<ConversationListResponse>
  readonly listMessagesEffect: (
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
    }
  ) => ConversationsApiServiceEffect<ConversationMessageListResponse>
  readonly postMessageEffect: (
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
      readonly values: PostConversationMessageRequest
    }
  ) => ConversationsApiServiceEffect<ConversationMessageResponse>
  readonly recordCitationEffect: (
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
      readonly values: RecordConversationCitationRequest
    }
  ) => ConversationsApiServiceEffect<ConversationCitationResponse>
  readonly startStreamEffect: (
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
      readonly values: StartConversationStreamRequest
    }
  ) => ConversationsApiServiceEffect<ConversationStreamResponse>
}

export type CreateConversationsApiServiceOptions = {
  readonly chat?: ChatService
}

export function createConversationsApiService(
  options: CreateConversationsApiServiceOptions = {}
): ConversationsApiService {
  const chat = options.chat ?? createChatService()

  return {
    addParticipantEffect: (actor, input) => addParticipantEffect(chat, actor, input),
    archiveConversationEffect: (actor, input) => archiveConversationEffect(chat, actor, input),
    attachResourceEffect: (actor, input) => attachResourceEffect(chat, actor, input),
    cancelStreamEffect: (actor, input) => cancelStreamEffect(chat, actor, input),
    completeStreamEffect: (actor, input) => completeStreamEffect(chat, actor, input),
    createConversationEffect: (actor, input) => createConversationEffect(chat, actor, input),
    failStreamEffect: (actor, input) => failStreamEffect(chat, actor, input),
    getConversationEffect: (actor, input) => getConversationEffect(chat, actor, input),
    listConversationsEffect: (actor, input) => listConversationsEffect(chat, actor, input),
    listMessagesEffect: (actor, input) => listMessagesEffect(chat, actor, input),
    postMessageEffect: (actor, input) => postMessageEffect(chat, actor, input),
    recordCitationEffect: (actor, input) => recordCitationEffect(chat, actor, input),
    startStreamEffect: (actor, input) => startStreamEffect(chat, actor, input),
  }
}

const createConversationEffect = Effect.fn("api.conversations.service.createConversation")(
  function* (chat: ChatService, actor: ApiActorContext, input: CreateConversationRequest) {
    const context = yield* createChatContextEffect(actor)
    const conversation = yield* chat.createConversationEffect(context, input)

    return serializeConversation(conversation)
  }
)

const getConversationEffect = Effect.fn("api.conversations.service.getConversation")(function* (
  chat: ChatService,
  actor: ApiActorContext,
  input: {
    readonly conversationId: string
  }
) {
  const context = yield* createChatContextEffect(actor)
  const conversation = yield* chat.getConversationEffect(context, {
    conversationId: input.conversationId,
  })

  return serializeConversation(conversation)
})

const listConversationsEffect = Effect.fn("api.conversations.service.listConversations")(function* (
  chat: ChatService,
  actor: ApiActorContext,
  input: ConversationListQuery
) {
  const context = yield* createChatContextEffect(actor)
  const conversations = yield* chat.listConversationsEffect(context, input)

  return {
    conversations: conversations.map(serializeConversation),
    total: conversations.length,
  }
})

const archiveConversationEffect = Effect.fn("api.conversations.service.archiveConversation")(
  function* (
    chat: ChatService,
    actor: ApiActorContext,
    input: {
      readonly conversationId: string
    }
  ) {
    const context = yield* createChatContextEffect(actor)
    const conversation = yield* chat.archiveConversationEffect(context, {
      conversationId: input.conversationId,
    })

    return serializeConversation(conversation)
  }
)

const addParticipantEffect = Effect.fn("api.conversations.service.addParticipant")(function* (
  chat: ChatService,
  actor: ApiActorContext,
  input: {
    readonly conversationId: string
    readonly values: AddConversationParticipantRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const participant = yield* chat.addConversationParticipantEffect(context, {
    ...input.values,
    conversationId: input.conversationId,
  })

  return serializeParticipant(participant)
})

const postMessageEffect = Effect.fn("api.conversations.service.postMessage")(function* (
  chat: ChatService,
  actor: ApiActorContext,
  input: {
    readonly conversationId: string
    readonly values: PostConversationMessageRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const message = yield* chat.postConversationMessageEffect(context, {
    ...input.values,
    conversationId: input.conversationId,
  })

  return serializeMessage(message)
})

const listMessagesEffect = Effect.fn("api.conversations.service.listMessages")(function* (
  chat: ChatService,
  actor: ApiActorContext,
  input: {
    readonly conversationId: string
  }
) {
  const context = yield* createChatContextEffect(actor)
  const transcript = yield* chat.getConversationTranscriptEffect(context, {
    conversationId: input.conversationId,
  })

  return {
    messages: transcript.messages.map(serializeMessage),
    total: transcript.messages.length,
  }
})

const recordCitationEffect = Effect.fn("api.conversations.service.recordCitation")(function* (
  chat: ChatService,
  actor: ApiActorContext,
  input: {
    readonly conversationId: string
    readonly values: RecordConversationCitationRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const citation = yield* chat.recordConversationMessageCitationEffect(context, {
    ...input.values,
    conversationId: input.conversationId,
  })

  return serializeCitation(citation)
})

const attachResourceEffect = Effect.fn("api.conversations.service.attachResource")(function* (
  chat: ChatService,
  actor: ApiActorContext,
  input: {
    readonly conversationId: string
    readonly values: AttachConversationResourceRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const attachment = yield* chat.attachConversationMessageResourceEffect(context, {
    ...input.values,
    conversationId: input.conversationId,
  })

  return serializeAttachment(attachment)
})

const startStreamEffect = Effect.fn("api.conversations.service.startStream")(function* (
  chat: ChatService,
  actor: ApiActorContext,
  input: {
    readonly conversationId: string
    readonly values: StartConversationStreamRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const stream = yield* chat.startConversationStreamEffect(context, {
    ...input.values,
    conversationId: input.conversationId,
  })

  return serializeStream(stream)
})

const completeStreamEffect = Effect.fn("api.conversations.service.completeStream")(function* (
  chat: ChatService,
  actor: ApiActorContext,
  input: {
    readonly conversationId: string
    readonly streamId: string
    readonly values: CompleteConversationStreamRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const stream = yield* chat.completeConversationStreamEffect(context, {
    conversationId: input.conversationId,
    responseMessageId: input.values.responseMessageId,
    streamId: input.streamId,
  })

  return serializeStream(stream)
})

const failStreamEffect = Effect.fn("api.conversations.service.failStream")(function* (
  chat: ChatService,
  actor: ApiActorContext,
  input: {
    readonly conversationId: string
    readonly streamId: string
    readonly values: FailConversationStreamRequest
  }
) {
  const context = yield* createChatContextEffect(actor)
  const stream = yield* chat.failConversationStreamEffect(context, {
    conversationId: input.conversationId,
    errorCode: input.values.errorCode,
    errorMessage: input.values.errorMessage,
    streamId: input.streamId,
  })

  return serializeStream(stream)
})

const cancelStreamEffect = Effect.fn("api.conversations.service.cancelStream")(function* (
  chat: ChatService,
  actor: ApiActorContext,
  input: {
    readonly conversationId: string
    readonly streamId: string
  }
) {
  const context = yield* createChatContextEffect(actor)
  const stream = yield* chat.cancelConversationStreamEffect(context, {
    conversationId: input.conversationId,
    streamId: input.streamId,
  })

  return serializeStream(stream)
})

const createChatContextEffect = Effect.fn("api.conversations.service.createChatContext")(function* (
  actor: ApiActorContext
) {
  if (!actor.organizationId) {
    return yield* Effect.fail(new ConversationOrganizationRequiredError())
  }

  return {
    actor: createConversationActor(actor),
    organizationId: actor.organizationId,
  } satisfies ChatOrganizationContext
})

function createConversationActor(actor: ApiActorContext): ConversationActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

function serializeConversation(conversation: ConversationRecord): ConversationResponse {
  return {
    archivedAt: conversation.archivedAt?.toISOString() ?? null,
    createdAt: conversation.createdAt.toISOString(),
    createdByActor: serializeActor(conversation.createdByActor),
    forkedFromConversationId: conversation.forkedFromConversationId,
    id: conversation.id,
    organizationId: conversation.organizationId,
    origin: conversation.origin,
    ownerUserId: conversation.ownerUserId,
    status: conversation.status,
    title: conversation.title,
    updatedAt: conversation.updatedAt.toISOString(),
    visibility: conversation.visibility,
    workspaceId: conversation.workspaceId,
  }
}

function serializeMessage(message: ConversationMessageRecord): ConversationMessageResponse {
  return {
    agentRunId: message.agentRunId,
    aiGenerationId: message.aiGenerationId,
    conversationId: message.conversationId,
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

function serializeParticipant(
  participant: ConversationParticipantRecord
): ConversationParticipantResponse {
  return {
    agentProfileId: participant.agentProfileId,
    conversationId: participant.conversationId,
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

function serializeAttachment(
  attachment: ConversationMessageAttachmentRecord
): ConversationAttachmentResponse {
  return {
    conversationId: attachment.conversationId,
    conversationMessageId: attachment.conversationMessageId,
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

function serializeCitation(
  citation: ConversationMessageCitationRecord
): ConversationCitationResponse {
  return {
    conversationId: citation.conversationId,
    conversationMessageId: citation.conversationMessageId,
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

function serializeStream(stream: ConversationStreamRecord): ConversationStreamResponse {
  return {
    agentRunId: stream.agentRunId,
    aiGenerationId: stream.aiGenerationId,
    canceledAt: stream.canceledAt?.toISOString() ?? null,
    completedAt: stream.completedAt?.toISOString() ?? null,
    conversationId: stream.conversationId,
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

function serializeActor(actor: ConversationActor): ConversationResponse["createdByActor"] {
  return {
    id: actor.id ?? null,
    type: actor.type,
  }
}

type ConversationJsonResponseObject = NonNullable<ConversationMessageResponse["metadata"]>
type ConversationJsonResponseValue = ConversationJsonResponseObject[string]
type ConversationMessagePartResponse = ConversationMessageResponse["parts"][number]

function cloneOptionalJsonObject(
  value: ConversationJsonObject | null
): ConversationJsonResponseObject | null {
  return value ? serializeJsonObject(value) : null
}

function cloneMessageParts(parts: ConversationMessageParts): ConversationMessageResponse["parts"] {
  return parts.map(serializeMessagePart)
}

function serializeMessagePart(part: ConversationMessagePart): ConversationMessagePartResponse {
  return {
    ...serializeJsonObject(part),
    type: part.type,
  }
}

function serializeJsonObject(value: ConversationJsonObject): ConversationJsonResponseObject {
  const serialized: ConversationJsonResponseObject = {}

  for (const [key, item] of Object.entries(value)) {
    serialized[key] = serializeJsonValue(item)
  }

  return serialized
}

function serializeJsonValue(value: ConversationJsonValue): ConversationJsonResponseValue {
  if (isConversationJsonArray(value)) {
    return value.map(serializeJsonValue)
  }

  if (isConversationJsonObject(value)) {
    return serializeJsonObject(value)
  }

  return value
}

function isConversationJsonArray(
  value: ConversationJsonValue
): value is readonly ConversationJsonValue[] {
  return Array.isArray(value)
}

function isConversationJsonObject(value: ConversationJsonValue): value is ConversationJsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
