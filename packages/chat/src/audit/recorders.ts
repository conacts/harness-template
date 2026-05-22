import type { AuditActor, AuditContext, AuditService } from "@repo/audit"
import { Effect } from "effect"

import {
  conversationMessageResourceType,
  conversationResourceType,
  type ConversationActor,
  type ConversationMessageCitationRecord,
  type ConversationMessageRecord,
  type ConversationParticipantRecord,
  type ConversationRecord,
  type ConversationStreamRecord,
} from "../chat.js"
import { ChatAuditRecordError } from "../errors.js"
import { chatAuditActions } from "./actions.js"

export type ChatAuditContext = {
  readonly context?: AuditContext
}

export function recordConversationCreatedAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly actor: ConversationActor
    readonly conversation: ConversationRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: chatAuditActions.conversationCreated,
      actor: resolveChatAuditActor(input.actor),
      context: input.context,
      metadata: createConversationMetadata(input.conversation),
      occurredAt: input.conversation.createdAt,
      organizationId: input.conversation.organizationId,
      outcome: "success",
      resource: {
        id: input.conversation.id,
        type: conversationResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function recordConversationArchivedAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly actor: ConversationActor
    readonly conversation: ConversationRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: chatAuditActions.conversationArchived,
      actor: resolveChatAuditActor(input.actor),
      context: input.context,
      metadata: createConversationMetadata(input.conversation),
      occurredAt: input.conversation.archivedAt ?? input.conversation.updatedAt,
      organizationId: input.conversation.organizationId,
      outcome: "success",
      resource: {
        id: input.conversation.id,
        type: conversationResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function recordParticipantAddedAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly actor: ConversationActor
    readonly participant: ConversationParticipantRecord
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
        id: input.participant.conversationId,
        type: conversationResourceType,
      },
      target: {
        id: input.participant.id,
        type: "conversation_participant",
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function recordMessagePostedAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly actor: ConversationActor
    readonly message: ConversationMessageRecord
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
        id: input.message.conversationId,
        type: conversationResourceType,
      },
      target: {
        id: input.message.id,
        type: conversationMessageResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function recordMessageCitationRecordedAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly actor: ConversationActor
    readonly citation: ConversationMessageCitationRecord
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
        id: input.citation.conversationId,
        type: conversationResourceType,
      },
      target: {
        id: input.citation.id,
        type: "conversation_message_citation",
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function recordConversationStreamAuditEffect(
  auditService: AuditService,
  input: ChatAuditContext & {
    readonly action: keyof typeof chatStreamAuditActionByStatus
    readonly actor: ConversationActor
    readonly stream: ConversationStreamRecord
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
        id: input.stream.conversationId,
        type: conversationResourceType,
      },
      target: {
        id: input.stream.id,
        type: "conversation_stream",
      },
    })
    .pipe(Effect.mapError((cause) => new ChatAuditRecordError({ cause })))
}

export function resolveChatAuditActor(actor: ConversationActor): AuditActor {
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

function createConversationMetadata(conversation: ConversationRecord) {
  return {
    forkedFromConversationId: conversation.forkedFromConversationId,
    origin: conversation.origin,
    ownerUserId: conversation.ownerUserId,
    status: conversation.status,
    visibility: conversation.visibility,
    workspaceId: conversation.workspaceId,
  }
}
