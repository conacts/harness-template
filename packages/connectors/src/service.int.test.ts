import { AccessDeniedError } from "@repo/access"
import {
  createDocumentsService,
  documentAuditActions,
  type DocumentsService,
} from "@repo/documents"
import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  auditEvent,
  connectorConnection,
  connectorExternalArtifact,
  connectorExternalResource,
  connectorSyncJob,
  documentVersion,
  organization,
} from "@repo/db/schema"
import {
  assertTestDatabaseReady,
  buildOrganization,
  cleanupTestDatabaseResources,
} from "@repo/db/testing"
import { createStorageService } from "@repo/storage/core"
import type { StorageBlobService } from "@repo/storage/providers/vercel"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { connectorAuditActions } from "./audit/index.js"
import { ConnectorsAuditRecordError, ConnectorsMaterializationError } from "./errors.js"
import {
  createConnectorsService,
  type ConnectorAccessAuthorizationInput,
  type CreateConnectorsServiceOptions,
} from "./service/index.js"
import { createConnectorAuthorization, createDocumentAuthorization } from "./testing/index.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await assertTestDatabaseReady(dbClient.pool)
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })

  createdOrganizationIds.length = 0
})

describe("connectors service transaction integration", () => {
  it("commits connection creation and required audit together", async () => {
    const organizationRecord = await createTestOrganization("connection_commit")
    const service = createDeterministicConnectorsService("connection_commit")
    const connection = await Effect.runPromise(
      service.createConnectionEffect({
        authorization: createConnectorAuthorization(organizationRecord.id),
        context: {
          requestId: "request_connector_connection_commit",
        },
        credentialRef: {
          id: "fixture_account_commit",
          type: "test_fixture",
        },
        displayName: "Commit Drive",
        organizationId: organizationRecord.id,
        providerId: "mock",
      })
    )
    const persistedConnection = await getConnection(connection.id, organizationRecord.id)
    const connectionAuditEvents = await listAuditEvents({
      action: connectorAuditActions.connectionCreated,
      organizationId: organizationRecord.id,
      resourceId: connection.id,
    })

    expect(persistedConnection?.id).toBe(connection.id)
    expect(connectionAuditEvents).toHaveLength(1)
    expect(connectionAuditEvents[0]).toMatchObject({
      action: connectorAuditActions.connectionCreated,
      organizationId: organizationRecord.id,
      requestId: "request_connector_connection_commit",
      resourceId: connection.id,
      resourceType: "connector_connection",
    })
  })

  it("rolls back connection creation when required audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("connection_rollback")
    const connectionId = "conn_connection_rollback_1"
    const service = createDeterministicConnectorsService("connection_rollback")
    const error = await Effect.runPromise(
      Effect.flip(
        service.createConnectionEffect({
          authorization: createConnectorAuthorization(organizationRecord.id),
          context: {
            requestId: " ",
          },
          credentialRef: {
            id: "fixture_account_rollback",
            type: "test_fixture",
          },
          displayName: "Rollback Drive",
          organizationId: organizationRecord.id,
          providerId: "mock",
        })
      )
    )
    const persistedConnection = await getConnection(connectionId, organizationRecord.id)
    const connectionAuditEvents = await listAuditEvents({
      action: connectorAuditActions.connectionCreated,
      organizationId: organizationRecord.id,
      resourceId: connectionId,
    })

    expect(error).toBeInstanceOf(ConnectorsAuditRecordError)
    expect(error._tag).toBe("ConnectorsAuditRecordError")
    expect(persistedConnection).toBeNull()
    expect(connectionAuditEvents).toEqual([])
  })

  it("rolls back sync completion resources when required audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("sync_rollback")
    const service = createDeterministicConnectorsService("sync_rollback")
    const connection = await Effect.runPromise(
      service.createConnectionEffect({
        authorization: createConnectorAuthorization(organizationRecord.id),
        credentialRef: {
          id: "fixture_account_sync_rollback",
          type: "test_fixture",
        },
        displayName: "Sync Rollback Drive",
        organizationId: organizationRecord.id,
        providerId: "mock",
        status: "active",
      })
    )
    const syncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(organizationRecord.id),
        connectionId: connection.id,
        mode: "incremental",
        organizationId: organizationRecord.id,
      })
    )
    const error = await Effect.runPromise(
      Effect.flip(
        service.completeSyncJobEffect({
          context: {
            requestId: " ",
          },
          organizationId: organizationRecord.id,
          resources: [
            {
              displayName: "Rollback Evidence.txt",
              providerResourceId: "provider_rollback_evidence",
              resourceType: "file",
            },
          ],
          syncJobId: syncJob.id,
        })
      )
    )
    const persistedSyncJob = await getSyncJob(syncJob.id, organizationRecord.id)
    const persistedResource = await getResource("connres_sync_rollback_1", organizationRecord.id)

    expect(error).toBeInstanceOf(ConnectorsAuditRecordError)
    expect(persistedSyncJob?.status).toBe("running")
    expect(persistedResource).toBeNull()
  })

  it("uses lazy default Documents database composition for materialization", async () => {
    const organizationRecord = await createTestOrganization("lazy_documents")
    const storage = createStorageService({
      createId: createSequenceIdFactory("obj_lazy_documents"),
      getBlobService: () => createIntegrationStorageBlobService(),
    })
    const documents = createDocumentsService({
      createDocumentId: createSequenceIdFactory("doc_lazy_documents"),
      persistenceMode: "database",
      storage,
    })
    const service = createDeterministicConnectorsService("lazy_documents", {
      storage,
    })
    const resource = await createActiveMockResource(service, organizationRecord.id)
    const documentRecord = await Effect.runPromise(
      documents.createDocumentEffect({
        authorization: createDocumentAuthorization(organizationRecord.id),
        organizationId: organizationRecord.id,
        sourceType: "connector",
        title: "Lazy default imported policy",
      })
    )

    const result = await Effect.runPromise(
      service.materializeArtifactEffect({
        authorization: createConnectorAuthorization(organizationRecord.id),
        documentAuthorization: createDocumentAuthorization(organizationRecord.id),
        documentId: documentRecord.id,
        externalResourceId: resource.id,
        organizationId: organizationRecord.id,
      })
    )
    const persistedVersion = await getDocumentVersion(
      result.documentVersion.id,
      organizationRecord.id
    )
    const versionAuditEvents = await listAuditEvents({
      action: documentAuditActions.versionCreated,
      organizationId: organizationRecord.id,
      resourceId: result.documentVersion.id,
    })

    expect(result.storageObject).toMatchObject({
      id: "obj_lazy_documents_1",
      status: "available",
    })
    expect(persistedVersion).toMatchObject({
      documentId: documentRecord.id,
      id: result.documentVersion.id,
      sourceType: "connector",
      storageObjectId: result.storageObject.id,
    })
    expect(versionAuditEvents).toHaveLength(1)
    expect(versionAuditEvents[0]).toMatchObject({
      action: documentAuditActions.versionCreated,
      organizationId: organizationRecord.id,
      resourceId: result.documentVersion.id,
      resourceType: "document_version",
    })
  })

  it("rolls back connector-created document state when required Documents audit fails", async () => {
    const organizationRecord = await createTestOrganization("document_version_rollback")
    const storage = createStorageService({
      createId: createSequenceIdFactory("obj_document_version_rollback"),
      getBlobService: () => createIntegrationStorageBlobService(),
    })
    const documents = createDocumentsService({
      createDocumentId: createSequenceIdFactory("doc_document_version_rollback"),
      persistenceMode: "database",
      storage,
    })
    const documentsWithFailingVersionAudit = {
      ...documents,
      createStorageBackedDocumentVersionEffect: (input) =>
        documents.createStorageBackedDocumentVersionEffect({
          ...input,
          context: {
            ...input.context,
            requestId: " ",
          },
        }),
    } satisfies DocumentsService
    const service = createDeterministicConnectorsService("document_version_rollback", {
      documents: documentsWithFailingVersionAudit,
      storage,
    })
    const resource = await createActiveMockResource(service, organizationRecord.id)
    const documentRecord = await Effect.runPromise(
      documents.createDocumentEffect({
        authorization: createDocumentAuthorization(organizationRecord.id),
        organizationId: organizationRecord.id,
        sourceType: "connector",
        title: "Rollback imported policy",
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.materializeArtifactEffect({
          authorization: createConnectorAuthorization(organizationRecord.id),
          documentAuthorization: createDocumentAuthorization(organizationRecord.id),
          documentId: documentRecord.id,
          externalResourceId: resource.id,
          organizationId: organizationRecord.id,
        })
      )
    )
    const persistedVersions = await listDocumentVersions(documentRecord.id, organizationRecord.id)
    const versionAuditEvents = await listOrganizationAuditEventsByAction({
      action: documentAuditActions.versionCreated,
      organizationId: organizationRecord.id,
    })
    const artifacts = await listArtifacts(organizationRecord.id)
    const artifactAuditEvents = artifacts[0]
      ? await listAuditEvents({
          action: connectorAuditActions.artifactFetched,
          organizationId: organizationRecord.id,
          resourceId: artifacts[0].id,
        })
      : []
    const storageObjects = await Effect.runPromise(
      storage.listStorageObjectsEffect({
        owner: {
          organizationId: organizationRecord.id,
          type: "organization",
        },
      })
    )

    expect(error).toBeInstanceOf(ConnectorsMaterializationError)
    expect(error).toMatchObject({
      operation: "createDocumentVersion",
    })
    expect(persistedVersions).toEqual([])
    expect(versionAuditEvents).toEqual([])
    expect(artifacts).toHaveLength(1)
    expect(artifacts[0]).toMatchObject({
      externalResourceId: resource.id,
      status: "available",
    })
    expect(artifactAuditEvents).toHaveLength(1)
    expect(storageObjects).toHaveLength(1)
    expect(storageObjects[0]).toMatchObject({
      id: "obj_document_version_rollback_1",
      status: "deleted",
    })
  })

  it("authorizes agent materialization through the integration service path", async () => {
    const fixtureSuffix = crypto.randomUUID().slice(0, 8)
    const organizationRecord = await createTestOrganization("agent_materialize")
    const storage = createStorageService({
      createId: createSequenceIdFactory(`obj_agent_materialize_${fixtureSuffix}`),
      getBlobService: () => createIntegrationStorageBlobService(),
    })
    const documents = createDocumentsService({
      createDocumentId: createSequenceIdFactory(`doc_agent_materialize_${fixtureSuffix}`),
      createVersionId: createSequenceIdFactory(`docver_agent_materialize_${fixtureSuffix}`),
      persistenceMode: "database",
      storage,
    })
    const service = createDeterministicConnectorsService(`agent_materialize_${fixtureSuffix}`, {
      documents,
      storage,
    })
    const connection = await Effect.runPromise(
      service.createConnectionEffect({
        authorization: createConnectorAuthorization(organizationRecord.id),
        credentialRef: {
          id: "fixture_account_agent_materialize",
          type: "test_fixture",
        },
        displayName: "Agent Materialize Drive",
        organizationId: organizationRecord.id,
        providerId: "mock",
        status: "active",
      })
    )
    await Effect.runPromise(
      service.syncConnectionEffect({
        authorization: createConnectorAuthorization(organizationRecord.id),
        connectionId: connection.id,
        mode: "full",
        organizationId: organizationRecord.id,
      })
    )
    const [resource] = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(organizationRecord.id),
        connectionId: connection.id,
        organizationId: organizationRecord.id,
      })
    )
    if (!resource) {
      throw new Error("Expected mock resource to be created.")
    }
    const documentRecord = await Effect.runPromise(
      documents.createDocumentEffect({
        authorization: createDocumentAuthorization(organizationRecord.id),
        organizationId: organizationRecord.id,
        sourceType: "connector",
        title: "Agent imported policy",
      })
    )
    const deniedError = await Effect.runPromise(
      Effect.flip(
        service.materializeArtifactEffect({
          authorization: createAgentConnectorAuthorization(organizationRecord.id, []),
          documentAuthorization: createDocumentAuthorization(organizationRecord.id),
          documentId: documentRecord.id,
          externalResourceId: resource.id,
          organizationId: organizationRecord.id,
        })
      )
    )
    const artifactRowsAfterDeny = await listArtifacts(organizationRecord.id)
    const storageObjectsAfterDeny = await Effect.runPromise(
      storage.listStorageObjectsEffect({
        owner: {
          organizationId: organizationRecord.id,
          type: "organization",
        },
      })
    )

    const result = await Effect.runPromise(
      service.materializeArtifactEffect({
        authorization: createAgentConnectorAuthorization(organizationRecord.id, [
          "connectors.artifact.materialize",
        ]),
        documentAuthorization: createAgentConnectorAuthorization(organizationRecord.id, [
          "connectors.artifact.materialize",
        ]),
        documentId: documentRecord.id,
        externalResourceId: resource.id,
        organizationId: organizationRecord.id,
      })
    )
    const persistedVersion = await getDocumentVersion(
      result.documentVersion.id,
      organizationRecord.id
    )

    expect(deniedError).toBeInstanceOf(AccessDeniedError)
    expect(artifactRowsAfterDeny).toEqual([])
    expect(storageObjectsAfterDeny).toEqual([])
    expect(result.artifact.externalResourceId).toBe(resource.id)
    expect(result.storageObject).toMatchObject({
      id: `obj_agent_materialize_${fixtureSuffix}_1`,
      organizationId: organizationRecord.id,
      status: "available",
    })
    expect(result.documentVersion).toMatchObject({
      documentId: documentRecord.id,
      sourceType: "connector",
      storageObjectId: result.storageObject.id,
    })
    expect(persistedVersion?.id).toBe(result.documentVersion.id)
  })
})

