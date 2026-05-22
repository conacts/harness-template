import { Effect } from "effect"

import type { JourneyError } from "../errors.js"
import type { OrganizationAdminWorkspaceJourney } from "../scenario.js"
import {
  addConversationParticipantStep,
  attachConversationResourceStep,
  cancelConversationStreamStep,
  completeConversationStreamStep,
  createConversationStep,
  failConversationStreamStep,
  generateAiTextStep,
  getConversationStep,
  listConversationMessagesStep,
  listConversationsStep,
  postConversationMessageStep,
  recordConversationCitationStep,
  startConversationStreamStep,
  type AiTextGenerationJourneyStep,
  type ConversationAttachmentJourneyStep,
  type ConversationCitationJourneyStep,
  type ConversationJourneyStep,
  type ConversationListJourneyStep,
  type ConversationMessageJourneyStep,
  type ConversationMessageListJourneyStep,
  type ConversationParticipantJourneyStep,
  type ConversationStreamJourneyStep,
} from "../steps/index.js"
import { runJourneyStepEffect } from "./effect.js"

export type CreateChatTranscriptFlowInput = {
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export type CreateChatTranscriptFlowResult = {
  readonly aiGeneration: AiTextGenerationJourneyStep
  readonly assistantMessage: ConversationMessageJourneyStep
  readonly attachment: ConversationAttachmentJourneyStep
  readonly canceledStream: ConversationStreamJourneyStep
  readonly citation: ConversationCitationJourneyStep
  readonly completedStream: ConversationStreamJourneyStep
  readonly conversation: ConversationJourneyStep
  readonly failedStream: ConversationStreamJourneyStep
  readonly fetched: ConversationJourneyStep
  readonly listedActive: ConversationListJourneyStep
  readonly participant: ConversationParticipantJourneyStep
  readonly streamToComplete: ConversationStreamJourneyStep
  readonly transcript: ConversationMessageListJourneyStep
  readonly userMessage: ConversationMessageJourneyStep
}

export type CreateChatTranscriptFlow = (
  input: CreateChatTranscriptFlowInput
) => Effect.Effect<CreateChatTranscriptFlowResult, JourneyError>

export const createChatTranscriptFlow: CreateChatTranscriptFlow = Effect.fn(
  "journeys.flows.createChatTranscript"
)(function* (input: CreateChatTranscriptFlowInput) {
  const { scenario } = input
  const conversation = yield* runJourneyStepEffect("create conversation", () =>
    createConversationStep(scenario.api, {
      ownerUserId: scenario.userId,
      title: "Journey evidence chat",
      visibility: "organization",
      workspaceId: scenario.workspaceId,
    })
  )
  const listedActive = yield* runJourneyStepEffect("list active conversations", () =>
    listConversationsStep(scenario.api, {
      ownerUserId: scenario.userId,
      status: "active",
      workspaceId: scenario.workspaceId,
    })
  )
  const fetched = yield* runJourneyStepEffect("get conversation", () =>
    getConversationStep(scenario.api, {
      conversationId: conversation.id,
    })
  )
  const participant = yield* runJourneyStepEffect("add conversation participant", () =>
    addConversationParticipantStep(scenario.api, {
      conversationId: conversation.id,
      values: {
        displayName: "Journey reviewer",
        participantType: "user",
        userId: scenario.userId,
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const userMessage = yield* runJourneyStepEffect("post user conversation message", () =>
    postConversationMessageStep(scenario.api, {
      conversationId: conversation.id,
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
  const attachment = yield* runJourneyStepEffect("attach conversation resource", () =>
    attachConversationResourceStep(scenario.api, {
      conversationId: conversation.id,
      values: {
        conversationMessageId: userMessage.id,
        label: "Evidence packet",
        metadata: {
          source: "journey-fixture",
        },
        resourceId: "journey_document_1",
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
  const streamToComplete = yield* runJourneyStepEffect("start conversation stream", () =>
    startConversationStreamStep(scenario.api, {
      conversationId: conversation.id,
      values: {
        aiGenerationId: aiGeneration.generationId,
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const assistantMessage = yield* runJourneyStepEffect("post assistant conversation message", () =>
    postConversationMessageStep(scenario.api, {
      conversationId: conversation.id,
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
  const citation = yield* runJourneyStepEffect("record conversation citation", () =>
    recordConversationCitationStep(scenario.api, {
      conversationId: conversation.id,
      values: {
        conversationMessageId: assistantMessage.id,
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
  const completedStream = yield* runJourneyStepEffect("complete conversation stream", () =>
    completeConversationStreamStep(scenario.api, {
      conversationId: conversation.id,
      streamId: streamToComplete.id,
      values: {
        responseMessageId: assistantMessage.id,
      },
    })
  )
  const streamToFail = yield* runJourneyStepEffect("start failing conversation stream", () =>
    startConversationStreamStep(scenario.api, {
      conversationId: conversation.id,
      values: {
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const failedStream = yield* runJourneyStepEffect("fail conversation stream", () =>
    failConversationStreamStep(scenario.api, {
      conversationId: conversation.id,
      streamId: streamToFail.id,
      values: {
        errorCode: "journey_error",
        errorMessage: "Journey simulated provider failure.",
      },
    })
  )
  const streamToCancel = yield* runJourneyStepEffect("start cancelable conversation stream", () =>
    startConversationStreamStep(scenario.api, {
      conversationId: conversation.id,
      values: {
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const canceledStream = yield* runJourneyStepEffect("cancel conversation stream", () =>
    cancelConversationStreamStep(scenario.api, {
      conversationId: conversation.id,
      streamId: streamToCancel.id,
    })
  )
  const transcript = yield* runJourneyStepEffect("list conversation messages", () =>
    listConversationMessagesStep(scenario.api, {
      conversationId: conversation.id,
    })
  )

  return {
    aiGeneration,
    assistantMessage,
    attachment,
    canceledStream,
    citation,
    completedStream,
    conversation,
    failedStream,
    fetched,
    listedActive,
    participant,
    streamToComplete,
    transcript,
    userMessage,
  }
})
