import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { organization } from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { createDrizzleConnectorsRepository } from "./repository/index.js"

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

describe("connectors repository integration", () => {
  it("persists the connector lifecycle records", async () => {
    const organizationRecord = await createTestOrganization("repo")
    const repository = createDrizzleConnectorsRepository(dbClient.db)
    const suffix = crypto.randomUUID().slice(0, 8)
    const connection = await Effect.runPromise(
      repository.createConnectorConnectionEffect({
        credentialRefId: `fixture_credential_${suffix}`,
        credentialRefType: "test_fixture",
        displayName: "Repository Drive",
        id: `conn_repo_${suffix}`,
        organizationId: organizationRecord.id,
        providerId: "mock",
        status: "active",
      })
    )
    const syncJob = await Effect.runPromise(
      repository.createConnectorSyncJobEffect({
        connectionId: connection.id,
        cursorKey: "changes",
        id: `connsync_repo_${suffix}`,
        mode: "incremental",
        organizationId: organizationRecord.id,
        providerId: "mock",
      })
    )
    const cursor = await Effect.runPromise(
      repository.upsertConnectorSyncCursorEffect({
        connectionId: connection.id,
        cursorKey: "changes",
        cursorValueJson: {
          nextPageToken: "repo_page",
        },
        id: `conncursor_repo_${suffix}`,
        organizationId: organizationRecord.id,
        providerId: "mock",
      })
    )
    const resource = await Effect.runPromise(
      repository.upsertConnectorExternalResourceEffect({
        byteSize: 256,
        connectionId: connection.id,
        displayName: "Repository Evidence.txt",
        id: `connres_repo_${suffix}`,
        mimeType: "text/plain",
        organizationId: organizationRecord.id,
        providerId: "mock",
        providerResourceId: `provider_file_${suffix}`,
        resourceType: "file",
      })
    )
    const artifact = await Effect.runPromise(
      repository.createConnectorExternalArtifactEffect({
        byteSize: 256,
        connectionId: connection.id,
        contentType: "text/plain",
        externalResourceId: resource.id,
        id: `connart_repo_${suffix}`,
        kind: "source",
        organizationId: organizationRecord.id,
        providerId: "mock",
        syncJobId: syncJob.id,
      })
    )
    const listedResources = await Effect.runPromise(
      repository.listConnectorExternalResourcesEffect({
        connectionId: connection.id,
        limit: 10,
        organizationId: organizationRecord.id,
      })
    )
    const listedArtifacts = await Effect.runPromise(
      repository.listConnectorExternalArtifactsEffect({
        externalResourceId: resource.id,
        limit: 10,
        organizationId: organizationRecord.id,
      })
    )
    const completedSyncJob = await Effect.runPromise(
      repository.updateConnectorSyncJobCompletedEffect({
        organizationId: organizationRecord.id,
        syncJobId: syncJob.id,
        values: {
          artifactCount: 1,
          completedAt: new Date(),
          resourceCount: 1,
          status: "completed",
        },
      })
    )
    const staleFailedUpdate = await Effect.runPromise(
      repository.updateConnectorSyncJobFailedEffect({
        organizationId: organizationRecord.id,
        syncJobId: syncJob.id,
        values: {
          errorMessage: "Late provider failure.",
          failedAt: new Date(),
          status: "failed",
        },
      })
    )

    expect(connection.organizationId).toBe(organizationRecord.id)
    expect(syncJob.status).toBe("running")
    expect(completedSyncJob?.status).toBe("completed")
    expect(staleFailedUpdate).toBeNull()
    expect(cursor.cursorValueJson).toEqual({
      nextPageToken: "repo_page",
    })
    expect(listedResources.map((record) => record.id)).toEqual([resource.id])
    expect(listedArtifacts.map((record) => record.id)).toEqual([artifact.id])
  })
})

async function createTestOrganization(label: string) {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_connectors_${label}_${runId}`,
    slug: `connectors-${label}-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)

  return organizationRecord
}