async function createTestOrganization(label: string) {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_connectors_service_${label}_${runId}`,
    slug: `connectors-service-${label}-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)

  return organizationRecord
}

async function createActiveMockResource(
  service: ReturnType<typeof createConnectorsService>,
  organizationId: string
) {
  const authorization = createConnectorAuthorization(organizationId)
  const connection = await Effect.runPromise(
    service.createConnectionEffect({
      authorization,
      credentialRef: {
        id: "fixture_account_materialization",
        type: "test_fixture",
      },
      displayName: "Materialization Drive",
      organizationId,
      providerId: "mock",
      status: "active",
    })
  )

  await Effect.runPromise(
    service.syncConnectionEffect({
      authorization,
      connectionId: connection.id,
      mode: "full",
      organizationId,
    })
  )

  const [resource] = await Effect.runPromise(
    service.listExternalResourcesEffect({
      authorization,
      connectionId: connection.id,
      organizationId,
    })
  )
  if (!resource) {
    throw new Error("Expected mock resource to be created.")
  }

  return resource
}

async function getConnection(connectionId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(connectorConnection)
    .where(
      and(
        eq(connectorConnection.id, connectionId),
        eq(connectorConnection.organizationId, organizationId)
      )
    )
    .limit(1)

  return rows[0] ?? null
}

