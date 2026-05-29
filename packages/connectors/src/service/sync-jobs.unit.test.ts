import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { connectorAuditActions } from "../audit/index.js"
import { ConnectorsInputError, ConnectorsStateError } from "../errors.js"
import type { ConnectorProviderDefinition } from "../providers/index.js"
import {
  createConnection,
  createConnectorAuthorization,
  createCursorInvalidProvider,
  createTestConnectorsService,
} from "../testing/index.js"

describe("connectors service sync jobs", () => {
  it("starts and completes sync jobs with resources and cursors", async () => {
    const { auditService, repository, service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const syncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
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
        authorization: createConnectorAuthorization(connection.organizationId),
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

  it("runs mock provider sync with deterministic cursor behavior", async () => {
    const { repository, service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const firstSync = await Effect.runPromise(
      service.syncConnectionEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "incremental",
        organizationId: connection.organizationId,
      })
    )
    const firstResources = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    const cursor = await Effect.runPromise(
      repository.getConnectorSyncCursorEffect({
        connectionId: connection.id,
        cursorKey: "mock_fixture_cursor",
        organizationId: connection.organizationId,
      })
    )
    const secondSync = await Effect.runPromise(
      service.syncConnectionEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "incremental",
        organizationId: connection.organizationId,
      })
    )
    const secondResources = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )

    expect(firstSync).toMatchObject({
      cursorKey: "mock_fixture_cursor",
      resourceCount: 2,
      status: "completed",
    })
    expect(firstResources.map((resource) => resource.providerResourceId).sort()).toEqual([
      "mock_file_security_policy",
      "mock_file_soc2_evidence",
    ])
    expect(cursor?.cursorValueJson).toEqual({
      complete: false,
      fixtureVersion: "mock-fixture-v1",
      position: 2,
      total: 3,
    })
    expect(secondSync).toMatchObject({
      resourceCount: 1,
      status: "completed",
    })
    expect(secondResources.map((resource) => resource.providerResourceId).sort()).toEqual([
      "mock_file_questionnaire_answers",
      "mock_file_security_policy",
      "mock_file_soc2_evidence",
    ])
  })

  it("rejects provider sync for pending and unhealthy connections", async () => {
    const { service } = createTestConnectorsService()
    const pendingConnection = await createConnection(service)
    const pendingError = await Effect.runPromise(
      Effect.flip(
        service.syncConnectionEffect({
          authorization: createConnectorAuthorization(pendingConnection.organizationId),
          connectionId: pendingConnection.id,
          mode: "full",
          organizationId: pendingConnection.organizationId,
        })
      )
    )
    const connection = await createConnection(service, {
      credentialRef: {
        id: "fixture_account_unhealthy",
        type: "test_fixture",
      },
      status: "active",
    })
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
        service.syncConnectionEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          connectionId: connection.id,
          mode: "full",
          organizationId: connection.organizationId,
        })
      )
    )

    expect(pendingError).toBeInstanceOf(ConnectorsStateError)
    expect(pendingError).toMatchObject({
      resourceId: pendingConnection.id,
      resourceType: "connector_connection",
      state: "pending",
    })
    expect(error).toBeInstanceOf(ConnectorsStateError)
    expect(error).toMatchObject({
      resourceId: connection.id,
      resourceType: "connector_connection",
      state: "unhealthy",
    })
  })

  it("replays complete full syncs idempotently and tombstones missing resources", async () => {
    const { service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const firstSyncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    await Effect.runPromise(
      service.completeSyncJobEffect({
        cursor: {
          key: "full",
          value: {
            complete: true,
          },
        },
        organizationId: connection.organizationId,
        resources: [
          {
            displayName: "Policy.pdf",
            providerResourceId: "drive_file_policy",
            resourceType: "file",
          },
          {
            displayName: "Evidence.pdf",
            providerResourceId: "drive_file_evidence",
            resourceType: "file",
          },
        ],
        syncJobId: firstSyncJob.id,
        tombstoneMissingResources: true,
      })
    )
    const initialResources = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    const policyResource = initialResources.find(
      (resource) => resource.providerResourceId === "drive_file_policy"
    )
    const secondSyncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const completed = await Effect.runPromise(
      service.completeSyncJobEffect({
        cursor: {
          key: "full",
          value: {
            complete: true,
          },
        },
        metadata: {
          complete: true,
        },
        organizationId: connection.organizationId,
        resources: [
          {
            displayName: "Policy.pdf",
            providerResourceId: "drive_file_policy",
            resourceType: "file",
          },
        ],
        syncJobId: secondSyncJob.id,
        tombstoneMissingResources: true,
      })
    )
    const replaySyncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const replayed = await Effect.runPromise(
      service.completeSyncJobEffect({
        cursor: {
          key: "full",
          value: {
            complete: true,
          },
        },
        organizationId: connection.organizationId,
        resources: [
          {
            displayName: "Policy.pdf",
            providerResourceId: "drive_file_policy",
            resourceType: "file",
          },
        ],
        syncJobId: replaySyncJob.id,
        tombstoneMissingResources: true,
      })
    )
    const activeResources = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
        status: "active",
      })
    )
    const deletedResources = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
        status: "deleted",
      })
    )
    const deletedResource = deletedResources[0]
    if (!deletedResource) {
      throw new Error("Expected missing resource to be tombstoned.")
    }
    const fetchDeletedError = await Effect.runPromise(
      Effect.flip(
        service.fetchArtifactEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          externalResourceId: deletedResource.id,
          organizationId: connection.organizationId,
        })
      )
    )

    expect(policyResource).toBeDefined()
    expect(completed.metadataJson).toMatchObject({
      tombstonedResourceCount: 1,
    })
    expect(replayed.metadataJson).toMatchObject({
      tombstonedResourceCount: 0,
    })
    expect(activeResources).toHaveLength(1)
    expect(activeResources[0]).toMatchObject({
      id: policyResource?.id,
      providerResourceId: "drive_file_policy",
    })
    expect(deletedResources.map((resource) => resource.providerResourceId)).toEqual([
      "drive_file_evidence",
    ])
    expect(fetchDeletedError).toBeInstanceOf(ConnectorsStateError)
  })

  it("preserves resources seen on earlier full-sync pages before tombstoning", async () => {
    const { repository, service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const initialSyncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    await Effect.runPromise(
      service.completeSyncJobEffect({
        cursor: {
          key: "full",
          value: {
            complete: true,
            pageToken: null,
          },
        },
        organizationId: connection.organizationId,
        resources: [
          {
            displayName: "Policy.pdf",
            providerResourceId: "drive_file_policy",
            resourceType: "file",
          },
          {
            displayName: "Evidence.pdf",
            providerResourceId: "drive_file_evidence",
            resourceType: "file",
          },
          {
            displayName: "Questionnaire.pdf",
            providerResourceId: "drive_file_questionnaire",
            resourceType: "file",
          },
        ],
        syncJobId: initialSyncJob.id,
        tombstoneMissingResources: true,
      })
    )
    const firstPageSyncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    await Effect.runPromise(
      service.completeSyncJobEffect({
        cursor: {
          key: "full",
          value: {
            complete: false,
            nextPageToken: "page_2",
            pageToken: null,
          },
        },
        organizationId: connection.organizationId,
        resources: [
          {
            displayName: "Policy.pdf",
            providerResourceId: "drive_file_policy",
            resourceType: "file",
          },
        ],
        syncJobId: firstPageSyncJob.id,
      })
    )
    const secondPageSyncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const completed = await Effect.runPromise(
      service.completeSyncJobEffect({
        cursor: {
          key: "full",
          value: {
            complete: true,
            nextPageToken: null,
            pageToken: "page_2",
          },
        },
        organizationId: connection.organizationId,
        resources: [
          {
            displayName: "Evidence.pdf",
            providerResourceId: "drive_file_evidence",
            resourceType: "file",
          },
        ],
        syncJobId: secondPageSyncJob.id,
        tombstoneMissingResources: true,
      })
    )
    const activeResources = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
        status: "active",
      })
    )
    const deletedResources = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
        status: "deleted",
      })
    )
    const cursor = await Effect.runPromise(
      repository.getConnectorSyncCursorEffect({
        connectionId: connection.id,
        cursorKey: "full",
        organizationId: connection.organizationId,
      })
    )

    expect(completed.metadataJson).toMatchObject({
      tombstonedResourceCount: 1,
    })
    expect(activeResources.map((resource) => resource.providerResourceId).sort()).toEqual([
      "drive_file_evidence",
      "drive_file_policy",
    ])
    expect(deletedResources.map((resource) => resource.providerResourceId)).toEqual([
      "drive_file_questionnaire",
    ])
    expect(cursor?.cursorValueJson).toMatchObject({
      complete: true,
      nextPageToken: null,
      pageToken: "page_2",
    })
    expect(cursor?.cursorValueJson).not.toHaveProperty("fullSyncSeenProviderResourceIds")
  })

  it("preserves resources seen across generic full-sync cursor pages", async () => {
    const { repository, service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const initialSyncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    await Effect.runPromise(
      service.completeSyncJobEffect({
        cursor: {
          key: "full",
          value: {
            complete: true,
            position: 300,
          },
        },
        organizationId: connection.organizationId,
        resources: [
          {
            displayName: "Policy.pdf",
            providerResourceId: "drive_file_policy",
            resourceType: "file",
          },
          {
            displayName: "Evidence.pdf",
            providerResourceId: "drive_file_evidence",
            resourceType: "file",
          },
          {
            displayName: "Questionnaire.pdf",
            providerResourceId: "drive_file_questionnaire",
            resourceType: "file",
          },
        ],
        syncJobId: initialSyncJob.id,
        tombstoneMissingResources: true,
      })
    )
    const firstPageSyncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    await Effect.runPromise(
      service.completeSyncJobEffect({
        cursor: {
          key: "full",
          value: {
            complete: false,
            position: 100,
          },
        },
        organizationId: connection.organizationId,
        resources: [
          {
            displayName: "Policy.pdf",
            providerResourceId: "drive_file_policy",
            resourceType: "file",
          },
        ],
        syncJobId: firstPageSyncJob.id,
      })
    )
    const secondPageSyncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        mode: "full",
        organizationId: connection.organizationId,
      })
    )
    const completed = await Effect.runPromise(
      service.completeSyncJobEffect({
        cursor: {
          key: "full",
          value: {
            complete: true,
            position: 200,
          },
        },
        organizationId: connection.organizationId,
        resources: [
          {
            displayName: "Evidence.pdf",
            providerResourceId: "drive_file_evidence",
            resourceType: "file",
          },
        ],
        syncJobId: secondPageSyncJob.id,
        tombstoneMissingResources: true,
      })
    )
    const activeResources = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
        status: "active",
      })
    )
    const deletedResources = await Effect.runPromise(
      service.listExternalResourcesEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
        status: "deleted",
      })
    )
    const cursor = await Effect.runPromise(
      repository.getConnectorSyncCursorEffect({
        connectionId: connection.id,
        cursorKey: "full",
        organizationId: connection.organizationId,
      })
    )

    expect(completed.metadataJson).toMatchObject({
      tombstonedResourceCount: 1,
    })
    expect(activeResources.map((resource) => resource.providerResourceId).sort()).toEqual([
      "drive_file_evidence",
      "drive_file_policy",
    ])
    expect(deletedResources.map((resource) => resource.providerResourceId)).toEqual([
      "drive_file_questionnaire",
    ])
    expect(cursor?.cursorValueJson).toEqual({
      complete: true,
      position: 200,
    })
  })

  it("fails sync jobs when provider sync fails", async () => {
    const { service } = createTestConnectorsService()
    const connection = await createConnection(service, {
      credentialRef: {
        id: "mock_sync_error",
        type: "test_fixture",
      },
      status: "active",
    })
    const error = await Effect.runPromise(
      Effect.flip(
        service.syncConnectionEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          connectionId: connection.id,
          mode: "full",
          organizationId: connection.organizationId,
        })
      )
    )
    const [syncJob] = await Effect.runPromise(
      service.listExternalArtifactsEffect({
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )
    const failedJob = await Effect.runPromise(
      service.getSyncJobEffect({
        organizationId: connection.organizationId,
        syncJobId: "connsync_test_1",
      })
    )

    expect(error).toMatchObject({
      code: "MOCK_SYNC_ERROR",
      operation: "sync",
      providerId: "mock",
    })
    expect(syncJob).toBeUndefined()
    expect(failedJob).toMatchObject({
      errorCode: "MOCK_SYNC_ERROR",
      status: "failed",
    })
  })

  it("records cursor invalidation failures with non-retryable metadata", async () => {
    const { service } = createTestConnectorsService({
      providers: [createCursorInvalidProvider()],
    })
    const connection = await createConnection(service, { status: "active" })

    const error = await Effect.runPromise(
      Effect.flip(
        service.syncConnectionEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          connectionId: connection.id,
          mode: "incremental",
          organizationId: connection.organizationId,
        })
      )
    )
    const failedJob = await Effect.runPromise(
      service.getSyncJobEffect({
        organizationId: connection.organizationId,
        syncJobId: "connsync_test_1",
      })
    )

    expect(error).toMatchObject({
      code: "CONNECTOR_CURSOR_INVALID",
      retryable: false,
    })
    expect(failedJob).toMatchObject({
      errorCode: "CONNECTOR_CURSOR_INVALID",
      status: "failed",
    })
    expect(failedJob.metadataJson).toMatchObject({
      providerBackoffStrategy: "none",
      providerErrorCategory: "cursor_invalid",
      providerRetryable: false,
    })
  })

  it("fails sync jobs when completion validation fails", async () => {
    const { service } = createTestConnectorsService({
      providers: [createInvalidSyncCompletionProvider()],
    })
    const connection = await createConnection(service, { status: "active" })

    const error = await Effect.runPromise(
      Effect.flip(
        service.syncConnectionEffect({
          authorization: createConnectorAuthorization(connection.organizationId),
          connectionId: connection.id,
          mode: "full",
          organizationId: connection.organizationId,
        })
      )
    )
    const failedJob = await Effect.runPromise(
      service.getSyncJobEffect({
        organizationId: connection.organizationId,
        syncJobId: "connsync_test_1",
      })
    )

    expect(error).toBeInstanceOf(ConnectorsInputError)
    expect(failedJob).toMatchObject({
      errorCode: "CONNECTOR_SYNC_COMPLETION_INVALID",
      status: "failed",
    })
    expect(failedJob.errorMessage).toContain("displayName")
    expect(failedJob.metadataJson).toMatchObject({
      syncCompletionErrorType: "ConnectorsInputError",
      syncCompletionFailed: true,
    })
  })

  it("rejects terminal sync transitions and credential-like metadata", async () => {
    const { service } = createTestConnectorsService()
    const connection = await createConnection(service, { status: "active" })
    const syncJob = await Effect.runPromise(
      service.startSyncJobEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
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
          authorization: createConnectorAuthorization("org_connectors"),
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

function createInvalidSyncCompletionProvider(): ConnectorProviderDefinition {
  return {
    checkHealthEffect: () =>
      Effect.succeed({
        healthMessage: "Invalid sync completion fixture provider is reachable.",
        healthStatus: "healthy",
      }),
    displayName: "Invalid sync completion fixture provider",
    fetchArtifactEffect: () =>
      Effect.succeed({
        byteSize: 0,
        contentText: "",
        contentType: "text/plain",
        originalFilename: "Invalid.txt",
        status: "available",
      }),
    id: "mock",
    syncEffect: () =>
      Effect.succeed({
        artifactCount: 0,
        resources: [
          {
            displayName: " ",
            providerResourceId: "invalid_resource",
            resourceType: "file",
          },
        ],
      }),
  }
}
