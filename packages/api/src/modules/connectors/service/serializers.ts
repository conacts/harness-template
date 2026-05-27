import type {
  ConnectorConnectionRecord,
  ConnectorExternalArtifactRecord,
  ConnectorExternalResourceRecord,
  ConnectorSyncJobRecord,
} from "@repo/connectors"
import type { DocumentVersionRecord } from "@repo/documents"
import { STORAGE_OBJECT_STATUSES, type StorageObjectRecord } from "@repo/storage"

import type {
  ConnectorConnectionResponse,
  ConnectorExternalArtifactResponse,
  ConnectorExternalResourceResponse,
  ConnectorSyncJobResponse,
} from "../schemas.js"

export function serializeConnectorConnection(
  connection: ConnectorConnectionRecord
): ConnectorConnectionResponse {
  return {
    createdAt: connection.createdAt.toISOString(),
    createdByUserId: connection.createdByUserId,
    credentialRef: {
      id: connection.credentialRefId,
      type: connection.credentialRefType,
    },
    displayName: connection.displayName,
    externalAccountId: connection.externalAccountId,
    healthMessage: connection.healthMessage,
    healthStatus: connection.healthStatus,
    id: connection.id,
    lastHealthCheckedAt: connection.lastHealthCheckedAt?.toISOString() ?? null,
    metadata: connection.metadataJson,
    organizationId: connection.organizationId,
    providerId: connection.providerId,
    status: connection.status,
    updatedAt: connection.updatedAt.toISOString(),
  }
}

export function serializeConnectorSyncJob(
  syncJob: ConnectorSyncJobRecord
): ConnectorSyncJobResponse {
  return {
    artifactCount: syncJob.artifactCount,
    canceledAt: syncJob.canceledAt?.toISOString() ?? null,
    completedAt: syncJob.completedAt?.toISOString() ?? null,
    connectionId: syncJob.connectionId,
    createdAt: syncJob.createdAt.toISOString(),
    cursorKey: syncJob.cursorKey,
    errorCode: syncJob.errorCode,
    errorMessage: syncJob.errorMessage,
    failedAt: syncJob.failedAt?.toISOString() ?? null,
    id: syncJob.id,
    metadata: syncJob.metadataJson,
    mode: syncJob.mode,
    organizationId: syncJob.organizationId,
    providerId: syncJob.providerId,
    resourceCount: syncJob.resourceCount,
    startedAt: syncJob.startedAt.toISOString(),
    status: syncJob.status,
    updatedAt: syncJob.updatedAt.toISOString(),
  }
}

export function serializeConnectorExternalResource(
  resource: ConnectorExternalResourceRecord
): ConnectorExternalResourceResponse {
  return {
    byteSize: resource.byteSize,
    checksumSha256: resource.checksumSha256,
    connectionId: resource.connectionId,
    createdAt: resource.createdAt.toISOString(),
    displayName: resource.displayName,
    id: resource.id,
    lastSeenAt: resource.lastSeenAt.toISOString(),
    metadata: resource.metadataJson,
    mimeType: resource.mimeType,
    organizationId: resource.organizationId,
    parentProviderResourceId: resource.parentProviderResourceId,
    providerId: resource.providerId,
    providerModifiedAt: resource.providerModifiedAt?.toISOString() ?? null,
    providerResourceId: resource.providerResourceId,
    providerVersion: resource.providerVersion,
    resourceType: resource.resourceType,
    status: resource.status,
    updatedAt: resource.updatedAt.toISOString(),
    webUrl: resource.webUrl,
  }
}

export function serializeConnectorExternalArtifact(
  artifact: ConnectorExternalArtifactRecord
): ConnectorExternalArtifactResponse {
  return {
    byteSize: artifact.byteSize,
    checksumSha256: artifact.checksumSha256,
    connectionId: artifact.connectionId,
    contentType: artifact.contentType,
    createdAt: artifact.createdAt.toISOString(),
    errorCode: artifact.errorCode,
    errorMessage: artifact.errorMessage,
    externalResourceId: artifact.externalResourceId,
    fetchedAt: artifact.fetchedAt.toISOString(),
    id: artifact.id,
    kind: artifact.kind,
    metadata: artifact.metadataJson,
    organizationId: artifact.organizationId,
    originalFilename: artifact.originalFilename,
    providerId: artifact.providerId,
    providerVersion: artifact.providerVersion,
    status: artifact.status,
    syncJobId: artifact.syncJobId,
    updatedAt: artifact.updatedAt.toISOString(),
  }
}

export function serializeStorageObject(storageObject: StorageObjectRecord) {
  return {
    byteSize: storageObject.byteSize,
    checksumSha256: storageObject.checksumSha256,
    contentType: storageObject.contentType,
    createdAt: storageObject.createdAt.toISOString(),
    id: storageObject.id,
    objectKey: storageObject.objectKey,
    organizationId: storageObject.organizationId,
    originalFilename: storageObject.originalFilename,
    status: serializeStorageObjectStatus(storageObject.status),
    updatedAt: storageObject.updatedAt.toISOString(),
  }
}

function serializeStorageObjectStatus(status: string) {
  for (const storageStatus of STORAGE_OBJECT_STATUSES) {
    if (storageStatus === status) {
      return storageStatus
    }
  }

  throw new Error(`Unknown storage object status: ${status}`)
}

export function serializeDocumentVersion(version: DocumentVersionRecord) {
  return {
    byteSize: version.byteSize,
    checksumSha256: version.checksumSha256,
    contentType: version.contentType,
    createdAt: version.createdAt.toISOString(),
    documentId: version.documentId,
    id: version.id,
    organizationId: version.organizationId,
    originalFilename: version.originalFilename,
    sourceType: version.sourceType,
    status: version.status,
    storageObjectId: version.storageObjectId,
    versionNumber: version.versionNumber,
  }
}
