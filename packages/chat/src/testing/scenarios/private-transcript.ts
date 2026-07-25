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
import type { ChatScenarioCleanupHint, ChatScenarioResourceReference } from "../types.js"
import { chatTestDate } from "../types.js"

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
  readonly cleanupHints: readonly ChatScenarioCleanupHint[]
  readonly completedStream: ChatStreamRecord
  readonly context: ChatOrganizationContext
  readonly organizationId: string
  readonly ownerUserId: string
  readonly repository: MemoryChatRepository
  readonly resources: readonly ChatScenarioResourceReference[]
  readonly service: ChatService
  readonly stream: ChatStreamRecord
  readonly transcript: ChatTranscript
  readonly userMessage: ChatMessageRecord
  readonly userParticipant: ChatParticipantRecord
  readonly workspaceId: string | null
}

export const createPrivateChatTranscriptScenarioEffect = Effect.fn(
  "chat.testing.scenarios.createPrivateTranscript"
)(function* (options: CreatePrivateChatTranscriptScenarioOptions = {}) {
  const organizationId = options.organizationId ?? "org_chat_scenario"
  const workspaceId =
    options.workspaceId === undefined ? "workspace_chat_scenario" : options.workspaceId
  const ownerUserId = options.ownerUserId ?? "user_chat_scenario"
  const agentProfileId = options.agentProfileId ?? "agent_profile_chat_scenario"
  const agentRunId = options.agentRunId ?? "agent_run_chat_scenario"
  const auditRepository = createMemoryAuditEventRepository()
  const auditService = createAuditService({
    createId: createSequentialIdFactory("audit_chat_scenario"),
    getRepository: () => auditRepository,
    now: () => chatTestDate,
  })
  const repository = createMemoryChatRepository()
  const service = createChatService({
    audit: auditService,
    createChatId: () => "chat_chat_scenario",
    createMessageId: createSequentialIdFactory("chatmsg_chat_scenario"),
    createParticipantId: createSequentialIdFactory("chatpart_chat_scenario"),
    createStreamId: () => "chatstream_chat_scenario",
    executionLinks: {
      validateEffect: () => Effect.void,
    },
    getRepository: () => repository,
    now: () => chatTestDate,
    persistenceMode: "direct",
  })
  const context = {
    actor: {
      id: ownerUserId,
      type: "user",
    },
    authorization: {
      actor: {
        organizationId,
        type: "user",
        userId: ownerUserId,
      },
      permissionGrants: [
        { permissions: ["create", "read"], resource: "chat" },
        { permissions: ["create"], resource: "chat_message" },
        { permissions: ["read"], resource: "chat_message" },
        { permissions: ["create"], resource: "chat_message_citation" },
        { permissions: ["create"], resource: "chat_participant" },
        { permissions: ["create", "update"], resource: "chat_stream" },
      ],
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
    cleanupHints: createPrivateChatTranscriptCleanupHints({
      agentParticipant,
      assistantMessage,
      chat,
      completedStream,
      userMessage,
      userParticipant,
    }),
    completedStream,
    context,
    organizationId,
    ownerUserId,
    repository,
    resources: createPrivateChatTranscriptResources({
      agentParticipant,
      assistantMessage,
      chat,
      completedStream,
      userMessage,
      userParticipant,
    }),
    service,
    stream,
    transcript,
    userMessage,
    userParticipant,
    workspaceId,
  } satisfies PrivateChatTranscriptScenario
})

function createPrivateChatTranscriptResources(input: {
  readonly agentParticipant: ChatParticipantRecord
  readonly assistantMessage: ChatMessageRecord
  readonly chat: ChatRecord
  readonly completedStream: ChatStreamRecord
  readonly userMessage: ChatMessageRecord
  readonly userParticipant: ChatParticipantRecord
}): readonly ChatScenarioResourceReference[] {
  return [
    scenarioResource("chat", input.chat.id, input.chat.title),
    scenarioResource("chat_participant", input.userParticipant.id),
    scenarioResource("chat_participant", input.agentParticipant.id),
    scenarioResource("chat_message", input.userMessage.id),
    scenarioResource("chat_message", input.assistantMessage.id),
    scenarioResource("chat_stream", input.completedStream.id),
  ]
}

function createPrivateChatTranscriptCleanupHints(input: {
  readonly agentParticipant: ChatParticipantRecord
  readonly assistantMessage: ChatMessageRecord
  readonly chat: ChatRecord
  readonly completedStream: ChatStreamRecord
  readonly userMessage: ChatMessageRecord
  readonly userParticipant: ChatParticipantRecord
}): readonly ChatScenarioCleanupHint[] {
  return [
    scenarioCleanupHint(10, "delete", "chat_stream", input.completedStream.id),
    scenarioCleanupHint(20, "delete", "chat_message", input.assistantMessage.id),
    scenarioCleanupHint(30, "delete", "chat_message", input.userMessage.id),
    scenarioCleanupHint(40, "delete", "chat_participant", input.agentParticipant.id),
    scenarioCleanupHint(50, "delete", "chat_participant", input.userParticipant.id),
    scenarioCleanupHint(60, "delete", "chat", input.chat.id),
  ]
}

function scenarioResource(
  resourceType: string,
  resourceId: string,
  label?: string | null
): ChatScenarioResourceReference {
  return {
    label: label ?? null,
    resourceId,
    resourceType,
  }
}

function scenarioCleanupHint(
  order: number,
  operation: ChatScenarioCleanupHint["operation"],
  resourceType: string,
  resourceId: string
): ChatScenarioCleanupHint {
  return {
    operation,
    order,
    resourceId,
    resourceType,
  }
}

function createSequentialIdFactory(prefix: string): () => string {
  let sequence = 0

  return () => `${prefix}_${++sequence}`
}
