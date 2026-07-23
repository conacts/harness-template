import { createAgentsService } from "@repo/agents"
import { createAiGenerationReader } from "@repo/ai"
import { createChatExecutionLinkValidator, createChatService } from "@repo/chat"

import {
  addParticipantEffect,
  archiveChatEffect,
  attachResourceEffect,
  cancelStreamEffect,
  completeStreamEffect,
  createChatEffect,
  failStreamEffect,
  getChatEffect,
  listChatsEffect,
  listMessagesEffect,
  postMessageEffect,
  recordCitationEffect,
  startStreamEffect,
} from "./service/operations.js"
import type { ChatsApiService, CreateChatsApiServiceOptions } from "./service/types.js"

export type {
  ChatsApiService,
  ChatsApiServiceEffect,
  CreateChatsApiServiceOptions,
} from "./service/types.js"

export function createChatsApiService(options: CreateChatsApiServiceOptions = {}): ChatsApiService {
  const agentRuns = createAgentsService()
  const chatService =
    options.chat ??
    createChatService({
      executionLinks: createChatExecutionLinkValidator({
        agentRuns: {
          getAgentRunTargetEffect: (input) =>
            agentRuns.getAgentResourceLinkTargetEffect({
              organizationId: input.organizationId,
              resourceId: input.agentRunId,
              resourceType: "agent_run",
            }),
        },
        aiGenerations: createAiGenerationReader(),
      }),
    })

  return {
    addParticipantEffect: (actor, input) => addParticipantEffect(chatService, actor, input),
    archiveChatEffect: (actor, input) => archiveChatEffect(chatService, actor, input),
    attachResourceEffect: (actor, input) => attachResourceEffect(chatService, actor, input),
    cancelStreamEffect: (actor, input) => cancelStreamEffect(chatService, actor, input),
    completeStreamEffect: (actor, input) => completeStreamEffect(chatService, actor, input),
    createChatEffect: (actor, input) => createChatEffect(chatService, actor, input),
    failStreamEffect: (actor, input) => failStreamEffect(chatService, actor, input),
    getChatEffect: (actor, input) => getChatEffect(chatService, actor, input),
    listChatsEffect: (actor, input) => listChatsEffect(chatService, actor, input),
    listMessagesEffect: (actor, input) => listMessagesEffect(chatService, actor, input),
    postMessageEffect: (actor, input) => postMessageEffect(chatService, actor, input),
    recordCitationEffect: (actor, input) => recordCitationEffect(chatService, actor, input),
    startStreamEffect: (actor, input) => startStreamEffect(chatService, actor, input),
  }
}
