import { defineAction, type ActionDefinition } from "@repo/actions"

import { chatAuditActions } from "./audit/actions.js"

export const chatActionManifest = [
  defineAction({
    auditExpectations: [{ action: chatAuditActions.chatCreated, outcomes: ["success"] }],
    id: "chats.create",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat" }],
    surfaces: [{ operationId: "createChat", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.chatArchived, outcomes: ["success"] }],
    id: "chats.archive",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["update"], resource: "chat" }],
    surfaces: [{ operationId: "archiveChat", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.participantAdded, outcomes: ["success"] }],
    id: "chats.participant.add",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat_participant" }],
    surfaces: [{ operationId: "addChatParticipant", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.messagePosted, outcomes: ["success"] }],
    id: "chats.message.post",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat_message" }],
    surfaces: [{ operationId: "postChatMessage", type: "api" }],
  }),
  defineAction({
    auditExpectations: [
      { action: chatAuditActions.messageCitationRecorded, outcomes: ["success"] },
    ],
    id: "chats.citation.record",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat_message_citation" }],
    surfaces: [{ operationId: "recordChatCitation", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.streamStarted, outcomes: ["success"] }],
    id: "chats.stream.start",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat_stream" }],
    surfaces: [{ operationId: "startChatStream", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.streamCompleted, outcomes: ["success"] }],
    id: "chats.stream.complete",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["update"], resource: "chat_stream" }],
    surfaces: [{ operationId: "completeChatStream", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.streamFailed, outcomes: ["failure"] }],
    id: "chats.stream.fail",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["update"], resource: "chat_stream" }],
    surfaces: [{ operationId: "failChatStream", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.streamCanceled, outcomes: ["success"] }],
    id: "chats.stream.cancel",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["update"], resource: "chat_stream" }],
    surfaces: [{ operationId: "cancelChatStream", type: "api" }],
  }),
] satisfies readonly ActionDefinition[]
