import { Effect } from "effect"

import type {
  AddConversationParticipantRequest,
  AttachConversationResourceRequest,
  CompleteConversationStreamRequest,
  CreateConversationRequest,
  FailConversationStreamRequest,
  JourneyApiClient,
  ListConversationsQuery,
  PostConversationMessageRequest,
  RecordConversationCitationRequest,
  StartConversationStreamRequest,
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

export type ConversationJourneyStep = {
  readonly id: string
  readonly organizationId: string
  readonly ownerUserId: string
  readonly status: string
  readonly title: string
  readonly visibility: string
  readonly workspaceId: string | null
}

export type ConversationListJourneyStep = {
  readonly conversations: ConversationJourneyStep[]
  readonly total: number
}

export type ConversationParticipantJourneyStep = {
  readonly conversationId: string
  readonly id: string
  readonly organizationId: string
  readonly participantType: string
  readonly userId: string | null
}

export type ConversationMessageJourneyStep = {
  readonly agentRunId: string | null
  readonly aiGenerationId: string | null
  readonly conversationId: string
  readonly id: string
  readonly organizationId: string
  readonly partTypes: string[]
  readonly role: string
  readonly source: string
}

export type ConversationMessageListJourneyStep = {
  readonly messages: ConversationMessageJourneyStep[]
  readonly total: number
}

export type ConversationAttachmentJourneyStep = {
  readonly conversationId: string
  readonly conversationMessageId: string
  readonly id: string
  readonly resourceId: string
  readonly resourceType: string
}

export type ConversationCitationJourneyStep = {
  readonly conversationId: string
  readonly conversationMessageId: string
  readonly id: string
  readonly resourceId: string
  readonly resourceType: string
}

export type ConversationStreamJourneyStep = {
  readonly agentRunId: string | null
  readonly aiGenerationId: string | null
  readonly conversationId: string
  readonly id: string
  readonly responseMessageId: string | null
  readonly status: string
}

export async function createConversationStep(
  api: JourneyApiClient,
  input: CreateConversationRequest
): Promise<ConversationJourneyStep> {
  const conversation = await api.createConversation(input)

  return Effect.runPromise(
    parseConversationResponseEffect(conversation, "createConversation response")
  )
}

export async function getConversationStep(
  api: JourneyApiClient,
  input: { readonly conversationId: string }
): Promise<ConversationJourneyStep> {
  const conversation = await api.getConversation(input)

  return Effect.runPromise(
    parseConversationResponseEffect(conversation, "getConversation response")
  )
}

export async function listConversationsStep(
  api: JourneyApiClient,
  query: ListConversationsQuery = {}
): Promise<ConversationListJourneyStep> {
  const response = await api.listConversations(query)

  return Effect.runPromise(parseConversationListEffect(response))
}

export async function archiveConversationStep(
  api: JourneyApiClient,
  input: { readonly conversationId: string }
): Promise<ConversationJourneyStep> {
  const conversation = await api.archiveConversation(input)

  return Effect.runPromise(
    parseConversationResponseEffect(conversation, "archiveConversation response")
  )
}

export async function addConversationParticipantStep(
  api: JourneyApiClient,
  input: {
    readonly conversationId: string
    readonly values: AddConversationParticipantRequest
  }
): Promise<ConversationParticipantJourneyStep> {
  const participant = await api.addConversationParticipant(
    { conversationId: input.conversationId },
    input.values
  )

  return Effect.runPromise(parseConversationParticipantEffect(participant))
}

export async function postConversationMessageStep(
  api: JourneyApiClient,
  input: {
    readonly conversationId: string
    readonly values: PostConversationMessageRequest
  }
): Promise<ConversationMessageJourneyStep> {
  const message = await api.postConversationMessage(
    { conversationId: input.conversationId },
    input.values
  )

  return Effect.runPromise(parseConversationMessageResponseEffect(message))
}

export async function listConversationMessagesStep(
  api: JourneyApiClient,
  input: { readonly conversationId: string }
): Promise<ConversationMessageListJourneyStep> {
  const response = await api.listConversationMessages(input)

  return Effect.runPromise(parseConversationMessageListEffect(response))
}

export async function attachConversationResourceStep(
  api: JourneyApiClient,
  input: {
    readonly conversationId: string
    readonly values: AttachConversationResourceRequest
  }
): Promise<ConversationAttachmentJourneyStep> {
  const attachment = await api.attachConversationResource(
    { conversationId: input.conversationId },
    input.values
  )

  return Effect.runPromise(parseConversationAttachmentEffect(attachment))
}

export async function recordConversationCitationStep(
  api: JourneyApiClient,
  input: {
    readonly conversationId: string
    readonly values: RecordConversationCitationRequest
  }
): Promise<ConversationCitationJourneyStep> {
  const citation = await api.recordConversationCitation(
    { conversationId: input.conversationId },
    input.values
  )

  return Effect.runPromise(parseConversationCitationEffect(citation))
}

export async function startConversationStreamStep(
  api: JourneyApiClient,
  input: {
    readonly conversationId: string
    readonly values: StartConversationStreamRequest
  }
): Promise<ConversationStreamJourneyStep> {
  const stream = await api.startConversationStream(
    { conversationId: input.conversationId },
    input.values
  )

  return Effect.runPromise(
    parseConversationStreamResponseEffect(stream, "startConversationStream response")
  )
}

export async function completeConversationStreamStep(
  api: JourneyApiClient,
  input: {
    readonly conversationId: string
    readonly streamId: string
    readonly values: CompleteConversationStreamRequest
  }
): Promise<ConversationStreamJourneyStep> {
  const stream = await api.completeConversationStream(
    {
      conversationId: input.conversationId,
      streamId: input.streamId,
    },
    input.values
  )

  return Effect.runPromise(
    parseConversationStreamResponseEffect(stream, "completeConversationStream response")
  )
}

export async function failConversationStreamStep(
  api: JourneyApiClient,
  input: {
    readonly conversationId: string
    readonly streamId: string
    readonly values: FailConversationStreamRequest
  }
): Promise<ConversationStreamJourneyStep> {
  const stream = await api.failConversationStream(
    {
      conversationId: input.conversationId,
      streamId: input.streamId,
    },
    input.values
  )

  return Effect.runPromise(
    parseConversationStreamResponseEffect(stream, "failConversationStream response")
  )
}

export async function cancelConversationStreamStep(
  api: JourneyApiClient,
  input: {
    readonly conversationId: string
    readonly streamId: string
  }
): Promise<ConversationStreamJourneyStep> {
  const stream = await api.cancelConversationStream(input)

  return Effect.runPromise(
    parseConversationStreamResponseEffect(stream, "cancelConversationStream response")
  )
}

function parseConversationResponseEffect(
  value: unknown,
  responseLabel: string
): Effect.Effect<ConversationJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const conversation = yield* decodeRecordEffect(value, responseLabel)

    return yield* decodeConversationRecordEffect(conversation)
  })
}

