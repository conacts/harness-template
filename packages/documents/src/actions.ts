import { defineAction, type ActionDefinition } from "@repo/actions"

import { documentAuditActions } from "./audit/actions.js"

export const documentActionManifest = [
  defineAction({
    auditExpectations: [{ action: documentAuditActions.created, outcomes: ["success"] }],
    id: "documents.create",
    journeyRequirements: [{ journeyId: "documents.uploaded-text", mode: "api-live" }],
    kind: "mutation",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["create"], resource: "document" }],
    surfaces: [
      { operationId: "createDocument", type: "api" },
      { command: "documents create", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: documentAuditActions.versionCreated, outcomes: ["success"] }],
    id: "documents.version.create",
    kind: "mutation",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["create"], resource: "document_version" }],
    surfaces: [
      { operationId: "createTextDocumentVersion", type: "api" },
      { command: "documents create-text-version", type: "cli" },
    ],
  }),
  defineAction({
    auditOptOutReason:
      "Text upload reservation only creates pending storage metadata; document.version.created records the product-visible version once bytes are available.",
    id: "documents.version.upload.text.reserve",
    kind: "mutation",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["create"], resource: "document_version" }],
    surfaces: [
      { operationId: "reserveTextDocumentUpload", type: "api" },
      { command: "documents reserve-text-upload", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: documentAuditActions.versionCreated, outcomes: ["success"] }],
    id: "documents.version.upload.text.create",
    journeyRequirements: [{ journeyId: "documents.uploaded-text", mode: "api-live" }],
    kind: "mutation",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["create"], resource: "document_version" }],
    surfaces: [
      { operationId: "createUploadedTextDocumentVersion", type: "api" },
      { command: "documents create-uploaded-text-version", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: documentAuditActions.versionCreated, outcomes: ["success"] }],
    id: "documents.version.upload.text.finalize",
    kind: "mutation",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["create"], resource: "document_version" }],
    surfaces: [
      { operationId: "finalizeUploadedTextDocumentVersion", type: "api" },
      { command: "documents finalize-uploaded-text-version", type: "cli" },
    ],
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
    surfaces: [
      { operationId: "parseTextDocumentVersion", type: "api" },
      { command: "documents parse-text-version", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [
      { action: documentAuditActions.parseStarted, outcomes: ["success"] },
      { action: documentAuditActions.parseCompleted, outcomes: ["success"] },
      { action: documentAuditActions.parseFailed, outcomes: ["failure"] },
    ],
    id: "documents.version.storage.text.parse",
    kind: "workflow",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["parse"], resource: "document_version" }],
    surfaces: [{ operationId: "parseStorageBackedTextDocumentVersion", type: "api" }],
  }),
  defineAction({
    auditExpectations: [
      { action: documentAuditActions.parseStarted, outcomes: ["success"] },
      { action: documentAuditActions.parseCompleted, outcomes: ["success"] },
      { action: documentAuditActions.parseFailed, outcomes: ["failure"] },
    ],
    id: "documents.version.upload.text.parse",
    journeyRequirements: [{ journeyId: "documents.uploaded-text", mode: "api-live" }],
    kind: "workflow",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["parse"], resource: "document_version" }],
    surfaces: [
      { operationId: "parseUploadedTextDocumentVersion", type: "api" },
      { command: "documents parse-uploaded-text-version", type: "cli" },
    ],
  }),
  defineAction({
    id: "documents.chunks.list",
    journeyRequirements: [{ journeyId: "documents.uploaded-text", mode: "api-live" }],
    kind: "query",
    owner: "@repo/documents",
    requiredPermissions: [{ permissions: ["read"], resource: "document_chunk" }],
    surfaces: [
      { operationId: "listDocumentVersionChunks", type: "api" },
      { command: "documents list-chunks", type: "cli" },
    ],
  }),
] satisfies readonly ActionDefinition[]
