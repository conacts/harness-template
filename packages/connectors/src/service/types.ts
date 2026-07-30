import type { AuditActor, AuditContext, AuditService } from "@repo/audit"
import type { AccessActorInput, AccessPermissionGrant } from "@repo/access"
import type {
  DocumentVersionRecord,
  DocumentsAccessAuthorizationInput,
  DocumentsService,
} from "@repo/documents"
import type { StorageObjectRecord, StorageProviderError, StorageService } from "@repo/storage/core"
import type { Effect } from "effect"

import type {
  ConnectorConnectionHealthStatus,
  ConnectorConnectionStatus,
  ConnectorCredentialRefType,
  ConnectorExternalArtifactKind,
  ConnectorExternalArtifactStatus,
  ConnectorExternalResourceStatus,
  ConnectorJsonObject,
  ConnectorProviderId,
  ConnectorRematerializationPolicy,
  ConnectorSyncMode,
} from "../connectors.js"
import type { ConnectorsServiceError } from "../errors.js"
import type {
  ConnectorConnectionRecord,
  ConnectorExternalArtifactRecord,
  ConnectorExternalResourceRecord,
  ConnectorSyncJobRecord,
  ConnectorsRepository,
} from "../repository/index.js"
import type { ConnectorProviderDefinition } from "../providers/index.js"
import type { RunConnectorLifecycleTransactionEffect } from "./transactions/index.js"

export type ConnectorsHealth = {
  readonly ok: true
  readonly packageName: string
}

export type ConnectorCredentialRefInput = {
  readonly id: string
  readonly type: ConnectorCredentialRefType
}

export type ConnectorAuditInput = {
  readonly actor?: AuditActor
  readonly context?: AuditContext
}

export type ConnectorAccessAuthorizationInput = {
  readonly actor: AccessActorInput
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly AccessPermissionGrant[]
}

export type CreateConnectorConnectionInput = ConnectorAuditInput & {
  readonly authorization: ConnectorAccessAuthorizationInput
  readonly createdByUserId?: string | null
  readonly credentialRef: ConnectorCredentialRefInput
  readonly displayName: string
  readonly externalAccountId?: string | null
  readonly metadata?: ConnectorJsonObject | null
  readonly organizationId: string
  readonly providerId: ConnectorProviderId
  readonly status?: ConnectorConnectionStatus
}

export type GetConnectorConnectionInput = {
  readonly authorization: ConnectorAccessAuthorizationInput
  readonly connectionId: string
  readonly organizationId: string
}

export type ListConnectorConnectionsInput = {
  readonly authorization: ConnectorAccessAuthorizationInput
  readonly limit?: number
  readonly organizationId: string
  readonly providerId?: ConnectorProviderId
  readonly status?: ConnectorConnectionStatus
}

export type RecordConnectorConnectionHealthCheckInput = ConnectorAuditInput & {
  readonly authorization: ConnectorAccessAuthorizationInput
  readonly connectionId: string
  readonly healthMessage?: string | null
  readonly healthStatus: ConnectorConnectionHealthStatus
  readonly organizationId: string
}

export type StartConnectorSyncJobInput = ConnectorAuditInput & {
  readonly authorization: ConnectorAccessAuthorizationInput
  readonly connectionId: string
  readonly cursorKey?: string | null
  readonly metadata?: ConnectorJsonObject | null
  readonly mode: ConnectorSyncMode
  readonly organizationId: string
}

export type CompleteConnectorSyncJobInput = ConnectorAuditInput & {
  readonly artifactCount?: number
  readonly cursor?: {
    readonly key: string
    readonly value: ConnectorJsonObject | null
  } | null
  readonly metadata?: ConnectorJsonObject | null
  readonly organizationId: string
  readonly resources?: readonly SyncConnectorExternalResourceInput[]
  readonly syncJobId: string
  readonly tombstoneMissingResources?: boolean
}

export type FailConnectorSyncJobInput = ConnectorAuditInput & {
  readonly errorCode?: string | null
  readonly errorMessage: string
  readonly metadata?: ConnectorJsonObject | null
  readonly organizationId: string
  readonly syncJobId: string
}

export type GetConnectorSyncJobInput = {
  readonly organizationId: string
  readonly syncJobId: string
}