async function getSyncJob(syncJobId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(connectorSyncJob)
    .where(
      and(eq(connectorSyncJob.id, syncJobId), eq(connectorSyncJob.organizationId, organizationId))
    )
    .limit(1)

  return rows[0] ?? null
}

async function getResource(externalResourceId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(connectorExternalResource)
    .where(
      and(
        eq(connectorExternalResource.id, externalResourceId),
        eq(connectorExternalResource.organizationId, organizationId)
      )
    )
    .limit(1)

  return rows[0] ?? null
}

async function getDocumentVersion(versionId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(documentVersion)
    .where(
      and(eq(documentVersion.id, versionId), eq(documentVersion.organizationId, organizationId))
    )
    .limit(1)

  return rows[0] ?? null
}

async function listDocumentVersions(documentId: string, organizationId: string) {
  return dbClient.db
    .select()
    .from(documentVersion)
    .where(
      and(
        eq(documentVersion.documentId, documentId),
        eq(documentVersion.organizationId, organizationId)
      )
    )
}

async function listArtifacts(organizationId: string) {
  return dbClient.db
    .select()
    .from(connectorExternalArtifact)
    .where(eq(connectorExternalArtifact.organizationId, organizationId))
}

async function listAuditEvents(input: {
  readonly action: string
  readonly organizationId: string
  readonly resourceId: string
}) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.organizationId, input.organizationId),
        eq(auditEvent.action, input.action),
        eq(auditEvent.resourceId, input.resourceId)
      )
    )
}

