import type { AuditActor } from "@repo/audit"
import type { ApiActorContext } from "@repo/auth"
import {
  createConnectorsService,
  ConnectorsInputError,
  type ConnectorConnectionRecord,
  type ConnectorExternalArtifactRecord,
  type ConnectorExternalResourceRecord,
  type ConnectorSyncJobRecord,
  type ConnectorsService,
} from "@repo/connectors"
import type { DocumentsAccessAuthorizationInput, DocumentVersionRecord } from "@repo/documents"
import { STORAGE_OBJECT_STATUSES, type StorageObjectRecord } from "@repo/storage"
import { Effect } from "effect"

import { ConnectorsOrganizationForbiddenError, type ConnectorsApiServiceError } from "./errors.js"
import type {
  CheckConnectorConnectionHealthRequest,
  ConnectorConnectionListQuery,
  ConnectorConnectionListResponse,
  ConnectorConnectionResponse,
  ConnectorExternalArtifactResponse,
  ConnectorExternalResourceListQuery,
  ConnectorExternalResourceListResponse,
  ConnectorExternalResourceResponse,
  ConnectorOrganizationQuery,
  ConnectorSyncJobResponse,
  CreateConnectorConnectionRequest,
  FetchConnectorArtifactRequest,
  FetchConnectorArtifactResponse,
  MaterializeConnectorArtifactRequest,
  MaterializeConnectorArtifactResponse,
  StartConnectorSyncRequest,
} from "./schemas.js"

export type ConnectorsApiServiceEffect<T> = Effect.Effect<T, ConnectorsApiServiceError>

export type ConnectorsApiService = {
  readonly checkConnectionHealthEffect: (
    actor: ApiActorContext,
    input: {
      readonly connectionId: string
      readonly values: CheckConnectorConnectionHealthRequest
    }
  ) => ConnectorsApiServiceEffect<ConnectorConnectionResponse>
  readonly createConnectionEffect: (
    actor: ApiActorContext,
    input: CreateConnectorConnectionRequest
  ) => ConnectorsApiServiceEffect<ConnectorConnectionResponse>
  readonly fetchArtifactEffect: (
    actor: ApiActorContext,
    input: {
      readonly externalResourceId: string
      readonly values: FetchConnectorArtifactRequest
    }
  ) => ConnectorsApiServiceEffect<FetchConnectorArtifactResponse>
  readonly materializeArtifactEffect: (
    actor: ApiActorContext,
    input: {
      readonly externalResourceId: string
      readonly values: MaterializeConnectorArtifactRequest
    }
  ) => ConnectorsApiServiceEffect<MaterializeConnectorArtifactResponse>
  readonly getConnectionEffect: (
    actor: ApiActorContext,
    input: {
      readonly connectionId: string
      readonly query: ConnectorOrganizationQuery
    }
  ) => ConnectorsApiServiceEffect<ConnectorConnectionResponse>
  readonly listConnectionsEffect: (
    actor: ApiActorContext,
    query: ConnectorConnectionListQuery
  ) => ConnectorsApiServiceEffect<ConnectorConnectionListResponse>
  readonly listExternalResourcesEffect: (
    actor: ApiActorContext,
    query: ConnectorExternalResourceListQuery
  ) => ConnectorsApiServiceEffect<ConnectorExternalResourceListResponse>
  readonly startSyncEffect: (
    actor: ApiActorContext,
    input: {
      readonly connectionId: string
      readonly values: StartConnectorSyncRequest
    }
  ) => ConnectorsApiServiceEffect<ConnectorSyncJobResponse>
}

export type CreateConnectorsApiServiceOptions = {
  readonly connectors?: ConnectorsService
}

export function createConnectorsApiService(
  options: CreateConnectorsApiServiceOptions = {}
): ConnectorsApiService {
  const connectors = options.connectors ?? createConnectorsService()

  return {
    checkConnectionHealthEffect: (actor, input) =>
      checkConnectionHealthEffect(connectors, actor, input),
    createConnectionEffect: (actor, input) => createConnectionEffect(connectors, actor, input),
    fetchArtifactEffect: (actor, input) => fetchArtifactEffect(connectors, actor, input),
    materializeArtifactEffect: (actor, input) =>
      materializeArtifactEffect(connectors, actor, input),
    getConnectionEffect: (actor, input) => getConnectionEffect(connectors, actor, input),
    listConnectionsEffect: (actor, query) => listConnectionsEffect(connectors, actor, query),
    listExternalResourcesEffect: (actor, query) =>
      listExternalResourcesEffect(connectors, actor, query),
    startSyncEffect: (actor, input) => startSyncEffect(connectors, actor, input),
  }
}

const createConnectionEffect = Effect.fn("api.connectors.service.createConnection")(function* (
  connectors: ConnectorsService,
  actor: ApiActorContext,
  input: CreateConnectorConnectionRequest
) {
  yield* assertOrganizationAccessEffect(actor, input.organizationId)
  yield* assertApiCredentialRefSupportedEffect(input.credentialRef)

  const connection = yield* connectors.createConnectionEffect({
    actor: createAuditActor(actor),
    credentialRef: input.credentialRef,
    displayName: input.displayName,
    externalAccountId: input.externalAccountId,
    metadata: input.metadata,
    organizationId: input.organizationId,
    providerId: input.providerId,
  })

  return serializeConnectorConnection(connection)
})

const listConnectionsEffect = Effect.fn("api.connectors.service.listConnections")(function* (
  connectors: ConnectorsService,
  actor: ApiActorContext,
  query: ConnectorConnectionListQuery
) {
  yield* assertOrganizationAccessEffect(actor, query.organizationId)

  const connections = yield* connectors.listConnectionsEffect({
    limit: query.limit,
    organizationId: query.organizationId,
    providerId: query.providerId,
    status: query.status,
  })

  return {
    connections: connections.map(serializeConnectorConnection),
    total: connections.length,
  } satisfies ConnectorConnectionListResponse
})

