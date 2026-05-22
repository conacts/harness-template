import { Effect } from "effect"

import type {
  AddChatParticipantRequest,
  AttachChatResourceRequest,
  CompleteChatStreamRequest,
  CreateChatRequest,
  FailChatStreamRequest,
  JourneyApiClient,
  ListChatsQuery,
  PostChatMessageRequest,
  RecordChatCitationRequest,
  StartChatStreamRequest,
} from "../api-client.js"
import {
  decodeRecordEffect,
  readNullableStringFieldEffect,
  readNumberFieldEffect,
  readRecordArrayFieldEffect,
  readStringFieldEffect,
  type JsonRecord,
} from "../assertions.js"
import type { JourneyDecodeError } from "../errors.js"

export type ChatJourneyStep = {
  readonly id: string
  readonly organizationId: string
  readonly ownerUserId: string
  readonly status: string
  readonly title: string
  readonly visibility: string
  readonly workspaceId: string | null
}

export type ChatListJourneyStep = {
  readonly chats: ChatJourneyStep[]
  readonly total: number
}

export type ChatParticipantJourneyStep = {
  readonly chatId: string
  readonly id: string
  readonly organizationId: string
  readonly participantType: string
  readonly userId: string | null
}

export type ChatMessageJourneyStep = {
  readonly agentRunId: string | null
  readonly aiGenerationId: string | null
  readonly chatId: string
  readonly id: string
  readonly organizationId: string
  readonly partTypes: string[]
  readonly role: string
  readonly source: string
}

export type ChatMessageListJourneyStep = {
  readonly messages: ChatMessageJourneyStep[]
  readonly total: number
}

export type ChatAttachmentJourneyStep = {
  readonly chatId: string
  readonly chatMessageId: string
  readonly id: string
  readonly resourceId: string
  readonly resourceType: string
}

export type ChatCitationJourneyStep = {
  readonly chatId: string
  readonly chatMessageId: string
  readonly id: string
  readonly resourceId: string
  readonly resourceType: string
}

export type ChatStreamJourneyStep = {
  readonly agentRunId: string | null
  readonly aiGenerationId: string | null
  readonly chatId: string
  readonly id: string
  readonly responseMessageId: string | null
  readonly status: string
}

export async function createChatStep(
  api: JourneyApiClient,
  input: CreateChatRequest
): Promise<ChatJourneyStep> {
  const chat = await api.createChat(input)

  return Effect.runPromise(parseChatResponseEffect(chat, "createChat response"))
}

export async function getChatStep(
  api: JourneyApiClient,
  input: { readonly chatId: string }
): Promise<ChatJourneyStep> {
  const chat = await api.getChat(input)

  return Effect.runPromise(parseChatResponseEffect(chat, "getChat response"))
}

export async function listChatsStep(
  api: JourneyApiClient,
  query: ListChatsQuery = {}
): Promise<ChatListJourneyStep> {
  const response = await api.listChats(query)

  return Effect.runPromise(parseChatListEffect(response))
}

export async function archiveChatStep(
  api: JourneyApiClient,
  input: { readonly chatId: string }
): Promise<ChatJourneyStep> {
  const chat = await api.archiveChat(input)

  return Effect.runPromise(parseChatResponseEffect(chat, "archiveChat response"))
}

export async function addChatParticipantStep(
  api: JourneyApiClient,
  input: {
    readonly chatId: string
    readonly values: AddChatParticipantRequest
  }
): Promise<ChatParticipantJourneyStep> {
  const participant = await api.addChatParticipant({ chatId: input.chatId }, input.values)

  return Effect.runPromise(parseChatParticipantEffect(participant))
}

export async function postChatMessageStep(
  api: JourneyApiClient,
  input: {
    readonly chatId: string
    readonly values: PostChatMessageRequest
  }
): Promise<ChatMessageJourneyStep> {
  const message = await api.postChatMessage({ chatId: input.chatId }, input.values)

  return Effect.runPromise(parseChatMessageResponseEffect(message))
}

export async function listChatMessagesStep(
  api: JourneyApiClient,
  input: { readonly chatId: string }
): Promise<ChatMessageListJourneyStep> {
  const response = await api.listChatMessages(input)

  return Effect.runPromise(parseChatMessageListEffect(response))
}

