import type { ServiceMethodAccessClassifications } from "@repo/access"

import type { DocumentActionId } from "./access.js"
import type { DocumentsService } from "./types.js"

const documentParseActionIds = [
  "documents.version.parse",
  "documents.version.storage.text.parse",
  "documents.version.upload.text.parse",
] as const

export const documentServiceAccessClassifications = {
  checkHealthEffect: {
    allowedCallers: ["system readiness adapters", "package tests"],
    boundary: "diagnostic",
    constraint: "Diagnostic health only; it must not expose organization product state.",
    kind: "internal-port",
  },
  completeParseRunEffect: {
    actionIds: documentParseActionIds,
    enforcement: "required-authorization",
    kind: "public-action",
  },
  createDocumentEffect: {
    actionIds: ["documents.create"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  createDocumentVersionEffect: {
    actionIds: ["documents.version.create"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  createStorageBackedDocumentVersionEffect: {
    actionIds: [
      "documents.version.create",
      "documents.version.upload.text.create",
      "documents.version.upload.text.finalize",
    ],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  createUploadDocumentVersionEffect: {
    actionIds: ["documents.version.upload.text.create", "documents.version.upload.text.finalize"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  failParseRunEffect: {
    actionIds: documentParseActionIds,
    enforcement: "required-authorization",
    kind: "public-action",
  },
  getDocumentChunkEffect: {
    allowedCallers: ["document action adapters", "resource-link validators"],
    constraint:
      "The caller must authorize the enclosing product action and preserve organization ownership.",
    kind: "resource-reader",
  },
  getDocumentEffect: {
    allowedCallers: ["document action adapters", "resource-link validators", "example readback"],
    constraint:
      "The caller must authorize the enclosing product action and preserve organization ownership.",
    kind: "resource-reader",
  },
  getDocumentSourceSpanEffect: {
    allowedCallers: ["resource-link validators"],
    constraint:
      "The caller must authorize the enclosing product action and preserve organization ownership.",
    kind: "resource-reader",
  },
  getDocumentVersionEffect: {
    allowedCallers: ["document action adapters", "document workflow orchestration"],
    constraint:
      "The caller must authorize the enclosing product action and preserve organization ownership.",
    kind: "resource-reader",
  },
  listDocumentChunksEffect: {
    actionIds: ["documents.chunks.list"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  listDocumentsEffect: {
    allowedCallers: ["authorized document adapters", "package tests"],
    constraint:
      "The caller must establish a product action before exposing organization-scoped results.",
    kind: "resource-reader",
  },
  parseStorageBackedTextDocumentVersionEffect: {
    actionIds: ["documents.version.storage.text.parse"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  parseUploadedTextDocumentVersionEffect: {
    actionIds: ["documents.version.upload.text.parse"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  startParseRunEffect: {
    actionIds: documentParseActionIds,
    enforcement: "required-authorization",
    kind: "public-action",
  },
  validateDocumentCitationSourceEffect: {
    allowedCallers: ["resource-link validators"],
    constraint:
      "The caller must authorize the citation or attachment action before validating source ownership.",
    kind: "resource-reader",
  },
} satisfies ServiceMethodAccessClassifications<DocumentsService, DocumentActionId>
