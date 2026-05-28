import { defineAction, type ActionDefinition } from "@repo/actions"

import { chatAuditActions } from "./audit/actions.js"

export const chatActionManifest = [
  defineAction({
    id: "chats.list",
    kind: "query",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["read"], resource: "chat" }],
    surfaces: [
      { operationId: "listChats", type: "api" },
      { command: "chats list", type: "cli" },
    ],
  }),
  defineAction({
    id: "chats.get",
    kind: "query",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["read"], resource: "chat" }],
    surfaces: [
      { operationId: "getChat", type: "api" },
      { command: "chats get", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.chatCreated, outcomes: ["success"] }],
    id: "chats.create",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat" }],
    surfaces: [
      { operationId: "createChat", type: "api" },
      { command: "chats create", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.chatArchived, outcomes: ["success"] }],
    id: "chats.archive",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["update"], resource: "chat" }],
    surfaces: [
      { operationId: "archiveChat", type: "api" },
      { command: "chats archive", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.participantAdded, outcomes: ["success"] }],
    id: "chats.participant.add",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat_participant" }],
    surfaces: [
      { operationId: "addChatParticipant", type: "api" },
      { command: "chats add-participant", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.messagePosted, outcomes: ["success"] }],
    id: "chats.message.post",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat_message" }],
    surfaces: [
      { operationId: "postChatMessage", type: "api" },
      { command: "chats post-message", type: "cli" },
    ],
  }),
  defineAction({
    id: "chats.messages.list",
    kind: "query",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["read"], resource: "chat_message" }],
    surfaces: [
      { operationId: "listChatMessages", type: "api" },
      { command: "chats list-messages", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [
      { action: chatAuditActions.messageCitationRecorded, outcomes: ["success"] },
    ],
    id: "chats.citation.record",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat_message_citation" }],
    surfaces: [
      { operationId: "recordChatCitation", type: "api" },
      { command: "chats record-citation", type: "cli" },
    ],
  }),
  defineAction({
    auditOptOutReason:
      "Chat attachment metadata is not currently audited as a product-visible lifecycle event; message posting and citations carry the committed transcript audit trail.",
    id: "chats.attachment.attach",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat_message_attachment" }],
    surfaces: [
      { operationId: "attachChatResource", type: "api" },
      { command: "chats attach-resource", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.streamStarted, outcomes: ["success"] }],
    id: "chats.stream.start",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat_stream" }],
    surfaces: [
      { operationId: "startChatStream", type: "api" },
      { command: "chats start-stream", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.streamCompleted, outcomes: ["success"] }],
    id: "chats.stream.complete",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["update"], resource: "chat_stream" }],
    surfaces: [
      { operationId: "completeChatStream", type: "api" },
      { command: "chats complete-stream", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.streamFailed, outcomes: ["failure"] }],
    id: "chats.stream.fail",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["update"], resource: "chat_stream" }],
    surfaces: [
      { operationId: "failChatStream", type: "api" },
      { command: "chats fail-stream", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: chatAuditActions.streamCanceled, outcomes: ["success"] }],
    id: "chats.stream.cancel",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["update"], resource: "chat_stream" }],
    surfaces: [
      { operationId: "cancelChatStream", type: "api" },
      { command: "chats cancel-stream", type: "cli" },
    ],
  }),
] satisfies readonly ActionDefinition[]
