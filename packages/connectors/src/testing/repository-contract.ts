import assert from "node:assert/strict"

import { Effect } from "effect"

import type { ConnectorsRepository } from "../repository.js"
import { connectorsTestDate } from "./types.js"

export type ConnectorsRepositoryContractInput = {
  readonly idPrefix: string
  readonly organizationId: string
  readonly repository: ConnectorsRepository
}

export async function runConnectorsRepositoryContract(
  input: ConnectorsRepositoryContractInput
): Promise<void> {
  const id = (label: string) => `${input.idPrefix}_${label}`
  const organizationId = input.organizationId
  const createdAt = connectorsTestDate
  const updatedAt = new Date(connectorsTestDate.getTime() + 1_000)

  const connection = await Effect.runPromise(
    input.repository.createConnectorConnectionEffect({
      createdAt,
      credentialRefId: id("credential"),
      credentialRefType: "test_fixture",
      displayName: "Repository Contract Drive",
      id: id("connection"),
      organizationId,
      providerId: "mock",
      status: "active",
      updatedAt: createdAt,
    })
  )
  const duplicateConnectionError = await Effect.runPromise(
    Effect.flip(
      input.repository.createConnectorConnectionEffect({
        credentialRefId: id("credential"),
        credentialRefType: "test_fixture",
        displayName: "Duplicate Repository Contract Drive",
        id: id("connection_duplicate"),
        organizationId,
        providerId: "mock",
        status: "active",
      })
    )
  )
  const listedConnections = await Effect.runPromise(
    input.repository.listConnectorConnectionsEffect({
      limit: 10,
      organizationId,
      providerId: "mock",
      status: "active",
    })
  )
  const healthCheckedConnection = await Effect.runPromise(
    input.repository.updateConnectorConnectionHealthEffect({
      connectionId: connection.id,
      organizationId,
      values: {
        healthMessage: "Repository contract health check passed.",
        healthStatus: "healthy",
        lastHealthCheckedAt: updatedAt,
        status: "active",
        updatedAt,
      },
    })
  )

  assert.equal(connection.organizationId, organizationId)
  assert.equal(duplicateConnectionError._tag, "ConnectorsConflictError")
  assert.deepEqual(
    listedConnections.map((record) => record.id),
    [connection.id]
  )
  assert.equal(healthCheckedConnection?.healthStatus, "healthy")

  const syncJob = await Effect.runPromise(
    input.repository.createConnectorSyncJobEffect({
      connectionId: connection.id,
      createdAt,
      cursorKey: "changes",
      id: id("sync_job_completed"),
      mode: "incremental",
      organizationId,
      providerId: "mock",
      updatedAt: createdAt,
    })
  )
  const completedSyncJob = await Effect.runPromise(
    input.repository.updateConnectorSyncJobCompletedEffect({
      organizationId,
      syncJobId: syncJob.id,
      values: {
        artifactCount: 1,
        completedAt: updatedAt,
        resourceCount: 2,
        status: "completed",
        updatedAt,
      },
    })
  )
  const staleFailedUpdate = await Effect.runPromise(
    input.repository.updateConnectorSyncJobFailedEffect({
      organizationId,
      syncJobId: syncJob.id,
      values: {
        errorMessage: "Late provider failure.",
        failedAt: updatedAt,
        status: "failed",
        updatedAt,
      },
    })
  )
  const failingSyncJob = await Effect.runPromise(
    input.repository.createConnectorSyncJobEffect({
      connectionId: connection.id,
      createdAt,
      id: id("sync_job_failed"),
      mode: "full",
      organizationId,
      providerId: "mock",
      updatedAt: createdAt,
    })
  )
  const failedSyncJob = await Effect.runPromise(
    input.repository.updateConnectorSyncJobFailedEffect({
      organizationId,
      syncJobId: failingSyncJob.id,
      values: {
        errorCode: "PROVIDER_FAILED",
        errorMessage: "Provider failed.",
        failedAt: updatedAt,
        status: "failed",
        updatedAt,
      },
    })
  )
  const staleCompletedUpdate = await Effect.runPromise(
    input.repository.updateConnectorSyncJobCompletedEffect({
      organizationId,
      syncJobId: failingSyncJob.id,
      values: {
        artifactCount: 0,
        completedAt: updatedAt,
        resourceCount: 0,
        status: "completed",
        updatedAt,
      },
    })
  )

  assert.equal(completedSyncJob?.status, "completed")
  assert.equal(staleFailedUpdate, null)
  assert.equal(failedSyncJob?.status, "failed")
  assert.equal(staleCompletedUpdate, null)

  const cursor = await Effect.runPromise(
    input.repository.upsertConnectorSyncCursorEffect({
      connectionId: connection.id,
      createdAt,
      cursorKey: "changes",
      cursorValueJson: {
        pageToken: "first",
      },
      id: id("cursor_first"),
      organizationId,
      providerId: "mock",
      updatedAt: createdAt,
    })
  )
  const updatedCursor = await Effect.runPromise(
    input.repository.upsertConnectorSyncCursorEffect({
      connectionId: connection.id,
      cursorKey: "changes",
      cursorValueJson: {
        pageToken: "second",
      },
      id: id("cursor_second"),
      organizationId,
      providerId: "mock",
      updatedAt,
    })
  )
  const fetchedCursor = await Effect.runPromise(
    input.repository.getConnectorSyncCursorEffect({
      connectionId: connection.id,
      cursorKey: "changes",
      organizationId,
    })
  )

  assert.equal(updatedCursor.id, cursor.id)
  assert.deepEqual(fetchedCursor?.cursorValueJson, {
    pageToken: "second",
  })

  const policyResource = await Effect.runPromise(
    input.repository.upsertConnectorExternalResourceEffect({
      byteSize: 256,
      connectionId: connection.id,
      createdAt,
      displayName: "Policy v1.md",
      id: id("resource_policy_first"),
      lastSeenAt: createdAt,
      mimeType: "text/markdown",
      organizationId,
      providerId: "mock",
      providerResourceId: id("provider_policy"),
      resourceType: "file",
      status: "active",
      updatedAt: createdAt,
    })
  )
  const updatedPolicyResource = await Effect.runPromise(
    input.repository.upsertConnectorExternalResourceEffect({
      byteSize: 512,
      connectionId: connection.id,
      displayName: "Policy v2.md",
      id: id("resource_policy_second"),
      lastSeenAt: updatedAt,
      mimeType: "text/markdown",
      organizationId,
      providerId: "mock",
      providerResourceId: id("provider_policy"),
      providerVersion: "2",
      resourceType: "file",
      status: "active",
      updatedAt,
    })
  )
  const evidenceResource = await Effect.runPromise(
    input.repository.upsertConnectorExternalResourceEffect({
      connectionId: connection.id,
      createdAt,
      displayName: "Evidence.md",
      id: id("resource_evidence"),
      lastSeenAt: createdAt,
      mimeType: "text/markdown",
      organizationId,
      providerId: "mock",
      providerResourceId: id("provider_evidence"),
      resourceType: "file",
      status: "active",
      updatedAt: createdAt,
    })
  )
  const artifact = await Effect.runPromise(
    input.repository.createConnectorExternalArtifactEffect({
      byteSize: 512,
      checksumSha256: "sha256_contract",
      connectionId: connection.id,
      contentType: "text/markdown",
      createdAt,
      externalResourceId: updatedPolicyResource.id,
      fetchedAt: createdAt,
      id: id("artifact_policy"),
      kind: "source",
      organizationId,
      originalFilename: "Policy v2.md",
      providerId: "mock",
      providerVersion: "2",
      status: "available",
      syncJobId: syncJob.id,
      updatedAt: createdAt,
    })
  )
  const listedArtifacts = await Effect.runPromise(
    input.repository.listConnectorExternalArtifactsEffect({
      externalResourceId: updatedPolicyResource.id,
      limit: 10,
      organizationId,
      syncJobId: syncJob.id,
    })
  )
  const fetchedArtifact = await Effect.runPromise(
    input.repository.getConnectorExternalArtifactEffect({
      externalArtifactId: artifact.id,
      organizationId,
    })
  )
  const tombstonedCount = await Effect.runPromise(
    input.repository.markMissingConnectorExternalResourcesDeletedEffect({
      connectionId: connection.id,
      organizationId,
      providerId: "mock",
      seenProviderResourceIds: [id("provider_policy")],
      updatedAt,
    })
  )
  const tombstonedAgainCount = await Effect.runPromise(
    input.repository.markMissingConnectorExternalResourcesDeletedEffect({
      connectionId: connection.id,
      organizationId,
      providerId: "mock",
      seenProviderResourceIds: [id("provider_policy")],
      updatedAt,
    })
  )
  const activeResources = await Effect.runPromise(
    input.repository.listConnectorExternalResourcesEffect({
      connectionId: connection.id,
      limit: 10,
      organizationId,
      status: "active",
    })
  )
  const deletedResources = await Effect.runPromise(
    input.repository.listConnectorExternalResourcesEffect({
      connectionId: connection.id,
      limit: 10,
      organizationId,
      status: "deleted",
    })
  )

  assert.equal(updatedPolicyResource.id, policyResource.id)
  assert.equal(updatedPolicyResource.displayName, "Policy v2.md")
  assert.equal(fetchedArtifact?.id, artifact.id)
  assert.deepEqual(
    listedArtifacts.map((record) => record.id),
    [artifact.id]
  )
  assert.equal(tombstonedCount, 1)
  assert.equal(tombstonedAgainCount, 0)
  assert.deepEqual(activeResources.map((record) => record.providerResourceId).sort(), [
    id("provider_policy"),
  ])
  assert.deepEqual(deletedResources.map((record) => record.providerResourceId).sort(), [
    evidenceResource.providerResourceId,
  ])
}
