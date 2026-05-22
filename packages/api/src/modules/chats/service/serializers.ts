import type {
  ChatActor,
  ChatJsonObject,
  ChatJsonValue,
  ChatMessageAttachmentRecord,
  ChatMessageCitationRecord,
  ChatMessagePart,
  ChatMessageParts,
  ChatMessageRecord,
  ChatParticipantRecord,
  ChatRecord,
  ChatStreamRecord,
} from "@repo/chat"

import type {
  ChatAttachmentResponse,
  ChatCitationResponse,
  ChatMessageResponse,
  ChatParticipantResponse,
  ChatResponse,
  ChatStreamResponse,
} from "../schemas.js"

export function serializeChat(chat: ChatRecord): ChatResponse {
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

export function serializeMessage(message: ChatMessageRecord): ChatMessageResponse {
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

export function serializeParticipant(participant: ChatParticipantRecord): ChatParticipantResponse {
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

export function serializeAttachment(
  attachment: ChatMessageAttachmentRecord
): ChatAttachmentResponse {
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

export function serializeCitation(citation: ChatMessageCitationRecord): ChatCitationResponse {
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

export function serializeStream(stream: ChatStreamRecord): ChatStreamResponse {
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
