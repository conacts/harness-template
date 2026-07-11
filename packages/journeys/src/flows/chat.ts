import { Effect } from "effect"

import type { JourneyError } from "../errors.js"
import type { OrganizationAdminWorkspaceJourney } from "../scenario.js"
import {
  addChatParticipantStep,
  attachChatResourceStep,
  cancelChatStreamStep,
  completeChatStreamStep,
  createChatStep,
  createDocumentStep,
  failChatStreamStep,
  generateAiTextStep,
  getChatStep,
  listChatMessagesStep,
  listChatsStep,
  postChatMessageStep,
  recordChatCitationStep,
  startChatStreamStep,
  type AiTextGenerationJourneyStep,
  type ChatAttachmentJourneyStep,
  type ChatCitationJourneyStep,
  type ChatJourneyStep,
  type ChatListJourneyStep,
  type ChatMessageJourneyStep,
  type ChatMessageListJourneyStep,
  type ChatParticipantJourneyStep,
  type ChatStreamJourneyStep,
} from "../steps/index.js"
import { runJourneyStepEffect } from "./effect.js"

export type CreateChatTranscriptFlowInput = {
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export type CreateChatTranscriptFlowResult = {
  readonly aiGeneration: AiTextGenerationJourneyStep
  readonly assistantMessage: ChatMessageJourneyStep
  readonly attachment: ChatAttachmentJourneyStep
  readonly canceledStream: ChatStreamJourneyStep
  readonly citation: ChatCitationJourneyStep
  readonly completedStream: ChatStreamJourneyStep
  readonly chat: ChatJourneyStep
  readonly failedStream: ChatStreamJourneyStep
  readonly fetched: ChatJourneyStep
  readonly listedActive: ChatListJourneyStep
  readonly participant: ChatParticipantJourneyStep
  readonly streamToComplete: ChatStreamJourneyStep
  readonly transcript: ChatMessageListJourneyStep
  readonly userMessage: ChatMessageJourneyStep
}

export type CreateChatTranscriptFlow = (
  input: CreateChatTranscriptFlowInput
) => Effect.Effect<CreateChatTranscriptFlowResult, JourneyError>

export const createChatTranscriptFlow: CreateChatTranscriptFlow = Effect.fn(
  "journeys.flows.createChatTranscript"
)(function* (input: CreateChatTranscriptFlowInput) {
  const { scenario } = input
  const chat = yield* runJourneyStepEffect("create chat", () =>
    createChatStep(scenario.api, {
      ownerUserId: scenario.userId,
      title: "Journey evidence chat",
      visibility: "organization",
      workspaceId: scenario.workspaceId,
    })
  )
  const listedActive = yield* runJourneyStepEffect("list active chats", () =>
    listChatsStep(scenario.api, {
      ownerUserId: scenario.userId,
      status: "active",
      workspaceId: scenario.workspaceId,
    })
  )
  const fetched = yield* runJourneyStepEffect("get chat", () =>
    getChatStep(scenario.api, {
      chatId: chat.id,
    })
  )
  const participant = yield* runJourneyStepEffect("add chat participant", () =>
    addChatParticipantStep(scenario.api, {
      chatId: chat.id,
      values: {
        displayName: "Journey reviewer",
        participantType: "user",
        userId: scenario.userId,
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const userMessage = yield* runJourneyStepEffect("post user chat message", () =>
    postChatMessageStep(scenario.api, {
      chatId: chat.id,
      values: {
        metadata: {
          channel: "journey",
        },
        parts: [
          {
            text: "Summarize the uploaded evidence.",
            type: "text",
          },
        ],
        role: "user",
        source: "human",
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const document = yield* runJourneyStepEffect("create chat attachment document", () =>
    createDocumentStep(scenario.api, {
      organizationId: scenario.organizationId,
      title: "Journey evidence packet",
    })
  )
  const attachment = yield* runJourneyStepEffect("attach chat resource", () =>
    attachChatResourceStep(scenario.api, {
      chatId: chat.id,
      values: {
        chatMessageId: userMessage.id,
        label: "Evidence packet",
        metadata: {
          source: "journey-fixture",
        },
        resourceId: document.id,
        resourceType: "document",
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const aiGeneration = yield* runJourneyStepEffect("generate AI text", () =>
    generateAiTextStep(scenario.api, {
      organizationId: scenario.organizationId,
      prompt: "Summarize the uploaded evidence in one sentence.",
      workspaceId: scenario.workspaceId,
    })
  )
  const streamToComplete = yield* runJourneyStepEffect("start chat stream", () =>
    startChatStreamStep(scenario.api, {
      chatId: chat.id,
      values: {
        aiGenerationId: aiGeneration.generationId,
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const assistantMessage = yield* runJourneyStepEffect("post assistant chat message", () =>
    postChatMessageStep(scenario.api, {
      chatId: chat.id,
      values: {
        aiGenerationId: aiGeneration.generationId,
        metadata: {
          mode: "fake",
        },
        parts: [
          {
            text: aiGeneration.text,
            type: "text",
          },
        ],
        role: "assistant",
        source: "ai",
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const citation = yield* runJourneyStepEffect("record chat citation", () =>
    recordChatCitationStep(scenario.api, {
      chatId: chat.id,
      values: {
        chatMessageId: assistantMessage.id,
        metadata: {
          confidence: "high",
        },
        partIndex: 0,
        quoteHash: "sha256:journey-chat-citation",
        resourceId: attachment.resourceId,
        resourceType: attachment.resourceType,
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const completedStream = yield* runJourneyStepEffect("complete chat stream", () =>
    completeChatStreamStep(scenario.api, {
      chatId: chat.id,
      streamId: streamToComplete.id,
      values: {
        responseMessageId: assistantMessage.id,
      },
    })
  )
  const streamToFail = yield* runJourneyStepEffect("start failing chat stream", () =>
    startChatStreamStep(scenario.api, {
      chatId: chat.id,
      values: {
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const failedStream = yield* runJourneyStepEffect("fail chat stream", () =>
    failChatStreamStep(scenario.api, {
      chatId: chat.id,
      streamId: streamToFail.id,
      values: {
        errorCode: "journey_error",
        errorMessage: "Journey simulated provider failure.",
      },
    })
  )
  const streamToCancel = yield* runJourneyStepEffect("start cancelable chat stream", () =>
    startChatStreamStep(scenario.api, {
      chatId: chat.id,
      values: {
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const canceledStream = yield* runJourneyStepEffect("cancel chat stream", () =>
    cancelChatStreamStep(scenario.api, {
      chatId: chat.id,
      streamId: streamToCancel.id,
    })
  )
  const transcript = yield* runJourneyStepEffect("list chat messages", () =>
    listChatMessagesStep(scenario.api, {
      chatId: chat.id,
    })
  )

  return {
    aiGeneration,
    assistantMessage,
    attachment,
    canceledStream,
    citation,
    completedStream,
    chat,
    failedStream,
    fetched,
    listedActive,
    participant,
    streamToComplete,
    transcript,
    userMessage,
  }
})