function parseConversationListEffect(
  value: unknown
): Effect.Effect<ConversationListJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "listConversations response")
    const conversationRecords = yield* readRecordArrayFieldEffect(
      response,
      "conversations",
      "conversationList"
    )
    const conversations = yield* Effect.all(conversationRecords.map(decodeConversationRecordEffect))

    return {
      conversations,
      total: yield* readNumberFieldEffect(response, "total", "conversationList"),
    }
  })
}

function parseConversationParticipantEffect(
  value: unknown
): Effect.Effect<ConversationParticipantJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const participant = yield* decodeRecordEffect(value, "addConversationParticipant response")

    return {
      conversationId: yield* readStringFieldEffect(
        participant,
        "conversationId",
        "conversationParticipant"
      ),
      id: yield* readStringFieldEffect(participant, "id", "conversationParticipant"),
      organizationId: yield* readStringFieldEffect(
        participant,
        "organizationId",
        "conversationParticipant"
      ),
      participantType: yield* readStringFieldEffect(
        participant,
        "participantType",
        "conversationParticipant"
      ),
      userId: yield* readNullableStringFieldEffect(
        participant,
        "userId",
        "conversationParticipant"
      ),
    }
  })
}

function parseConversationMessageResponseEffect(
  value: unknown
): Effect.Effect<ConversationMessageJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const message = yield* decodeRecordEffect(value, "postConversationMessage response")

    return yield* decodeConversationMessageRecordEffect(message)
  })
}

function parseConversationMessageListEffect(
  value: unknown
): Effect.Effect<ConversationMessageListJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "listConversationMessages response")
    const messageRecords = yield* readRecordArrayFieldEffect(
      response,
      "messages",
      "conversationMessageList"
    )
    const messages = yield* Effect.all(messageRecords.map(decodeConversationMessageRecordEffect))

    return {
      messages,
      total: yield* readNumberFieldEffect(response, "total", "conversationMessageList"),
    }
  })
}