export async function attachChatResourceStep(
  api: JourneyApiClient,
  input: {
    readonly chatId: string
    readonly values: AttachChatResourceRequest
  }
): Promise<ChatAttachmentJourneyStep> {
  const attachment = await api.attachChatResource({ chatId: input.chatId }, input.values)

  return Effect.runPromise(parseChatAttachmentEffect(attachment))
}

export async function recordChatCitationStep(
  api: JourneyApiClient,
  input: {
    readonly chatId: string
    readonly values: RecordChatCitationRequest
  }
): Promise<ChatCitationJourneyStep> {
  const citation = await api.recordChatCitation({ chatId: input.chatId }, input.values)

  return Effect.runPromise(parseChatCitationEffect(citation))
}

export async function startChatStreamStep(
  api: JourneyApiClient,
  input: {
    readonly chatId: string
    readonly values: StartChatStreamRequest
  }
): Promise<ChatStreamJourneyStep> {
  const stream = await api.startChatStream({ chatId: input.chatId }, input.values)

  return Effect.runPromise(parseChatStreamResponseEffect(stream, "startChatStream response"))
}

export async function completeChatStreamStep(
  api: JourneyApiClient,
  input: {
    readonly chatId: string
    readonly streamId: string
    readonly values: CompleteChatStreamRequest
  }
): Promise<ChatStreamJourneyStep> {
  const stream = await api.completeChatStream(
    {
      chatId: input.chatId,
      streamId: input.streamId,
    },
    input.values
  )

  return Effect.runPromise(parseChatStreamResponseEffect(stream, "completeChatStream response"))
}

export async function failChatStreamStep(
  api: JourneyApiClient,
  input: {
    readonly chatId: string
    readonly streamId: string
    readonly values: FailChatStreamRequest
  }
): Promise<ChatStreamJourneyStep> {
  const stream = await api.failChatStream(
    {
      chatId: input.chatId,
      streamId: input.streamId,
    },
    input.values
  )

  return Effect.runPromise(parseChatStreamResponseEffect(stream, "failChatStream response"))
}

export async function cancelChatStreamStep(
  api: JourneyApiClient,
  input: {
    readonly chatId: string
    readonly streamId: string
  }
): Promise<ChatStreamJourneyStep> {
  const stream = await api.cancelChatStream(input)

  return Effect.runPromise(parseChatStreamResponseEffect(stream, "cancelChatStream response"))
}

function parseChatResponseEffect(
  value: unknown,
  responseLabel: string
): Effect.Effect<ChatJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const chat = yield* decodeRecordEffect(value, responseLabel)

    return yield* decodeChatRecordEffect(chat)
  })
}

function parseChatListEffect(
  value: unknown
): Effect.Effect<ChatListJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "listChats response")
    const chatRecords = yield* readRecordArrayFieldEffect(response, "chats", "chatList")
    const chats = yield* Effect.all(chatRecords.map(decodeChatRecordEffect))

    return {
      chats,
      total: yield* readNumberFieldEffect(response, "total", "chatList"),
    }
  })
}

function parseChatParticipantEffect(
  value: unknown
): Effect.Effect<ChatParticipantJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const participant = yield* decodeRecordEffect(value, "addChatParticipant response")

    return {
      chatId: yield* readStringFieldEffect(participant, "chatId", "chatParticipant"),
      id: yield* readStringFieldEffect(participant, "id", "chatParticipant"),
      organizationId: yield* readStringFieldEffect(
        participant,
        "organizationId",
        "chatParticipant"
      ),
      participantType: yield* readStringFieldEffect(
        participant,
        "participantType",
        "chatParticipant"
      ),
      userId: yield* readNullableStringFieldEffect(participant, "userId", "chatParticipant"),
    }
  })
}

function parseChatMessageResponseEffect(
  value: unknown
): Effect.Effect<ChatMessageJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const message = yield* decodeRecordEffect(value, "postChatMessage response")

    return yield* decodeChatMessageRecordEffect(message)
  })
}