export type SyncConnectorExternalResourceInput = {
  readonly byteSize?: number | null
  readonly checksumSha256?: string | null
  readonly displayName: string
  readonly metadata?: ConnectorJsonObject | null
  readonly mimeType?: string | null
  readonly parentProviderResourceId?: string | null
  readonly providerModifiedAt?: Date | null
  readonly providerResourceId: string
  readonly providerVersion?: string | null
  readonly resourceType: string
  readonly status?: ConnectorExternalResourceStatus
  readonly webUrl?: string | null
}

export type GetConnectorExternalResourceInput = {
  readonly externalResourceId: string
  readonly organizationId: string
}

export type ListConnectorExternalResourcesInput = {
  readonly authorization: ConnectorAccessAuthorizationInput
  readonly connectionId?: string
  readonly limit?: number
  readonly organizationId: string
  readonly providerId?: ConnectorProviderId
  readonly status?: ConnectorExternalResourceStatus
}

export type RecordFetchedConnectorArtifactInput = ConnectorAuditInput & {
  readonly authorization: ConnectorAccessAuthorizationInput
  readonly byteSize: number
  readonly checksumSha256?: string | null
  readonly contentType: string
  readonly errorCode?: string | null
  readonly errorMessage?: string | null
  readonly externalResourceId: string
  readonly kind: ConnectorExternalArtifactKind
  readonly metadata?: ConnectorJsonObject | null
  readonly organizationId: string
  readonly originalFilename?: string | null
  readonly providerVersion?: string | null
  readonly status?: ConnectorExternalArtifactStatus
  readonly syncJobId?: string | null
}

export type GetConnectorExternalArtifactInput = {
  readonly externalArtifactId: string
  readonly organizationId: string
}

export type ListConnectorExternalArtifactsInput = {
  readonly connectionId?: string
  readonly externalResourceId?: string
  readonly limit?: number
  readonly organizationId: string
  readonly syncJobId?: string
}

export type CheckConnectorConnectionHealthInput = ConnectorAuditInput & {
  readonly authorization: ConnectorAccessAuthorizationInput
  readonly connectionId: string
  readonly organizationId: string
}

export type SyncConnectorConnectionInput = ConnectorAuditInput & {
  readonly authorization: ConnectorAccessAuthorizationInput
  readonly connectionId: string
  readonly cursorKey?: string | null
  readonly metadata?: ConnectorJsonObject | null
  readonly mode: ConnectorSyncMode
  readonly organizationId: string
}

export type FetchConnectorArtifactInput = ConnectorAuditInput & {
  readonly authorization: ConnectorAccessAuthorizationInput
  readonly externalResourceId: string
  readonly kind?: ConnectorExternalArtifactKind
  readonly organizationId: string
  readonly syncJobId?: string | null
}

export type FetchConnectorArtifactResult = {
  readonly artifact: ConnectorExternalArtifactRecord
  readonly contentBase64?: string | null
  readonly contentText?: string | null
}

export type MaterializeConnectorArtifactInput = ConnectorAuditInput & {
  readonly authorization: ConnectorAccessAuthorizationInput
  readonly documentAuthorization?: DocumentsAccessAuthorizationInput
  readonly documentId: string
  readonly externalResourceId: string
  readonly kind?: ConnectorExternalArtifactKind
  readonly organizationId: string
  readonly rematerializationPolicy?: ConnectorRematerializationPolicy
  readonly syncJobId?: string | null
}

export type MaterializeConnectorArtifactResult = {
  readonly artifact: ConnectorExternalArtifactRecord
  readonly documentVersion: DocumentVersionRecord
  readonly storageObject: StorageObjectRecord
}

export type ConnectorsServiceEffect<T> = Effect.Effect<T, ConnectorsServiceError>

