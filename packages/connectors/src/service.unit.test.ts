import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { connectorAuditActions } from "./audit/index.js"
import { ConnectorsInputError, ConnectorsStateError } from "./errors.js"
import { createConnectorsService } from "./service/index.js"
import {
  createMemoryConnectorsRepository,
  connectorsTestDate,
  type CreateMemoryConnectorsRepositoryOptions,
} from "./testing/index.js"

describe("connectors service", () => {
  it("creates connections with credential references and required audit", async () => {
    const { auditService, service } = createTestConnectorsService()
    const connection = await Effect.runPromise(
      service.createConnectionEffect({
        context: {
          requestId: "request_connection_create",
        },
        credentialRef: {
          id: "fixture_account_123",
          type: "test_fixture",
        },
        displayName: "Security Drive",
        externalAccountId: "drive_account_123",
        organizationId: "org_connectors",
        providerId: "mock",
      })
    )
    const auditEvents = await Effect.runPromise(
      auditService.listAuditEventsEffect({
        action: connectorAuditActions.connectionCreated,
        organizationId: "org_connectors",
        resource: {
          id: connection.id,
          type: "connector_connection",
        },
      })
    )

    expect(connection).toMatchObject({
      credentialRefId: "fixture_account_123",
      credentialRefType: "test_fixture",
      displayName: "Security Drive",
      externalAccountId: "drive_account_123",
      organizationId: "org_connectors",
      providerId: "mock",
      status: "pending",
    })
    expect(Object.keys(connection)).not.toContain("accessToken")
    expect(auditEvents).toHaveLength(1)
    expect(auditEvents[0]).toMatchObject({
      action: connectorAuditActions.connectionCreated,
      requestId: "request_connection_create",
      resourceId: connection.id,
      resourceType: "connector_connection",
    })
  })

  it("records health checks as connector lifecycle audit", async () => {
    const { auditService, service } = createTestConnectorsService()
    const connection = await createConnection(service)
    const updated = await Effect.runPromise(
      service.recordConnectionHealthCheckEffect({
        connectionId: connection.id,
        healthMessage: "Provider reachable.",
        healthStatus: "healthy",
        organizationId: connection.organizationId,
      })
    )
    const auditEvents = await Effect.runPromise(
      auditService.listAuditEventsEffect({
        action: connectorAuditActions.connectionHealthChecked,
        organizationId: connection.organizationId,
        resource: {
          id: connection.id,
          type: "connector_connection",
        },
      })
    )

    expect(updated).toMatchObject({
      healthMessage: "Provider reachable.",
      healthStatus: "healthy",
      status: "active",
    })
    expect(auditEvents).toHaveLength(1)
  })

  it("starts and completes sync jobs with resources and cursors", async () => {
    const { auditService, repository, service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const syncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        connectionId: connection.id,
        cursorKey: "drive_changes",
        mode: "incremental",
        organizationId: connection.organizationId,
      })
    )
    const completed = await Effect.runPromise(
      service.completeSyncJobEffect({
        artifactCount: 0,
        cursor: {
          key: "drive_changes",
          value: {
            nextPageToken: "page_2",
          },
        },
        organizationId: connection.organizationId,
        resources: [
          {
            byteSize: 2048,
            displayName: "Security Policy.pdf",
            mimeType: "application/pdf",
            providerResourceId: "drive_file_policy",
            providerVersion: "42",
            resourceType: "file",
          },
        ],
        syncJobId: syncJob.id,
      })
    )
    const resources = await Effect.runPromise(
      service.listExternalResourcesEffect({
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    const cursor = await Effect.runPromise(
      repository.getConnectorSyncCursorEffect({
        connectionId: connection.id,
        cursorKey: "drive_changes",
        organizationId: connection.organizationId,
      })
    )
    const auditEvents = await Effect.runPromise(
      auditService.listAuditEventsEffect({
        action: connectorAuditActions.syncCompleted,
        organizationId: connection.organizationId,
        resource: {
          id: syncJob.id,
          type: "connector_sync_job",
        },
      })
    )

    expect(completed).toMatchObject({
      artifactCount: 0,
      resourceCount: 1,
      status: "completed",
    })
    expect(resources).toHaveLength(1)
    expect(resources[0]).toMatchObject({
      displayName: "Security Policy.pdf",
      providerResourceId: "drive_file_policy",
    })
    expect(cursor?.cursorValueJson).toEqual({
      nextPageToken: "page_2",
    })
    expect(auditEvents).toHaveLength(1)
  })

  it("records fetched artifacts against connector resources", async () => {
    const { auditService, service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const syncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    await Effect.runPromise(
      service.completeSyncJobEffect({
        organizationId: connection.organizationId,
        resources: [
          {
            byteSize: 128,
            displayName: "Evidence.txt",
            mimeType: "text/plain",
            providerResourceId: "drive_file_evidence",
            resourceType: "file",
          },
        ],
        syncJobId: syncJob.id,
      })
    )
    const [resource] = await Effect.runPromise(
      service.listExternalResourcesEffect({
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    if (!resource) {
      throw new Error("Expected connector resource to be created.")
    }
    const artifact = await Effect.runPromise(
      service.recordFetchedArtifactEffect({
        byteSize: 128,
        checksumSha256: "sha256_evidence",
        contentType: "text/plain",
        externalResourceId: resource.id,
        kind: "source",
        organizationId: connection.organizationId,
        originalFilename: "Evidence.txt",
        syncJobId: syncJob.id,
      })
    )
    const auditEvents = await Effect.runPromise(
      auditService.listAuditEventsEffect({
        action: connectorAuditActions.artifactFetched,
        organizationId: connection.organizationId,
        resource: {
          id: artifact.id,
          type: "connector_external_artifact",
        },
      })
    )

    expect(artifact).toMatchObject({
      byteSize: 128,
      checksumSha256: "sha256_evidence",
      contentType: "text/plain",
      externalResourceId: resource.id,
      status: "available",
    })
    expect(auditEvents).toHaveLength(1)
  })

  it("rejects terminal sync transitions and credential-like metadata", async () => {
    const { service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const syncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        connectionId: connection.id,
        mode: "incremental",
        organizationId: connection.organizationId,
      })
    )
    await Effect.runPromise(
      service.failSyncJobEffect({
        errorMessage: "Provider returned 429.",
        organizationId: connection.organizationId,
        syncJobId: syncJob.id,
      })
    )
    const stateError = await Effect.runPromise(
      Effect.flip(
        service.completeSyncJobEffect({
          organizationId: connection.organizationId,
          syncJobId: syncJob.id,
        })
      )
    )
    const inputError = await Effect.runPromise(
      Effect.flip(
        service.createConnectionEffect({
          credentialRef: {
            id: "fixture_account_secret",
            type: "test_fixture",
          },
          displayName: "Bad Drive",
          metadata: {
            accessToken: "do-not-store",
          },
          organizationId: "org_connectors",
          providerId: "mock",
        })
      )
    )

    expect(stateError).toBeInstanceOf(ConnectorsStateError)
    expect(inputError).toBeInstanceOf(ConnectorsInputError)
  })
})

function createTestConnectorsService(options: CreateMemoryConnectorsRepositoryOptions = {}) {
  const repository = createMemoryConnectorsRepository(options)
  const auditRepository = createMemoryAuditEventRepository()
  const auditService = createAuditService({
    getRepository: () => auditRepository,
    now: () => connectorsTestDate,
  })

  return {
    auditService,
    repository,
    service: createConnectorsService({
      audit: auditService,
      createArtifactId: createSequenceIdFactory("connart_test"),
      createConnectionId: createSequenceIdFactory("conn_test"),
      createCursorId: createSequenceIdFactory("conncursor_test"),
      createExternalResourceId: createSequenceIdFactory("connres_test"),
      createSyncJobId: createSequenceIdFactory("connsync_test"),
      getRepository: () => repository,
      now: () => connectorsTestDate,
    }),
  }
}

async function createConnection(
  service: ReturnType<typeof createConnectorsService>,
  overrides: Partial<Parameters<typeof service.createConnectionEffect>[0]> = {}
) {
  return Effect.runPromise(
    service.createConnectionEffect({
      credentialRef: {
        id: "fixture_account_123",
        type: "test_fixture",
      },
      displayName: "Security Drive",
      organizationId: "org_connectors",
      providerId: "mock",
      ...overrides,
    })
  )
}

function createSequenceIdFactory(prefix: string): () => string {
  let index = 0

  return () => `${prefix}_${++index}`
}
