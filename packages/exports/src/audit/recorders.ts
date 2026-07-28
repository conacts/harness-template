import type { AuditActor, AuditContext, AuditService } from "@repo/audit"
import { Effect } from "effect"

import { ExportAuditRecordError } from "../errors.js"
import type { ExportArtifactRecord } from "../repository/index.js"
import { exportAuditActions } from "./actions.js"

export type ExportAuditContext = {
  readonly actor?: AuditActor
  readonly context?: AuditContext
}

function resolveExportAuditActor(
  input: ExportAuditContext & {
    readonly createdByUserId?: string | null
  }
): AuditActor {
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

export function recordExportCreatedAuditEffect(
  auditService: AuditService,
  input: ExportAuditContext & {
    readonly exportArtifact: ExportArtifactRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: exportAuditActions.created,
      actor: resolveExportAuditActor({
        actor: input.actor,
        createdByUserId: input.exportArtifact.createdByUserId,
      }),
      context: input.context,
      metadata: {
        fileName: input.exportArtifact.fileName,
        format: input.exportArtifact.format,
        mimeType: input.exportArtifact.mimeType,
        sourceResourceId: input.exportArtifact.sourceResourceId,
        sourceResourceType: input.exportArtifact.sourceResourceType,
        status: input.exportArtifact.status,
        workspaceId: input.exportArtifact.workspaceId,
      },
      occurredAt: input.exportArtifact.createdAt,
      organizationId: input.exportArtifact.organizationId,
      outcome: "success",
      resource: {
        id: input.exportArtifact.id,
        type: "export_artifact",
      },
    })
    .pipe(Effect.mapError((cause) => new ExportAuditRecordError({ cause })))
}

export function recordExportCompletedAuditEffect(
  auditService: AuditService,
  input: ExportAuditContext & {
    readonly exportArtifact: ExportArtifactRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: exportAuditActions.completed,
      actor: resolveExportAuditActor({
        actor: input.actor,
        createdByUserId: input.exportArtifact.createdByUserId,
      }),
      context: input.context,
      metadata: {
        byteSize: input.exportArtifact.byteSize,
        checksumSha256: input.exportArtifact.checksumSha256,
        fileName: input.exportArtifact.fileName,
        format: input.exportArtifact.format,
        mimeType: input.exportArtifact.mimeType,
        sourceResourceId: input.exportArtifact.sourceResourceId,
        sourceResourceType: input.exportArtifact.sourceResourceType,
        status: input.exportArtifact.status,
        storageObjectId: input.exportArtifact.storageObjectId,
        workspaceId: input.exportArtifact.workspaceId,
      },
      occurredAt: input.exportArtifact.completedAt ?? input.exportArtifact.updatedAt,
      organizationId: input.exportArtifact.organizationId,
      outcome: "success",
      resource: {
        id: input.exportArtifact.id,
        type: "export_artifact",
      },
      target:
        input.exportArtifact.storageObjectId !== null &&
        input.exportArtifact.storageObjectId.length > 0
          ? {
              id: input.exportArtifact.storageObjectId,
              type: "storage_object",
            }
          : undefined,
    })
    .pipe(Effect.mapError((cause) => new ExportAuditRecordError({ cause })))
}

export function recordExportFailedAuditEffect(
  auditService: AuditService,
  input: ExportAuditContext & {
    readonly exportArtifact: ExportArtifactRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: exportAuditActions.failed,
      actor: resolveExportAuditActor({
        actor: input.actor,
        createdByUserId: input.exportArtifact.createdByUserId,
      }),
      context: input.context,
      message: input.exportArtifact.errorMessage,
      metadata: {
        errorCode: input.exportArtifact.errorCode,
        fileName: input.exportArtifact.fileName,
        format: input.exportArtifact.format,
        mimeType: input.exportArtifact.mimeType,
        sourceResourceId: input.exportArtifact.sourceResourceId,
        sourceResourceType: input.exportArtifact.sourceResourceType,
        status: input.exportArtifact.status,
        workspaceId: input.exportArtifact.workspaceId,
      },
      occurredAt: input.exportArtifact.failedAt ?? input.exportArtifact.updatedAt,
      organizationId: input.exportArtifact.organizationId,
      outcome: "failure",
      resource: {
        id: input.exportArtifact.id,
        type: "export_artifact",
      },
    })
    .pipe(Effect.mapError((cause) => new ExportAuditRecordError({ cause })))
}