function parseConversationAttachmentEffect(
  value: unknown
): Effect.Effect<ConversationAttachmentJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const attachment = yield* decodeRecordEffect(value, "attachConversationResource response")

    return {
      conversationId: yield* readStringFieldEffect(
        attachment,
        "conversationId",
        "conversationAttachment"
      ),
      conversationMessageId: yield* readStringFieldEffect(
        attachment,
        "conversationMessageId",
        "conversationAttachment"
      ),
      id: yield* readStringFieldEffect(attachment, "id", "conversationAttachment"),
      resourceId: yield* readStringFieldEffect(attachment, "resourceId", "conversationAttachment"),
      resourceType: yield* readStringFieldEffect(
        attachment,
        "resourceType",
        "conversationAttachment"
      ),
    }
  })
}

function parseConversationCitationEffect(
  value: unknown
): Effect.Effect<ConversationCitationJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const citation = yield* decodeRecordEffect(value, "recordConversationCitation response")

    return {
      conversationId: yield* readStringFieldEffect(
        citation,
        "conversationId",
        "conversationCitation"
      ),
      conversationMessageId: yield* readStringFieldEffect(
        citation,
        "conversationMessageId",
        "conversationCitation"
      ),
      id: yield* readStringFieldEffect(citation, "id", "conversationCitation"),
      resourceId: yield* readStringFieldEffect(citation, "resourceId", "conversationCitation"),
      resourceType: yield* readStringFieldEffect(citation, "resourceType", "conversationCitation"),
    }
  })
}

function parseConversationStreamResponseEffect(
  value: unknown,
  responseLabel: string
): Effect.Effect<ConversationStreamJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const stream = yield* decodeRecordEffect(value, responseLabel)

    return yield* decodeConversationStreamRecordEffect(stream)
  })
}

function decodeConversationRecordEffect(
  record: JsonRecord
): Effect.Effect<ConversationJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      id: yield* readStringFieldEffect(record, "id", "conversation"),
      organizationId: yield* readStringFieldEffect(record, "organizationId", "conversation"),
      ownerUserId: yield* readStringFieldEffect(record, "ownerUserId", "conversation"),
      status: yield* readStringFieldEffect(record, "status", "conversation"),
      title: yield* readStringFieldEffect(record, "title", "conversation"),
      visibility: yield* readStringFieldEffect(record, "visibility", "conversation"),
      workspaceId: yield* readNullableStringFieldEffect(record, "workspaceId", "conversation"),
    }
  })
}

function decodeConversationMessageRecordEffect(
  record: JsonRecord
): Effect.Effect<ConversationMessageJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const parts = yield* readRecordArrayFieldEffect(record, "parts", "conversationMessage")
    const partTypes = yield* Effect.all(
      parts.map((part) => readStringFieldEffect(part, "type", "conversationMessage.part"))
    )

    return {
      agentRunId: yield* readNullableStringFieldEffect(record, "agentRunId", "conversationMessage"),
      aiGenerationId: yield* readNullableStringFieldEffect(
        record,
        "aiGenerationId",
        "conversationMessage"
      ),
      conversationId: yield* readStringFieldEffect(record, "conversationId", "conversationMessage"),
      id: yield* readStringFieldEffect(record, "id", "conversationMessage"),
      organizationId: yield* readStringFieldEffect(record, "organizationId", "conversationMessage"),
      partTypes,
      role: yield* readStringFieldEffect(record, "role", "conversationMessage"),
      source: yield* readStringFieldEffect(record, "source", "conversationMessage"),
    }
  })
}

function decodeConversationStreamRecordEffect(
  record: JsonRecord
): Effect.Effect<ConversationStreamJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      agentRunId: yield* readNullableStringFieldEffect(record, "agentRunId", "conversationStream"),
      aiGenerationId: yield* readNullableStringFieldEffect(
        record,
        "aiGenerationId",
        "conversationStream"
      ),
      conversationId: yield* readStringFieldEffect(record, "conversationId", "conversationStream"),
      id: yield* readStringFieldEffect(record, "id", "conversationStream"),
      responseMessageId: yield* readNullableStringFieldEffect(
        record,
        "responseMessageId",
        "conversationStream"
      ),
      status: yield* readStringFieldEffect(record, "status", "conversationStream"),
    }
  })
}