const getConnectionEffect = Effect.fn("api.connectors.service.getConnection")(function* (
  connectors: ConnectorsService,
  actor: ApiActorContext,
  input: {
    readonly connectionId: string
    readonly query: ConnectorOrganizationQuery
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.query.organizationId)

  const connection = yield* connectors.getConnectionEffect({
    connectionId: input.connectionId,
    organizationId: input.query.organizationId,
  })

  return serializeConnectorConnection(connection)
})

const checkConnectionHealthEffect = Effect.fn("api.connectors.service.checkHealth")(function* (
  connectors: ConnectorsService,
  actor: ApiActorContext,
  input: {
    readonly connectionId: string
    readonly values: CheckConnectorConnectionHealthRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const connection = yield* connectors.checkConnectionHealthEffect({
    actor: createAuditActor(actor),
    connectionId: input.connectionId,
    organizationId: input.values.organizationId,
  })

  return serializeConnectorConnection(connection)
})

const startSyncEffect = Effect.fn("api.connectors.service.startSync")(function* (
  connectors: ConnectorsService,
  actor: ApiActorContext,
  input: {
    readonly connectionId: string
    readonly values: StartConnectorSyncRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const syncJob = yield* connectors.syncConnectionEffect({
    actor: createAuditActor(actor),
    connectionId: input.connectionId,
    cursorKey: input.values.cursorKey,
    metadata: input.values.metadata,
    mode: input.values.mode,
    organizationId: input.values.organizationId,
  })

  return serializeConnectorSyncJob(syncJob)
})

const listExternalResourcesEffect = Effect.fn("api.connectors.service.listExternalResources")(
  function* (
    connectors: ConnectorsService,
    actor: ApiActorContext,
    query: ConnectorExternalResourceListQuery
  ) {
    yield* assertOrganizationAccessEffect(actor, query.organizationId)

    const resources = yield* connectors.listExternalResourcesEffect({
      connectionId: query.connectionId,
      limit: query.limit,
      organizationId: query.organizationId,
      providerId: query.providerId,
      status: query.status,
    })

    return {
      resources: resources.map(serializeConnectorExternalResource),
      total: resources.length,
    } satisfies ConnectorExternalResourceListResponse
  }
)

const fetchArtifactEffect = Effect.fn("api.connectors.service.fetchArtifact")(function* (
  connectors: ConnectorsService,
  actor: ApiActorContext,
  input: {
    readonly externalResourceId: string
    readonly values: FetchConnectorArtifactRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const result = yield* connectors.fetchArtifactEffect({
    actor: createAuditActor(actor),
    externalResourceId: input.externalResourceId,
    kind: input.values.kind,
    organizationId: input.values.organizationId,
    syncJobId: input.values.syncJobId,
  })

  return {
    artifact: serializeConnectorExternalArtifact(result.artifact),
    contentBase64: result.contentBase64 ?? null,
    contentText: result.contentText ?? null,
  } satisfies FetchConnectorArtifactResponse
})

const materializeArtifactEffect = Effect.fn("api.connectors.service.materializeArtifact")(
  function* (
    connectors: ConnectorsService,
    actor: ApiActorContext,
    input: {
      readonly externalResourceId: string
      readonly values: MaterializeConnectorArtifactRequest
    }
  ) {
    yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

    const result = yield* connectors.materializeArtifactEffect({
      actor: createAuditActor(actor),
      documentAuthorization: createDocumentAccessAuthorization(actor),
      documentId: input.values.documentId,
      externalResourceId: input.externalResourceId,
      kind: input.values.kind,
      organizationId: input.values.organizationId,
      syncJobId: input.values.syncJobId,
    })

    return {
      artifact: serializeConnectorExternalArtifact(result.artifact),
      documentVersion: serializeDocumentVersion(result.documentVersion),
      storageObject: serializeStorageObject(result.storageObject),
    } satisfies MaterializeConnectorArtifactResponse
  }
)

const assertOrganizationAccessEffect = Effect.fn("api.connectors.service.assertOrganizationAccess")(
  function* (actor: ApiActorContext, organizationId: string) {
    if (actor.organizationId !== organizationId) {
      return yield* Effect.fail(
        new ConnectorsOrganizationForbiddenError({
          actorOrganizationId: actor.organizationId,
          organizationId,
        })
      )
    }
  }
)

const assertApiCredentialRefSupportedEffect = Effect.fn(
  "api.connectors.service.assertApiCredentialRefSupported"
)(function* (credentialRef: CreateConnectorConnectionRequest["credentialRef"]) {
  if (credentialRef.type === "better_auth_account") {
    return yield* Effect.fail(
      new ConnectorsInputError({
        field: "credentialRef.type",
        message:
          "Organization API connector creation cannot use better_auth_account credential references because they require an explicit user-owned credential grant.",
      })
    )
  }
})

function createAuditActor(actor: ApiActorContext): AuditActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

function createDocumentAccessAuthorization(
  actor: ApiActorContext
): DocumentsAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: actor.apiKeyId,
      configId: actor.configId,
      environment: actor.environment,
      organizationId: actor.organizationId,
      type: "api_key",
    },
    permissionGrants: Object.entries(actor.permissions)
      .map(([resource, actions]) => ({
        permissions: [...new Set(actions)].sort(),
        resource,
      }))
      .sort((left, right) => left.resource.localeCompare(right.resource)),
  }
}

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

function serializeStorageObject(storageObject: StorageObjectRecord) {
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

function serializeDocumentVersion(version: DocumentVersionRecord) {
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
