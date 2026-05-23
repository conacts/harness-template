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
    auditExpectations: [{ action: chatAuditActions.messagePosted, outcomes: ["success"] }],
    id: "chats.message.post",
    kind: "mutation",
    owner: "@repo/chat",
    requiredPermissions: [{ permissions: ["create"], resource: "chat_message" }],
    surfaces: [{ operationId: "postChatMessage", type: "api" }],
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
] satisfies readonly ActionDefinition[]