export type ConnectorsService = {
  readonly checkConnectionHealthEffect: (
    input: CheckConnectorConnectionHealthInput
  ) => ConnectorsServiceEffect<ConnectorConnectionRecord>
  readonly checkHealthEffect: () => ConnectorsServiceEffect<ConnectorsHealth>
  readonly completeSyncJobEffect: (
    input: CompleteConnectorSyncJobInput
  ) => ConnectorsServiceEffect<ConnectorSyncJobRecord>
  readonly createConnectionEffect: (
    input: CreateConnectorConnectionInput
  ) => ConnectorsServiceEffect<ConnectorConnectionRecord>
  readonly failSyncJobEffect: (
    input: FailConnectorSyncJobInput
  ) => ConnectorsServiceEffect<ConnectorSyncJobRecord>
  readonly fetchArtifactEffect: (
    input: FetchConnectorArtifactInput
  ) => ConnectorsServiceEffect<FetchConnectorArtifactResult>
  readonly getConnectionEffect: (
    input: GetConnectorConnectionInput
  ) => ConnectorsServiceEffect<ConnectorConnectionRecord>
  readonly getExternalArtifactEffect: (
    input: GetConnectorExternalArtifactInput
  ) => ConnectorsServiceEffect<ConnectorExternalArtifactRecord>
  readonly getExternalResourceEffect: (
    input: GetConnectorExternalResourceInput
  ) => ConnectorsServiceEffect<ConnectorExternalResourceRecord>
  readonly getSyncJobEffect: (
    input: GetConnectorSyncJobInput
  ) => ConnectorsServiceEffect<ConnectorSyncJobRecord>
  readonly listConnectionsEffect: (
    input: ListConnectorConnectionsInput
  ) => ConnectorsServiceEffect<ConnectorConnectionRecord[]>
  readonly listExternalArtifactsEffect: (
    input: ListConnectorExternalArtifactsInput
  ) => ConnectorsServiceEffect<ConnectorExternalArtifactRecord[]>
  readonly listExternalResourcesEffect: (
    input: ListConnectorExternalResourcesInput
  ) => ConnectorsServiceEffect<ConnectorExternalResourceRecord[]>
  readonly materializeArtifactEffect: (
    input: MaterializeConnectorArtifactInput
  ) => ConnectorsServiceEffect<MaterializeConnectorArtifactResult>
  readonly recordConnectionHealthCheckEffect: (
    input: RecordConnectorConnectionHealthCheckInput
  ) => ConnectorsServiceEffect<ConnectorConnectionRecord>
  readonly recordFetchedArtifactEffect: (
    input: RecordFetchedConnectorArtifactInput
  ) => ConnectorsServiceEffect<ConnectorExternalArtifactRecord>
  readonly startSyncJobEffect: (
    input: StartConnectorSyncJobInput
  ) => ConnectorsServiceEffect<ConnectorSyncJobRecord>
  readonly syncConnectionEffect: (
    input: SyncConnectorConnectionInput
  ) => ConnectorsServiceEffect<ConnectorSyncJobRecord>
}

export type ConnectorsPersistenceMode = "custom-transaction" | "database" | "direct"

export type ConnectorsRepositoryResolver = () =>
  | ConnectorsRepository
  | Promise<ConnectorsRepository>

type CreateConnectorsServiceCommonOptions<ProviderError> = {
  readonly createArtifactId?: () => string
  readonly createConnectionId?: () => string
  readonly createCursorId?: () => string
  readonly createExternalResourceId?: () => string
  readonly createSyncJobId?: () => string
  readonly documents?: DocumentsService
  readonly maxArtifactBytes?: number
  readonly now?: () => Date
  readonly packageName?: string
  readonly providers?: readonly ConnectorProviderDefinition[]
  readonly storage?: StorageService<ProviderError>
}

type CreateDatabaseConnectorsServiceOptions = {
  readonly audit?: never
  readonly getRepository?: never
  readonly persistenceMode?: "database"
  readonly runLifecycleTransactionEffect?: never
}

type CreateDirectConnectorsServiceOptions = {
  readonly audit?: AuditService
  readonly getRepository?: ConnectorsRepositoryResolver
  readonly persistenceMode: "direct"
  readonly runLifecycleTransactionEffect?: never
}

type CreateCustomTransactionConnectorsServiceOptions = {
  readonly audit?: never
  readonly getRepository: ConnectorsRepositoryResolver
  readonly persistenceMode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunConnectorLifecycleTransactionEffect
}

export type CreateConnectorsServiceOptions<ProviderError = StorageProviderError> =
  CreateConnectorsServiceCommonOptions<ProviderError> &
    (
      | CreateCustomTransactionConnectorsServiceOptions
      | CreateDatabaseConnectorsServiceOptions
      | CreateDirectConnectorsServiceOptions
    )
