import type { AuditActor, AuditContext, AuditService } from "@repo/audit"
import { Effect } from "effect"

import { DocumentsAuditRecordError } from "../errors.js"
import type {
  DocumentParseRunRecord,
  DocumentRecord,
  DocumentVersionRecord,
} from "../repository.js"
import { documentAuditActions } from "./actions.js"

export type DocumentsAuditContext = {
  readonly actor?: AuditActor
  readonly context?: AuditContext
}

export type ResolveDocumentAuditActorInput = DocumentsAuditContext & {
  readonly createdByUserId?: string | null
}

export function resolveDocumentAuditActor(input: ResolveDocumentAuditActorInput): AuditActor {
  if (input.actor) {
    return input.actor
  }

  if (typeof input.createdByUserId === "string" && input.createdByUserId.length > 0) {
    return {
      id: input.createdByUserId,
      type: "user",
    }
  }

  return {
    type: "system",
  }
}

export function recordDocumentCreatedAuditEffect(
  auditService: AuditService,
  input: DocumentsAuditContext & {
    readonly document: DocumentRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: documentAuditActions.created,
      actor: resolveDocumentAuditActor({
        actor: input.actor,
        createdByUserId: input.document.createdByUserId,
      }),
      context: input.context,
      metadata: {
        createdByUserId: input.document.createdByUserId,
        sourceType: input.document.sourceType,
        status: input.document.status,
      },
      occurredAt: input.document.createdAt,
      organizationId: input.document.organizationId,
      outcome: "success",
      resource: {
        id: input.document.id,
        type: "document",
      },
    })
    .pipe(Effect.mapError((cause) => new DocumentsAuditRecordError({ cause })))
}

export function recordDocumentVersionCreatedAuditEffect(
  auditService: AuditService,
  input: DocumentsAuditContext & {
    readonly version: DocumentVersionRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: documentAuditActions.versionCreated,
      actor: resolveDocumentAuditActor(input),
      context: input.context,
      metadata: {
        byteSize: input.version.byteSize,
        contentType: input.version.contentType,
        documentId: input.version.documentId,
        sourceType: input.version.sourceType,
        status: input.version.status,
        storageObjectId: input.version.storageObjectId,
        versionNumber: input.version.versionNumber,
      },
      occurredAt: input.version.createdAt,
      organizationId: input.version.organizationId,
      outcome: "success",
      resource: {
        id: input.version.id,
        type: "document_version",
      },
      target: {
        id: input.version.documentId,
        type: "document",
      },
    })
    .pipe(Effect.mapError((cause) => new DocumentsAuditRecordError({ cause })))
}

export function recordDocumentParseStartedAuditEffect(
  auditService: AuditService,
  input: DocumentsAuditContext & {
    readonly parseRun: DocumentParseRunRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: documentAuditActions.parseStarted,
      actor: resolveDocumentAuditActor(input),
      context: input.context,
      metadata: {
        documentId: input.parseRun.documentId,
        documentVersionId: input.parseRun.documentVersionId,
        parserType: input.parseRun.parserType,
        status: input.parseRun.status,
      },
      occurredAt: input.parseRun.startedAt ?? input.parseRun.createdAt,
      organizationId: input.parseRun.organizationId,
      outcome: "success",
      resource: {
        id: input.parseRun.id,
        type: "document_parse_run",
      },
      target: {
        id: input.parseRun.documentVersionId,
        type: "document_version",
      },
    })
    .pipe(Effect.mapError((cause) => new DocumentsAuditRecordError({ cause })))
}

export function recordDocumentParseCompletedAuditEffect(
  auditService: AuditService,
  input: DocumentsAuditContext & {
    readonly parseRun: DocumentParseRunRecord
    readonly sourceSpanCount: number
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: documentAuditActions.parseCompleted,
      actor: resolveDocumentAuditActor(input),
      context: input.context,
      metadata: {
        chunkCount: input.parseRun.chunkCount,
        documentId: input.parseRun.documentId,
        documentVersionId: input.parseRun.documentVersionId,
        parserType: input.parseRun.parserType,
        sourceSpanCount: input.sourceSpanCount,
        status: input.parseRun.status,
      },
      occurredAt: input.parseRun.completedAt ?? input.parseRun.updatedAt,
      organizationId: input.parseRun.organizationId,
      outcome: "success",
      resource: {
        id: input.parseRun.id,
        type: "document_parse_run",
      },
      target: {
        id: input.parseRun.documentVersionId,
        type: "document_version",
      },
    })
    .pipe(Effect.mapError((cause) => new DocumentsAuditRecordError({ cause })))
}

export function recordDocumentParseFailedAuditEffect(
  auditService: AuditService,
  input: DocumentsAuditContext & {
    readonly parseRun: DocumentParseRunRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: documentAuditActions.parseFailed,
      actor: resolveDocumentAuditActor(input),
      context: input.context,
      message: "Document parse failed.",
      metadata: {
        documentId: input.parseRun.documentId,
        documentVersionId: input.parseRun.documentVersionId,
        parserType: input.parseRun.parserType,
        status: input.parseRun.status,
      },
      occurredAt: input.parseRun.failedAt ?? input.parseRun.updatedAt,
      organizationId: input.parseRun.organizationId,
      outcome: "failure",
      resource: {
        id: input.parseRun.id,
        type: "document_parse_run",
      },
      target: {
        id: input.parseRun.documentVersionId,
        type: "document_version",
      },
    })
    .pipe(Effect.mapError((cause) => new DocumentsAuditRecordError({ cause })))
}
