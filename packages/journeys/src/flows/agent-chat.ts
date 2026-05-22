import { Effect } from "effect"

import type { JourneyError } from "../errors.js"
import type { OrganizationAdminWorkspaceJourney } from "../scenario.js"
import {
  addChatParticipantStep,
  completeAgentRunStep,
  completeChatStreamStep,
  createAgentProfileStep,
  createChatStep,
  listChatMessagesStep,
  postChatMessageStep,
  startAgentRunStep,
  startChatStreamStep,
  type AgentProfileJourneyStep,
  type AgentRunJourneyStep,
  type ChatJourneyStep,
  type ChatMessageJourneyStep,
  type ChatMessageListJourneyStep,
  type ChatParticipantJourneyStep,
  type ChatStreamJourneyStep,
} from "../steps/index.js"
import { runJourneyStepEffect } from "./effect.js"

export type CreateAgentLinkedChatFlowInput = {
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export type CreateAgentLinkedChatFlowResult = {
  readonly agentParticipant: ChatParticipantJourneyStep
  readonly assistantMessage: ChatMessageJourneyStep
  readonly chat: ChatJourneyStep
  readonly completedRun: AgentRunJourneyStep
  readonly completedStream: ChatStreamJourneyStep
  readonly profile: AgentProfileJourneyStep
  readonly startedRun: AgentRunJourneyStep
  readonly stream: ChatStreamJourneyStep
  readonly transcript: ChatMessageListJourneyStep
  readonly userMessage: ChatMessageJourneyStep
}

export type CreateAgentLinkedChatFlow = (
  input: CreateAgentLinkedChatFlowInput
) => Effect.Effect<CreateAgentLinkedChatFlowResult, JourneyError>

export const createAgentLinkedChatFlow: CreateAgentLinkedChatFlow = Effect.fn(
  "journeys.flows.createAgentLinkedChat"
)(function* (input: CreateAgentLinkedChatFlowInput) {
  const { scenario } = input
  const profile = yield* runJourneyStepEffect("create chat agent profile", () =>
    createAgentProfileStep(scenario.api, {
      defaultModelProfile: "fast",
      description: "Replies to journey chat prompts.",
      name: "Journey Chat Agent",
      slug: `journey-chat-agent-${scenario.organizationId.slice(-8)}`,
    })
  )
  const chat = yield* runJourneyStepEffect("create agent-linked chat", () =>
    createChatStep(scenario.api, {
      ownerUserId: scenario.userId,
      title: "Journey agent-linked chat",
      visibility: "organization",
      workspaceId: scenario.workspaceId,
    })
  )
  const agentParticipant = yield* runJourneyStepEffect("add agent chat participant", () =>
    addChatParticipantStep(scenario.api, {
      chatId: chat.id,
      values: {
        agentProfileId: profile.id,
        displayName: "Journey Chat Agent",
        participantType: "agent",
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const userMessage = yield* runJourneyStepEffect("post agent trigger message", () =>
    postChatMessageStep(scenario.api, {
      chatId: chat.id,
      values: {
        parts: [
          {
            text: "Draft a short status update.",
            type: "text",
          },
        ],
        role: "user",
        source: "human",
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const startedRun = yield* runJourneyStepEffect("start chat-origin agent run", () =>
    startAgentRunStep(scenario.api, {
      agentProfileId: profile.id,
      allowedToolIds: [],
      chatId: chat.id,
      objective: "Answer the user's chat prompt.",
      origin: "chat",
      permissions: ["chat:write"],
      triggerMessageId: userMessage.id,
      workspaceId: scenario.workspaceId,
    })
  )
  const stream = yield* runJourneyStepEffect("start agent-linked chat stream", () =>
    startChatStreamStep(scenario.api, {
      chatId: chat.id,
      values: {
        agentRunId: startedRun.id,
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const assistantMessage = yield* runJourneyStepEffect("post agent-linked assistant message", () =>
    postChatMessageStep(scenario.api, {
      chatId: chat.id,
      values: {
        agentRunId: startedRun.id,
        metadata: {
          journey: "agent-linked-chat",
        },
        parts: [
          {
            text: "The workspace is ready for review.",
            type: "text",
          },
        ],
        role: "assistant",
        source: "agent",
        workspaceId: scenario.workspaceId,
      },
    })
  )
  const completedStream = yield* runJourneyStepEffect("complete agent-linked chat stream", () =>
    completeChatStreamStep(scenario.api, {
      chatId: chat.id,
      streamId: stream.id,
      values: {
        responseMessageId: assistantMessage.id,
      },
    })
  )
  const completedRun = yield* runJourneyStepEffect("complete chat-origin agent run", () =>
    completeAgentRunStep(scenario.api, {
      agentRunId: startedRun.id,
    })
  )
  const transcript = yield* runJourneyStepEffect("list agent-linked chat messages", () =>
    listChatMessagesStep(scenario.api, {
      chatId: chat.id,
    })
  )

  return {
    agentParticipant,
    assistantMessage,
    chat,
    completedRun,
    completedStream,
    profile,
    startedRun,
    stream,
    transcript,
    userMessage,
  }
})
