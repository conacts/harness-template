import type { AuditActor, AuditContext, AuditService } from "@repo/audit"
import { Effect } from "effect"

import {
  chatMessageResourceType,
  chatResourceType,
  type ChatActor,
  type ChatMessageCitationRecord,
  type ChatMessageRecord,
  type ChatParticipantRecord,
  type ChatRecord,
  type ChatStreamRecord,
} from "../chat.js"
import { ChatAuditRecordError } from "../errors.js"
import { chatAuditActions } from "./actions.js"

export type ChatAuditContext = {
  readonly context?: AuditContext
}

export function recordChatCreatedAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly actor: ChatActor
    readonly chat: ChatRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: chatAuditActions.chatCreated,
      actor: resolveChatAuditActor(input.actor),
      context: input.context,
      metadata: createChatMetadata(input.chat),
      occurredAt: input.chat.createdAt,
      organizationId: input.chat.organizationId,
      outcome: "success",
      resource: {
        id: input.chat.id,
        type: chatResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function recordChatArchivedAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly actor: ChatActor
    readonly chat: ChatRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: chatAuditActions.chatArchived,
      actor: resolveChatAuditActor(input.actor),
      context: input.context,
      metadata: createChatMetadata(input.chat),
      occurredAt: input.chat.archivedAt ?? input.chat.updatedAt,
      organizationId: input.chat.organizationId,
      outcome: "success",
      resource: {
        id: input.chat.id,
        type: chatResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function recordParticipantAddedAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly actor: ChatActor
    readonly participant: ChatParticipantRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: chatAuditActions.participantAdded,
      actor: resolveChatAuditActor(input.actor),
      context: input.context,
      metadata: {
        agentProfileId: input.participant.agentProfileId,
        participantType: input.participant.participantType,
        userId: input.participant.userId,
        workspaceId: input.participant.workspaceId,
      },
      occurredAt: input.participant.joinedAt,
      organizationId: input.participant.organizationId,
      outcome: "success",
      resource: {
        id: input.participant.chatId,
        type: chatResourceType,
      },
      target: {
        id: input.participant.id,
        type: "chat_participant",
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function recordMessagePostedAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly actor: ChatActor
    readonly message: ChatMessageRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: chatAuditActions.messagePosted,
      actor: resolveChatAuditActor(input.actor),
      context: input.context,
      metadata: {
        agentRunId: input.message.agentRunId,
        aiGenerationId: input.message.aiGenerationId,
        partCount: input.message.parts.length,
        role: input.message.role,
        source: input.message.source,
        workspaceId: input.message.workspaceId,
      },
      occurredAt: input.message.createdAt,
      organizationId: input.message.organizationId,
      outcome: "success",
      resource: {
        id: input.message.chatId,
        type: chatResourceType,
      },
      target: {
        id: input.message.id,
        type: chatMessageResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function recordMessageCitationRecordedAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly actor: ChatActor
    readonly citation: ChatMessageCitationRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: chatAuditActions.messageCitationRecorded,
      actor: resolveChatAuditActor(input.actor),
      context: input.context,
      metadata: {
        documentChunkId: input.citation.documentChunkId,
        documentId: input.citation.documentId,
        documentSourceSpanId: input.citation.documentSourceSpanId,
        partIndex: input.citation.partIndex,
        resourceId: input.citation.resourceId,
        resourceType: input.citation.resourceType,
        workspaceId: input.citation.workspaceId,
      },
      occurredAt: input.citation.createdAt,
      organizationId: input.citation.organizationId,
      outcome: "success",
      resource: {
        id: input.citation.chatId,
        type: chatResourceType,
      },
      target: {
        id: input.citation.id,
        type: "chat_message_citation",
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function recordChatStreamAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly action: keyof typeof chatStreamAuditActionByStatus
    readonly actor: ChatActor
    readonly stream: ChatStreamRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: chatStreamAuditActionByStatus[input.action],
      actor: resolveChatAuditActor(input.actor),
      context: input.context,
      metadata: {
        agentRunId: input.stream.agentRunId,
        aiGenerationId: input.stream.aiGenerationId,
        errorCode: input.stream.errorCode,
        responseMessageId: input.stream.responseMessageId,
        status: input.stream.status,
        workspaceId: input.stream.workspaceId,
      },
      occurredAt:
        input.stream.completedAt ??
        input.stream.failedAt ??
        input.stream.canceledAt ??
        input.stream.startedAt ??
        input.stream.updatedAt,
      organizationId: input.stream.organizationId,
      outcome: input.stream.status === "failed" ? "failure" : "success",
      resource: {
        id: input.stream.chatId,
        type: chatResourceType,
      },
      target: {
        id: input.stream.id,
        type: "chat_stream",
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function resolveChatAuditActor(actor: ChatActor): AuditActor {
  if (actor.type === "agent") {
    return {
      id: actor.id,
      type: "ai",
    }
  }

  return {
    id: actor.id,
    type: actor.type,
  }
}

const chatStreamAuditActionByStatus = {
  canceled: chatAuditActions.streamCanceled,
  completed: chatAuditActions.streamCompleted,
  failed: chatAuditActions.streamFailed,
  started: chatAuditActions.streamStarted,
} as const

function createChatMetadata(chat: ChatRecord) {
  return {
    forkedFromChatId: chat.forkedFromChatId,
    origin: chat.origin,
    ownerUserId: chat.ownerUserId,
    status: chat.status,
    visibility: chat.visibility,
    workspaceId: chat.workspaceId,
  }
}
