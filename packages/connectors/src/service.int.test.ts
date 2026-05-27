import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  auditEvent,
  connectorConnection,
  connectorExternalResource,
  connectorSyncJob,
  organization,
} from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { connectorAuditActions } from "./audit/index.js"
import { ConnectorsAuditRecordError } from "./errors.js"
import { createConnectorsService } from "./service/index.js"
import { createConnectorAuthorization } from "./testing/index.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await dbClient.pool.query("select 1")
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

function createDeterministicConnectorsService(label: string) {
  return createConnectorsService({
    createArtifactId: createSequenceIdFactory(`connart_${label}`),
    createConnectionId: createSequenceIdFactory(`conn_${label}`),
    createCursorId: createSequenceIdFactory(`conncursor_${label}`),
    createExternalResourceId: createSequenceIdFactory(`connres_${label}`),
    createSyncJobId: createSequenceIdFactory(`connsync_${label}`),
  })
}

function createSequenceIdFactory(prefix: string): () => string {
  let index = 0

  return () => `${prefix}_${++index}`
}
