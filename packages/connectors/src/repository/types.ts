import type { InferSelectModel } from "drizzle-orm"
import type { Effect } from "effect"

import type {
  connectorConnection,
  connectorExternalArtifact,
  connectorExternalResource,
  connectorSyncCursor,
  connectorSyncJob,
} from "@repo/db/schema"
import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"

import type { ConnectorsConflictError, ConnectorsRepositoryError } from "../errors.js"
import type {
  ConnectorConnectionHealthStatus,
  ConnectorConnectionStatus,
  ConnectorCredentialRefType,
  ConnectorExternalArtifactKind,
  ConnectorExternalArtifactStatus,
  ConnectorExternalResourceStatus,
  ConnectorJsonObject,
  ConnectorProviderId,
  ConnectorSyncMode,
  ConnectorSyncJobStatus,
} from "../connectors.js"

export type ConnectorConnectionRecord = InferSelectModel<typeof connectorConnection>
export type ConnectorSyncJobRecord = InferSelectModel<typeof connectorSyncJob>
export type ConnectorSyncCursorRecord = InferSelectModel<typeof connectorSyncCursor>
export type ConnectorExternalResourceRecord = InferSelectModel<typeof connectorExternalResource>
export type ConnectorExternalArtifactRecord = InferSelectModel<typeof connectorExternalArtifact>

export type ConnectorsDatabase = Pick<DatabaseRepositoryExecutor, "insert" | "select" | "update">

export type CreateConnectorConnectionRecordInput = {
  readonly createdAt?: Date
  readonly createdByUserId?: string | null
  readonly credentialRefId: string
  readonly credentialRefType: ConnectorCredentialRefType
  readonly displayName: string
  readonly externalAccountId?: string | null
  readonly healthMessage?: string | null
  readonly healthStatus?: ConnectorConnectionHealthStatus
  readonly id: string
  readonly lastHealthCheckedAt?: Date | null
  readonly metadataJson?: ConnectorJsonObject | null
  readonly organizationId: string
  readonly providerId: ConnectorProviderId
  readonly status?: ConnectorConnectionStatus
  readonly updatedAt?: Date
}

export type GetConnectorConnectionRecordInput = {
  readonly connectionId: string
  readonly organizationId: string
}

export type ListConnectorConnectionRecordsInput = {
  readonly limit: number
  readonly organizationId: string
  readonly providerId?: ConnectorProviderId
  readonly status?: ConnectorConnectionStatus
}

export type UpdateConnectorConnectionHealthRecordInput = {
  readonly connectionId: string
  readonly organizationId: string
  readonly values: {
    readonly healthMessage?: string | null
    readonly healthStatus: ConnectorConnectionHealthStatus
    readonly lastHealthCheckedAt: Date
    readonly status: ConnectorConnectionStatus
    readonly updatedAt?: Date
  }
}

export type CreateConnectorSyncJobRecordInput = {
  readonly connectionId: string
  readonly createdAt?: Date
  readonly cursorKey?: string | null
  readonly id: string
  readonly metadataJson?: ConnectorJsonObject | null
  readonly mode: ConnectorSyncMode
  readonly organizationId: string
  readonly providerId: ConnectorProviderId
  readonly startedAt?: Date
  readonly status?: ConnectorSyncJobStatus
  readonly updatedAt?: Date
}

export type GetConnectorSyncJobRecordInput = {
  readonly organizationId: string
  readonly syncJobId: string
}

export type UpdateConnectorSyncJobCompletedRecordInput = {
  readonly organizationId: string
  readonly syncJobId: string
  readonly values: {
    readonly artifactCount: number
    readonly completedAt: Date
    readonly metadataJson?: ConnectorJsonObject | null
    readonly resourceCount: number
    readonly status: "completed"
    readonly updatedAt?: Date
  }
}

export type UpdateConnectorSyncJobFailedRecordInput = {
  readonly organizationId: string
  readonly syncJobId: string
  readonly values: {
    readonly errorCode?: string | null
    readonly errorMessage: string
    readonly failedAt: Date
    readonly metadataJson?: ConnectorJsonObject | null
    readonly status: "failed"
    readonly updatedAt?: Date
  }
}

export type UpsertConnectorSyncCursorRecordInput = {
  readonly connectionId: string
  readonly createdAt?: Date
  readonly cursorKey: string
  readonly cursorValueJson?: ConnectorJsonObject | null
  readonly id: string
  readonly organizationId: string
  readonly providerId: ConnectorProviderId
  readonly updatedAt?: Date
}

export type GetConnectorSyncCursorRecordInput = {
  readonly connectionId: string
  readonly cursorKey: string
  readonly organizationId: string
}

export type UpsertConnectorExternalResourceRecordInput = {
  readonly byteSize?: number | null
  readonly checksumSha256?: string | null
  readonly connectionId: string
  readonly createdAt?: Date
  readonly displayName: string
  readonly id: string
  readonly lastSeenAt?: Date
  readonly metadataJson?: ConnectorJsonObject | null
  readonly mimeType?: string | null
  readonly organizationId: string
  readonly parentProviderResourceId?: string | null
  readonly providerId: ConnectorProviderId
  readonly providerModifiedAt?: Date | null
  readonly providerResourceId: string
  readonly providerVersion?: string | null
  readonly resourceType: string
  readonly status?: ConnectorExternalResourceStatus
  readonly updatedAt?: Date
  readonly webUrl?: string | null
}

