import type {
  ChatInsert,
  ChatMessageAttachmentInsert,
  ChatMessageCitationInsert,
  ChatMessageInsert,
  ChatParticipantInsert,
  ChatStreamInsert,
} from "../../schema/index.js"
import { nextFactoryId } from "./ids.js"

export type {
  ChatInsert,
  ChatMessageAttachmentInsert,
  ChatMessageCitationInsert,
  ChatMessageInsert,
  ChatParticipantInsert,
  ChatStreamInsert,
} from "../../schema/index.js"

export function buildChat(
  input: Pick<ChatInsert, "organizationId" | "ownerUserId"> &
    Partial<Omit<ChatInsert, "organizationId" | "ownerUserId">>
): ChatInsert {
  const { organizationId, ownerUserId, ...overrides } = input
  const id = overrides.id ?? nextFactoryId("chat")

  return {
    createdByActorId: ownerUserId,
    createdByActorType: "user",
    id,
    organizationId,
    origin: "user",
    ownerUserId,
    status: "active",
    title: `Test Chat ${id}`,
    visibility: "private",
    ...overrides,
  }
}

export function buildChatParticipant(
  input: Pick<ChatParticipantInsert, "chatId" | "organizationId"> &
    Partial<Omit<ChatParticipantInsert, "chatId" | "organizationId">>
): ChatParticipantInsert {
  const { chatId, organizationId, ...overrides } = input

  return {
    chatId,
    id: nextFactoryId("chatpart"),
    organizationId,
    participantType: "user",
    ...overrides,
  }
}

export function buildChatMessage(
  input: Pick<ChatMessageInsert, "chatId" | "organizationId"> &
    Partial<Omit<ChatMessageInsert, "chatId" | "organizationId">>
): ChatMessageInsert {
  const { chatId, organizationId, ...overrides } = input

  return {
    chatId,
    createdByActorType: "user",
    id: nextFactoryId("chatmsg"),
    organizationId,
    partsJson: [{ text: "Hello", type: "text" }],
    role: "user",
    source: "human",
    ...overrides,
  }
}

export function buildChatMessageAttachment(
  input: Pick<ChatMessageAttachmentInsert, "chatId" | "chatMessageId" | "organizationId"> &
    Partial<Omit<ChatMessageAttachmentInsert, "chatId" | "chatMessageId" | "organizationId">>
): ChatMessageAttachmentInsert {
  const { chatId, chatMessageId, organizationId, ...overrides } = input

  return {
    chatId,
    chatMessageId,
    id: nextFactoryId("chatatt"),
    organizationId,
    resourceId: "document_0001",
    resourceType: "document",
    ...overrides,
  }
}

export function buildChatMessageCitation(
  input: Pick<ChatMessageCitationInsert, "chatId" | "chatMessageId" | "organizationId"> &
    Partial<Omit<ChatMessageCitationInsert, "chatId" | "chatMessageId" | "organizationId">>
): ChatMessageCitationInsert {
  const { chatId, chatMessageId, organizationId, ...overrides } = input

  return {
    chatId,
    chatMessageId,
    id: nextFactoryId("chatcite"),
    organizationId,
    resourceId: "document_0001",
    resourceType: "document",
    ...overrides,
  }
}

export function buildChatStream(
  input: Pick<ChatStreamInsert, "chatId" | "organizationId"> &
    Partial<Omit<ChatStreamInsert, "chatId" | "organizationId">>
): ChatStreamInsert {
  const { chatId, organizationId, ...overrides } = input

  return {
    chatId,
    id: nextFactoryId("chatstream"),
    organizationId,
    status: "pending",
    ...overrides,
  }
}