function parseChatMessageListEffect(
  value: unknown
): Effect.Effect<ChatMessageListJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "listChatMessages response")
    const messageRecords = yield* readRecordArrayFieldEffect(
      response,
      "messages",
      "chatMessageList"
    )
    const messages = yield* Effect.all(messageRecords.map(decodeChatMessageRecordEffect))

    return {
      messages,
      total: yield* readNumberFieldEffect(response, "total", "chatMessageList"),
    }
  })
}

function parseChatAttachmentEffect(
  value: unknown
): Effect.Effect<ChatAttachmentJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const attachment = yield* decodeRecordEffect(value, "attachChatResource response")

    return {
      chatId: yield* readStringFieldEffect(attachment, "chatId", "chatAttachment"),
      chatMessageId: yield* readStringFieldEffect(attachment, "chatMessageId", "chatAttachment"),
      id: yield* readStringFieldEffect(attachment, "id", "chatAttachment"),
      resourceId: yield* readStringFieldEffect(attachment, "resourceId", "chatAttachment"),
      resourceType: yield* readStringFieldEffect(attachment, "resourceType", "chatAttachment"),
    }
  })
}

function parseChatCitationEffect(
  value: unknown
): Effect.Effect<ChatCitationJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const citation = yield* decodeRecordEffect(value, "recordChatCitation response")

    return {
      chatId: yield* readStringFieldEffect(citation, "chatId", "chatCitation"),
      chatMessageId: yield* readStringFieldEffect(citation, "chatMessageId", "chatCitation"),
      id: yield* readStringFieldEffect(citation, "id", "chatCitation"),
      resourceId: yield* readStringFieldEffect(citation, "resourceId", "chatCitation"),
      resourceType: yield* readStringFieldEffect(citation, "resourceType", "chatCitation"),
    }
  })
}

function parseChatStreamResponseEffect(
  value: unknown,
  responseLabel: string
): Effect.Effect<ChatStreamJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const stream = yield* decodeRecordEffect(value, responseLabel)

    return yield* decodeChatStreamRecordEffect(stream)
  })
}

function decodeChatRecordEffect(
  record: JsonRecord
): Effect.Effect<ChatJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      id: yield* readStringFieldEffect(record, "id", "chat"),
      organizationId: yield* readStringFieldEffect(record, "organizationId", "chat"),
      ownerUserId: yield* readStringFieldEffect(record, "ownerUserId", "chat"),
      status: yield* readStringFieldEffect(record, "status", "chat"),
      title: yield* readStringFieldEffect(record, "title", "chat"),
      visibility: yield* readStringFieldEffect(record, "visibility", "chat"),
      workspaceId: yield* readNullableStringFieldEffect(record, "workspaceId", "chat"),
    }
  })
}

function decodeChatMessageRecordEffect(
  record: JsonRecord
): Effect.Effect<ChatMessageJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const parts = yield* readRecordArrayFieldEffect(record, "parts", "chatMessage")
    const partTypes = yield* Effect.all(
      parts.map((part) => readStringFieldEffect(part, "type", "chatMessage.part"))
    )

    return {
      agentRunId: yield* readNullableStringFieldEffect(record, "agentRunId", "chatMessage"),
      aiGenerationId: yield* readNullableStringFieldEffect(record, "aiGenerationId", "chatMessage"),
      chatId: yield* readStringFieldEffect(record, "chatId", "chatMessage"),
      id: yield* readStringFieldEffect(record, "id", "chatMessage"),
      organizationId: yield* readStringFieldEffect(record, "organizationId", "chatMessage"),
      partTypes,
      role: yield* readStringFieldEffect(record, "role", "chatMessage"),
      source: yield* readStringFieldEffect(record, "source", "chatMessage"),
    }
  })
}

function decodeChatStreamRecordEffect(
  record: JsonRecord
): Effect.Effect<ChatStreamJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      agentRunId: yield* readNullableStringFieldEffect(record, "agentRunId", "chatStream"),
      aiGenerationId: yield* readNullableStringFieldEffect(record, "aiGenerationId", "chatStream"),
      chatId: yield* readStringFieldEffect(record, "chatId", "chatStream"),
      id: yield* readStringFieldEffect(record, "id", "chatStream"),
      responseMessageId: yield* readNullableStringFieldEffect(
        record,
        "responseMessageId",
        "chatStream"
      ),
      status: yield* readStringFieldEffect(record, "status", "chatStream"),
    }
  })
}