async function listOrganizationAuditEventsByAction(input: {
  readonly action: string
  readonly organizationId: string
}) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(eq(auditEvent.organizationId, input.organizationId), eq(auditEvent.action, input.action))
    )
}

function createDeterministicConnectorsService(
  label: string,
  options: CreateConnectorsServiceOptions = {}
) {
  return createConnectorsService({
    createArtifactId: createSequenceIdFactory(`connart_${label}`),
    createConnectionId: createSequenceIdFactory(`conn_${label}`),
    createCursorId: createSequenceIdFactory(`conncursor_${label}`),
    createExternalResourceId: createSequenceIdFactory(`connres_${label}`),
    createSyncJobId: createSequenceIdFactory(`connsync_${label}`),
    ...options,
  })
}

function createSequenceIdFactory(prefix: string): () => string {
  let index = 0

  return () => `${prefix}_${++index}`
}

function createAgentConnectorAuthorization(
  organizationId: string,
  allowedActionIds: readonly string[]
): ConnectorAccessAuthorizationInput {
  return {
    actor: {
      agentProfileId: "agent_profile_connectors_int",
      agentRunId: "agent_run_connectors_int",
      organizationId,
      type: "agent",
      workspaceId: null,
    },
    allowedActionIds,
    permissionGrants: [
      { permissions: ["create"], resource: "connector_external_artifact" },
      { permissions: ["create"], resource: "document_version" },
      { permissions: ["create"], resource: "storage_object" },
    ],
  }
}

