import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { connectorAuditActions } from "../audit/index.js"
import { ConnectorsProviderError, ConnectorsStateError } from "../errors.js"
import {
  createConnection,
  createConnectorAuthorization,
  createOversizedArtifactProvider,
  createTestConnectorsService,
} from "../testing/index.js"

describe("connectors service artifacts", () => {
  it("records fetched artifacts against connector resources", async () => {
    const { auditService, service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const resourceSyncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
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
        syncJobId: resourceSyncJob.id,
      })
    )
    const artifactSyncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "incremental",
        organizationId: connection.organizationId,
      })
    )
    const [resource] = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    if (!resource) {
      throw new Error("Expected connector resource to be created.")
    }
    const artifact = await Effect.runPromise(
      service.recordFetchedArtifactEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        byteSize: 128,
        checksumSha256: "sha256_evidence",
        contentType: "text/plain",
        externalResourceId: resource.id,
        kind: "source",
        organizationId: connection.organizationId,
        originalFilename: "Evidence.txt",
        syncJobId: artifactSyncJob.id,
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
      syncJobId: artifactSyncJob.id,
      status: "available",
    })
    expect(auditEvents).toHaveLength(1)
  })

  it("fetches mock provider artifacts and records fetched artifact metadata", async () => {
    const { service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const syncJob = await Effect.runPromise(
      service.syncConnectionEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const [resource] = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    if (!resource) {
      throw new Error("Expected mock resource to be created.")
    }

    const result = await Effect.runPromise(
      service.fetchArtifactEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        externalResourceId: resource.id,
        organizationId: connection.organizationId,
      })
    )

    expect(result.artifact).toMatchObject({
      contentType: resource.mimeType,
      externalResourceId: resource.id,
      originalFilename: resource.displayName,
      providerId: "mock",
      status: "available",
      syncJobId: null,
    })
    expect(result.contentText).toEqual(expect.any(String))
    expect(result.contentText?.length).toBeGreaterThan(0)
  })

  it("rejects provider artifact fetches for unhealthy connections", async () => {
    const { service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    await Effect.runPromise(
      service.syncConnectionEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const [resource] = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    if (!resource) {
      throw new Error("Expected mock resource to be created.")
    }
    await Effect.runPromise(
      service.recordConnectionHealthCheckEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        healthMessage: "Provider credentials were revoked.",
        healthStatus: "unhealthy",
        organizationId: connection.organizationId,
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.fetchArtifactEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          externalResourceId: resource.id,
          organizationId: connection.organizationId,
        })
      )
    )
    const artifacts = await Effect.runPromise(
      service.listExternalArtifactsEffect({
        externalResourceId: resource.id,
        organizationId: connection.organizationId,
      })
    )

    expect(error).toBeInstanceOf(ConnectorsStateError)
    expect(error).toMatchObject({
      resourceId: connection.id,
      resourceType: "connector_connection",
      state: "unhealthy",
    })
    expect(artifacts).toEqual([])
  })

  it("rejects artifact links to terminal sync jobs", async () => {
    const { service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const syncJob = await Effect.runPromise(
      service.syncConnectionEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const [resource] = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    if (!resource) {
      throw new Error("Expected mock resource to be created.")
    }

    const error = await Effect.runPromise(
      Effect.flip(
        service.fetchArtifactEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          externalResourceId: resource.id,
          organizationId: connection.organizationId,
          syncJobId: syncJob.id,
        })
      )
    )
    const artifacts = await Effect.runPromise(
      service.listExternalArtifactsEffect({
        externalResourceId: resource.id,
        organizationId: connection.organizationId,
      })
    )

    expect(error).toBeInstanceOf(ConnectorsStateError)
    expect(error).toMatchObject({
      resourceId: syncJob.id,
      resourceType: "connector_sync_job",
      state: "completed",
    })
    expect(artifacts).toEqual([])
  })

  it("records failed artifacts when provider fetches exceed the connector file cap", async () => {
    const oversizedProvider = createOversizedArtifactProvider()
    const { service } = createTestConnectorsService({
      maxArtifactBytes: 4,
      providers: [oversizedProvider],
    })
    const connection = await createConnection(service, { status: "active" })
    const syncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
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
            displayName: "Large Evidence.txt",
            mimeType: "text/plain",
            providerResourceId: "provider_large_file",
            resourceType: "file",
          },
        ],
        syncJobId: syncJob.id,
      })
    )
    const [resource] = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    if (!resource) {
      throw new Error("Expected connector resource to be created.")
    }

    const error = await Effect.runPromise(
      Effect.flip(
        service.fetchArtifactEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          externalResourceId: resource.id,
          organizationId: connection.organizationId,
        })
      )
    )
    const artifacts = await Effect.runPromise(
      service.listExternalArtifactsEffect({
        externalResourceId: resource.id,
        organizationId: connection.organizationId,
      })
    )

    expect(error).toBeInstanceOf(ConnectorsProviderError)
    expect(error).toMatchObject({
      code: "CONNECTOR_ARTIFACT_TOO_LARGE",
      operation: "fetch_artifact",
      retryable: false,
    })
    expect(artifacts).toHaveLength(1)
    expect(artifacts[0]).toMatchObject({
      errorCode: "CONNECTOR_ARTIFACT_TOO_LARGE",
      status: "failed",
    })
    expect(artifacts[0]?.metadataJson).toMatchObject({
      providerBackoffStrategy: "none",
      providerErrorCategory: "capacity",
      providerRetryable: false,
    })
  })

  it("rejects invalid artifact size cap configuration", () => {
    expect(() =>
      createTestConnectorsService({
        maxArtifactBytes: 0,
      })
    ).toThrow("Connector maxArtifactBytes must be a positive safe integer.")
  })
})
