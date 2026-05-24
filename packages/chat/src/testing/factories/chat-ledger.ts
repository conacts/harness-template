import type {
  ChatMessageAttachmentRecord,
  ChatMessageCitationRecord,
  ChatMessageRecord,
  ChatParticipantRecord,
  ChatRecord,
  ChatStreamRecord,
} from "../../chat.js"
import type {
  CreateChatMessageAttachmentRecordInput,
  CreateChatMessageCitationRecordInput,
  CreateChatMessageRecordInput,
  CreateChatParticipantRecordInput,
  CreateChatRecordInput,
  CreateChatStreamRecordInput,
} from "../../repository/index.js"
import { chatTestDate } from "../types.js"

export function buildCreateChatRecordInput(
  overrides: Partial<CreateChatRecordInput> = {}
): CreateChatRecordInput {
  return {
    createdByActor: {
      id: "user_chat_test",
      type: "user",
    },
    id: "chat_test",
    organizationId: "org_chat_test",
    ownerUserId: "user_chat_test",
    title: "Test Chat",
    workspaceId: "workspace_chat_test",
    ...overrides,
  }
}

export function buildChatRecord(overrides: Partial<ChatRecord> = {}): ChatRecord {
  const input = buildCreateChatRecordInput(overrides)

  return {
    archivedAt: input.archivedAt ?? null,
    createdAt: input.createdAt ?? chatTestDate,
    createdByActor: input.createdByActor,
    forkedFromChatId: input.forkedFromChatId ?? null,
    id: input.id,
    organizationId: input.organizationId,
    origin: input.origin ?? "user",
    ownerUserId: input.ownerUserId,
    status: input.status ?? "active",
    title: input.title,
    updatedAt: input.updatedAt ?? chatTestDate,
    visibility: input.visibility ?? "private",
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}

export function buildCreateChatParticipantRecordInput(
  overrides: Partial<CreateChatParticipantRecordInput> = {}
): CreateChatParticipantRecordInput {
  return {
    chatId: "chat_test",
    id: "chatpart_test",
    organizationId: "org_chat_test",
    participantType: "user",
    userId: "user_chat_test",
    workspaceId: "workspace_chat_test",
    ...overrides,
  }
}

export function buildChatParticipantRecord(
  overrides: Partial<ChatParticipantRecord> = {}
): ChatParticipantRecord {
  const input = buildCreateChatParticipantRecordInput(overrides)

  return {
    agentProfileId: input.agentProfileId ?? null,
    chatId: input.chatId,
    displayName: input.displayName ?? null,
    id: input.id,
    joinedAt: input.joinedAt ?? chatTestDate,
    leftAt: input.leftAt ?? null,
    organizationId: input.organizationId,
    participantType: input.participantType,
    userId: input.userId ?? null,
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}

export function buildCreateChatMessageRecordInput(
  overrides: Partial<CreateChatMessageRecordInput> = {}
): CreateChatMessageRecordInput {
  return {
    chatId: "chat_test",
    createdByActor: {
      id: "user_chat_test",
      type: "user",
    },
    id: "chatmsg_test",
    organizationId: "org_chat_test",
    parts: [{ text: "Hello from a test chat.", type: "text" }],
    role: "user",
    source: "human",
    workspaceId: "workspace_chat_test",
    ...overrides,
  }
}

export function buildChatMessageRecord(
  overrides: Partial<ChatMessageRecord> = {}
): ChatMessageRecord {
  const input = buildCreateChatMessageRecordInput(overrides)

  return {
    agentRunId: input.agentRunId ?? null,
    aiGenerationId: input.aiGenerationId ?? null,
    chatId: input.chatId,
    createdAt: input.createdAt ?? chatTestDate,
    createdByActor: input.createdByActor,
    id: input.id,
    metadata: input.metadata ?? null,
    organizationId: input.organizationId,
    parts: input.parts,
    role: input.role,
    source: input.source,
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}

export function buildCreateChatMessageAttachmentRecordInput(
  overrides: Partial<CreateChatMessageAttachmentRecordInput> = {}
): CreateChatMessageAttachmentRecordInput {
  return {
    chatId: "chat_test",
    chatMessageId: "chatmsg_test",
    id: "chatatt_test",
    organizationId: "org_chat_test",
    resourceId: "doc_chat_test",
    resourceType: "document",
    workspaceId: "workspace_chat_test",
    ...overrides,
  }
}

export function buildChatMessageAttachmentRecord(
  overrides: Partial<ChatMessageAttachmentRecord> = {}
): ChatMessageAttachmentRecord {
  const input = buildCreateChatMessageAttachmentRecordInput(overrides)

  return {
    chatId: input.chatId,
    chatMessageId: input.chatMessageId,
    createdAt: input.createdAt ?? chatTestDate,
    id: input.id,
    label: input.label ?? null,
    metadata: input.metadata ?? null,
    organizationId: input.organizationId,
    resourceId: input.resourceId,
    resourceType: input.resourceType,
    storageObjectId: input.storageObjectId ?? null,
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}

export function buildCreateChatMessageCitationRecordInput(
  overrides: Partial<CreateChatMessageCitationRecordInput> = {}
): CreateChatMessageCitationRecordInput {
  return {
    chatId: "chat_test",
    chatMessageId: "chatmsg_test",
    id: "chatcite_test",
    organizationId: "org_chat_test",
    partIndex: 0,
    quoteHash: "sha256:chat-citation",
    resourceId: "doc_chat_test",
    resourceType: "document",
    workspaceId: "workspace_chat_test",
    ...overrides,
  }
}

export function buildChatMessageCitationRecord(
  overrides: Partial<ChatMessageCitationRecord> = {}
): ChatMessageCitationRecord {
  const input = buildCreateChatMessageCitationRecordInput(overrides)

  return {
    chatId: input.chatId,
    chatMessageId: input.chatMessageId,
    createdAt: input.createdAt ?? chatTestDate,
    documentChunkId: input.documentChunkId ?? null,
    documentId: input.documentId ?? null,
    documentSourceSpanId: input.documentSourceSpanId ?? null,
    id: input.id,
    metadata: input.metadata ?? null,
    organizationId: input.organizationId,
    partIndex: input.partIndex ?? null,
    quoteHash: input.quoteHash ?? null,
    resourceId: input.resourceId,
    resourceType: input.resourceType,
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}

export function buildCreateChatStreamRecordInput(
  overrides: Partial<CreateChatStreamRecordInput> = {}
): CreateChatStreamRecordInput {
  return {
    chatId: "chat_test",
    id: "chatstream_test",
    organizationId: "org_chat_test",
    startedAt: chatTestDate,
    workspaceId: "workspace_chat_test",
    ...overrides,
  }
}

export function buildChatStreamRecord(overrides: Partial<ChatStreamRecord> = {}): ChatStreamRecord {
  const input = buildCreateChatStreamRecordInput(overrides as Partial<CreateChatStreamRecordInput>)

  return {
    agentRunId: input.agentRunId ?? null,
    aiGenerationId: input.aiGenerationId ?? null,
    canceledAt: null,
    chatId: input.chatId,
    completedAt: null,
    createdAt: input.createdAt ?? chatTestDate,
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: input.id,
    organizationId: input.organizationId,
    responseMessageId: null,
    startedAt: input.startedAt,
    status: "streaming",
    updatedAt: input.updatedAt ?? chatTestDate,
    workspaceId: input.workspaceId ?? null,
    ...overrides,
  }
}