function createIntegrationStorageBlobService(): StorageBlobService {
  return {
    deleteStorageObjectBlobEffect: () => Effect.void,
    deleteStorageObjectEffect: () => Effect.void,
    readStorageObjectBlobTextEffect: () =>
      Effect.succeed({
        byteSize: 0,
        contentText: "",
        contentType: "text/plain",
        etag: "etag-connectors-int",
      }),
    readStorageObjectTextEffect: () =>
      Effect.succeed({
        byteSize: 0,
        contentText: "",
        contentType: "text/plain",
        etag: "etag-connectors-int",
      }),
    uploadStorageObjectBlobEffect: (input) =>
      Effect.succeed({
        contentDisposition: "inline",
        contentType: input.contentType ?? "application/octet-stream",
        downloadUrl: `https://storage.example.test/${input.objectKey}`,
        etag: `etag-${input.objectKey}`,
        pathname: input.objectKey,
        url: `https://storage.example.test/${input.objectKey}`,
      }),
    uploadStorageObjectEffect: (input) =>
      Effect.succeed({
        contentDisposition: "inline",
        contentType: input.contentType ?? "application/octet-stream",
        downloadUrl: `https://storage.example.test/${input.objectKey}`,
        etag: `etag-${input.objectKey}`,
        pathname: input.objectKey,
        url: `https://storage.example.test/${input.objectKey}`,
      }),
  }
}