export type MarkMissingConnectorExternalResourcesDeletedRecordInput = {
  readonly connectionId: string
  readonly organizationId: string
  readonly providerId: ConnectorProviderId
  readonly seenProviderResourceIds: readonly string[]
  readonly updatedAt: Date
}

export type GetConnectorExternalResourceRecordInput = {
  readonly externalResourceId: string
  readonly organizationId: string
}

export type ListConnectorExternalResourceRecordsInput = {
  readonly connectionId?: string
  readonly limit: number
  readonly organizationId: string
  readonly providerId?: ConnectorProviderId
  readonly status?: ConnectorExternalResourceStatus
}

export type CreateConnectorExternalArtifactRecordInput = {
  readonly byteSize: number
  readonly checksumSha256?: string | null
  readonly connectionId: string
  readonly contentType: string
  readonly createdAt?: Date
  readonly errorCode?: string | null
  readonly errorMessage?: string | null
  readonly externalResourceId: string
  readonly fetchedAt?: Date
  readonly id: string
  readonly kind: ConnectorExternalArtifactKind
  readonly metadataJson?: ConnectorJsonObject | null
  readonly organizationId: string
  readonly originalFilename?: string | null
  readonly providerId: ConnectorProviderId
  readonly providerVersion?: string | null
  readonly status?: ConnectorExternalArtifactStatus
  readonly syncJobId?: string | null
  readonly updatedAt?: Date
}

export type GetConnectorExternalArtifactRecordInput = {
  readonly externalArtifactId: string
  readonly organizationId: string
}

export type ListConnectorExternalArtifactRecordsInput = {
  readonly connectionId?: string
  readonly externalResourceId?: string
  readonly limit: number
  readonly organizationId: string
  readonly syncJobId?: string
}

export type ConnectorConnectionWriteError = ConnectorsConflictError | ConnectorsRepositoryError

export type ConnectorsRepository = {
  readonly createConnectorConnectionEffect: (
    input: CreateConnectorConnectionRecordInput
  ) => Effect.Effect<ConnectorConnectionRecord, ConnectorConnectionWriteError>
  readonly createConnectorExternalArtifactEffect: (
    input: CreateConnectorExternalArtifactRecordInput
  ) => Effect.Effect<ConnectorExternalArtifactRecord, ConnectorsRepositoryError>
  readonly createConnectorSyncJobEffect: (
    input: CreateConnectorSyncJobRecordInput
  ) => Effect.Effect<ConnectorSyncJobRecord, ConnectorsRepositoryError>
  readonly getConnectorConnectionEffect: (
    input: GetConnectorConnectionRecordInput
  ) => Effect.Effect<ConnectorConnectionRecord | null, ConnectorsRepositoryError>
  readonly getConnectorExternalArtifactEffect: (
    input: GetConnectorExternalArtifactRecordInput
  ) => Effect.Effect<ConnectorExternalArtifactRecord | null, ConnectorsRepositoryError>
  readonly getConnectorExternalResourceEffect: (
    input: GetConnectorExternalResourceRecordInput
  ) => Effect.Effect<ConnectorExternalResourceRecord | null, ConnectorsRepositoryError>
  readonly getConnectorSyncCursorEffect: (
    input: GetConnectorSyncCursorRecordInput
  ) => Effect.Effect<ConnectorSyncCursorRecord | null, ConnectorsRepositoryError>
  readonly getConnectorSyncJobEffect: (
    input: GetConnectorSyncJobRecordInput
  ) => Effect.Effect<ConnectorSyncJobRecord | null, ConnectorsRepositoryError>
  readonly listConnectorConnectionsEffect: (
    input: ListConnectorConnectionRecordsInput
  ) => Effect.Effect<ConnectorConnectionRecord[], ConnectorsRepositoryError>
  readonly listConnectorExternalArtifactsEffect: (
    input: ListConnectorExternalArtifactRecordsInput
  ) => Effect.Effect<ConnectorExternalArtifactRecord[], ConnectorsRepositoryError>
  readonly listConnectorExternalResourcesEffect: (
    input: ListConnectorExternalResourceRecordsInput
  ) => Effect.Effect<ConnectorExternalResourceRecord[], ConnectorsRepositoryError>
  readonly markMissingConnectorExternalResourcesDeletedEffect: (
    input: MarkMissingConnectorExternalResourcesDeletedRecordInput
  ) => Effect.Effect<number, ConnectorsRepositoryError>
  readonly updateConnectorConnectionHealthEffect: (
    input: UpdateConnectorConnectionHealthRecordInput
  ) => Effect.Effect<ConnectorConnectionRecord | null, ConnectorsRepositoryError>
  readonly updateConnectorSyncJobCompletedEffect: (
    input: UpdateConnectorSyncJobCompletedRecordInput
  ) => Effect.Effect<ConnectorSyncJobRecord | null, ConnectorsRepositoryError>
  readonly updateConnectorSyncJobFailedEffect: (
    input: UpdateConnectorSyncJobFailedRecordInput
  ) => Effect.Effect<ConnectorSyncJobRecord | null, ConnectorsRepositoryError>
  readonly upsertConnectorExternalResourceEffect: (
    input: UpsertConnectorExternalResourceRecordInput
  ) => Effect.Effect<ConnectorExternalResourceRecord, ConnectorsRepositoryError>
  readonly upsertConnectorSyncCursorEffect: (
    input: UpsertConnectorSyncCursorRecordInput
  ) => Effect.Effect<ConnectorSyncCursorRecord, ConnectorsRepositoryError>
}
