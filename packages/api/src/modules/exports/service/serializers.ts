import type { ExportArtifactRecord } from "@repo/exports"

import type { ExportArtifactResponse } from "../schemas.js"

export function serializeExportArtifact(
  exportArtifact: ExportArtifactRecord
): ExportArtifactResponse {
  return {
    byteSize: exportArtifact.byteSize,
    checksumSha256: exportArtifact.checksumSha256,
    completedAt: exportArtifact.completedAt?.toISOString() ?? null,
    createdAt: exportArtifact.createdAt.toISOString(),
    createdByUserId: exportArtifact.createdByUserId,
    errorCode: exportArtifact.errorCode,
    errorMessage: exportArtifact.errorMessage,
    failedAt: exportArtifact.failedAt?.toISOString() ?? null,
    fileName: exportArtifact.fileName,
    format: exportArtifact.format,
    id: exportArtifact.id,
    metadataJson: exportArtifact.metadataJson,
    mimeType: exportArtifact.mimeType,
    organizationId: exportArtifact.organizationId,
    sourceResource: {
      id: exportArtifact.sourceResourceId,
      type: exportArtifact.sourceResourceType,
    },
    status: exportArtifact.status,
    storageObjectId: exportArtifact.storageObjectId,
    title: exportArtifact.title,
    updatedAt: exportArtifact.updatedAt.toISOString(),
    workspaceId: exportArtifact.workspaceId,
  }
}
