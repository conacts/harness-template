import type {
  ConversationInsert,
  ConversationMessageAttachmentInsert,
  ConversationMessageCitationInsert,
  ConversationMessageInsert,
  ConversationParticipantInsert,
  ConversationStreamInsert,
} from "../../schema/index.js"
import { nextFactoryId } from "./ids.js"

export type {
  ConversationInsert,
  ConversationMessageAttachmentInsert,
  ConversationMessageCitationInsert,
  ConversationMessageInsert,
  ConversationParticipantInsert,
  ConversationStreamInsert,
} from "../../schema/index.js"

export function buildConversation(
  input: Pick<ConversationInsert, "organizationId" | "ownerUserId"> &
    Partial<Omit<ConversationInsert, "organizationId" | "ownerUserId">>
): ConversationInsert {
  const { organizationId, ownerUserId, ...overrides } = input
  const id = overrides.id ?? nextFactoryId("conv")

  return {
    createdByActorId: ownerUserId,
    createdByActorType: "user",
    id,
    organizationId,
    origin: "user",
    ownerUserId,
    status: "active",
    title: `Test Conversation ${id}`,
    visibility: "private",
    ...overrides,
  }
}

export function buildConversationParticipant(
  input: Pick<ConversationParticipantInsert, "conversationId" | "organizationId"> &
    Partial<Omit<ConversationParticipantInsert, "conversationId" | "organizationId">>
): ConversationParticipantInsert {
  const { conversationId, organizationId, ...overrides } = input

  return {
    conversationId,
    id: nextFactoryId("convpart"),
    organizationId,
    participantType: "user",
    ...overrides,
  }
}

export function buildConversationMessage(
  input: Pick<ConversationMessageInsert, "conversationId" | "organizationId"> &
    Partial<Omit<ConversationMessageInsert, "conversationId" | "organizationId">>
): ConversationMessageInsert {
  const { conversationId, organizationId, ...overrides } = input

  return {
    conversationId,
    createdByActorType: "user",
    id: nextFactoryId("convmsg"),
    organizationId,
    partsJson: [{ text: "Hello", type: "text" }],
    role: "user",
    source: "human",
    ...overrides,
  }
}

export function buildConversationMessageAttachment(
  input: Pick<
    ConversationMessageAttachmentInsert,
    "conversationId" | "conversationMessageId" | "organizationId"
  > &
    Partial<
      Omit<
        ConversationMessageAttachmentInsert,
        "conversationId" | "conversationMessageId" | "organizationId"
      >
    >
): ConversationMessageAttachmentInsert {
  const { conversationId, conversationMessageId, organizationId, ...overrides } = input

  return {
    conversationId,
    conversationMessageId,
    id: nextFactoryId("convatt"),
    organizationId,
    resourceId: "document_0001",
    resourceType: "document",
    ...overrides,
  }
}

export function buildConversationMessageCitation(
  input: Pick<
    ConversationMessageCitationInsert,
    "conversationId" | "conversationMessageId" | "organizationId"
  > &
    Partial<
      Omit<
        ConversationMessageCitationInsert,
        "conversationId" | "conversationMessageId" | "organizationId"
      >
    >
): ConversationMessageCitationInsert {
  const { conversationId, conversationMessageId, organizationId, ...overrides } = input

  return {
    conversationId,
    conversationMessageId,
    id: nextFactoryId("convcite"),
    organizationId,
    resourceId: "document_0001",
    resourceType: "document",
    ...overrides,
  }
}

export function buildConversationStream(
  input: Pick<ConversationStreamInsert, "conversationId" | "organizationId"> &
    Partial<Omit<ConversationStreamInsert, "conversationId" | "organizationId">>
): ConversationStreamInsert {
  const { conversationId, organizationId, ...overrides } = input

  return {
    conversationId,
    id: nextFactoryId("convstream"),
    organizationId,
    status: "pending",
    ...overrides,
  }
}
