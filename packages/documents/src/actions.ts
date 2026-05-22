import { defineAction, type ActionDefinition } from "@repo/actions"

import { documentAuditActions } from "./audit/actions.js"

export const documentActionManifest = [
  defineAction({
    auditExpectations: [{ action: documentAuditActions.created, outcomes: ["success"] }],
    id: "documents.create",
    kind: "mutation",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["create"], resource: "document" }],
    surfaces: ["api"],
  }),
  defineAction({
    auditExpectations: [{ action: documentAuditActions.versionCreated, outcomes: ["success"] }],
    id: "documents.version.create",
    kind: "mutation",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["create"], resource: "document_version" }],
    surfaces: ["api"],
  }),
  defineAction({
    auditExpectations: [
      { action: documentAuditActions.parseStarted, outcomes: ["success"] },
      { action: documentAuditActions.parseCompleted, outcomes: ["success"] },
      { action: documentAuditActions.parseFailed, outcomes: ["failure"] },
    ],
    id: "documents.version.parse",
    kind: "workflow",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["parse"], resource: "document_version" }],
    surfaces: ["api"],
  }),
  defineAction({
    id: "documents.chunks.list",
    kind: "query",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["read"], resource: "document_chunk" }],
    surfaces: ["api"],
  }),
] satisfies readonly ActionDefinition[]
