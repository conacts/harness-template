import { createAuditService, type AuditEventRecord, type AuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { Effect } from "effect"

import type {
  ChatMessageRecord,
  ChatParticipantRecord,
  ChatRecord,
  ChatStreamRecord,
  ChatTranscript,
} from "../../chat.js"
import { createChatService } from "../../service/index.js"
import type { ChatOrganizationContext, ChatService } from "../../service/index.js"
import { createMemoryChatRepository, type MemoryChatRepository } from "../repository.js"

export type CreatePrivateChatTranscriptScenarioOptions = {
  readonly agentProfileId?: string
  readonly agentRunId?: string
  readonly organizationId?: string
  readonly ownerUserId?: string
  readonly workspaceId?: string | null
}

export type PrivateChatTranscriptScenario = {
  readonly agentParticipant: ChatParticipantRecord
  readonly assistantMessage: ChatMessageRecord
  readonly auditEvents: readonly AuditEventRecord[]
  readonly auditService: AuditService
  readonly chat: ChatRecord
  readonly completedStream: ChatStreamRecord
  readonly context: ChatOrganizationContext
  readonly repository: MemoryChatRepository
  readonly service: ChatService
  readonly stream: ChatStreamRecord
  readonly transcript: ChatTranscript
  readonly userMessage: ChatMessageRecord
  readonly userParticipant: ChatParticipantRecord
}

export const createPrivateChatTranscriptScenarioEffect = Effect.fn(
  "chat.testing.scenarios.createPrivateTranscript"
)(function* (options: CreatePrivateChatTranscriptScenarioOptions = {}) {
  const organizationId = options.organizationId ?? "org_chat_scenario"
  const workspaceId = options.workspaceId ?? "workspace_chat_scenario"
  const ownerUserId = options.ownerUserId ?? "user_chat_scenario"
  const agentProfileId = options.agentProfileId ?? "agent_profile_chat_scenario"
  const agentRunId = options.agentRunId ?? "agent_run_chat_scenario"
  const auditRepository = createMemoryAuditEventRepository()
  const auditService = createAuditService({
    createId: createSequentialIdFactory("audit_chat_scenario"),
    getRepository: () => auditRepository,
    now: () => new Date("2026-01-01T00:00:00.000Z"),
  })
  const repository = createMemoryChatRepository()
  const service = createChatService({
    audit: auditService,
    createChatId: () => "chat_chat_scenario",
    createMessageId: createSequentialIdFactory("chatmsg_chat_scenario"),
    createParticipantId: createSequentialIdFactory("chatpart_chat_scenario"),
    createStreamId: () => "chatstream_chat_scenario",
    getRepository: () => repository,
    now: () => new Date("2026-01-01T00:00:00.000Z"),
  })
  const context = {
    actor: {
      id: ownerUserId,
      type: "user",
    },
    context: {
      correlationId: "corr_chat_scenario",
      requestId: "req_chat_scenario",
    },
    organizationId,
    workspaceId,
  } satisfies ChatOrganizationContext
  const chat = yield* service.createChatEffect(context, {
    ownerUserId,
    title: "Scenario Chat",
    visibility: "private",
    workspaceId,
  })
  const userParticipant = yield* service.addChatParticipantEffect(context, {
    chatId: chat.id,
    participantType: "user",
    userId: ownerUserId,
    workspaceId,
  })
  const agentParticipant = yield* service.addChatParticipantEffect(context, {
    agentProfileId,
    chatId: chat.id,
    displayName: "Scenario Agent",
    participantType: "agent",
    workspaceId,
  })
  const userMessage = yield* service.postChatMessageEffect(context, {
    chatId: chat.id,
    parts: [
      {
        text: "Create an evidence packet.",
        type: "text",
      },
    ],
    role: "user",
    source: "human",
    workspaceId,
  })
  const stream = yield* service.startChatStreamEffect(context, {
    agentRunId,
    chatId: chat.id,
    workspaceId,
  })
  const assistantMessage = yield* service.postChatMessageEffect(context, {
    agentRunId,
    chatId: chat.id,
    parts: [
      {
        text: "I created the evidence packet.",
        type: "text",
      },
    ],
    role: "assistant",
    source: "agent",
    workspaceId,
  })
  const completedStream = yield* service.completeChatStreamEffect(context, {
    chatId: chat.id,
    responseMessageId: assistantMessage.id,
    streamId: stream.id,
  })
  const transcript = yield* service.getChatTranscriptEffect(context, {
    chatId: chat.id,
  })
  const auditEvents = yield* auditService.listAuditEventsEffect({
    limit: 50,
    organizationId,
  })

  return {
    agentParticipant,
    assistantMessage,
    auditEvents,
    auditService,
    chat,
    completedStream,
    context,
    repository,
    service,
    stream,
    transcript,
    userMessage,
    userParticipant,
  } satisfies PrivateChatTranscriptScenario
})

function createSequentialIdFactory(prefix: string): () => string {
  let sequence = 0

  return () => `${prefix}_${++sequence}`
}
