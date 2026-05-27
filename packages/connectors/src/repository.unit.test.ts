import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import {
  buildConnectorSyncJobRecord,
  createMemoryConnectorsRepository,
  connectorsTestDate,
} from "./testing/index.js"

describe("connectors memory repository", () => {
  it("upserts external resources by connection and provider resource id", async () => {
    const repository = createMemoryConnectorsRepository()

    const created = await Effect.runPromise(
      repository.upsertConnectorExternalResourceEffect({
        connectionId: "conn_repo",
        displayName: "Policy v1.pdf",
        id: "connres_repo_1",
        organizationId: "org_repo",
        providerId: "mock",
        providerResourceId: "drive_file_policy",
        resourceType: "file",
      })
    )
    const updated = await Effect.runPromise(
      repository.upsertConnectorExternalResourceEffect({
        connectionId: "conn_repo",
        displayName: "Policy v2.pdf",
        id: "connres_repo_2",
        organizationId: "org_repo",
        providerId: "mock",
        providerResourceId: "drive_file_policy",
        providerVersion: "2",
        resourceType: "file",
      })
    )
    const listed = await Effect.runPromise(
      repository.listConnectorExternalResourcesEffect({
        connectionId: "conn_repo",
        limit: 10,
        organizationId: "org_repo",
      })
    )

    expect(updated.id).toBe(created.id)
    expect(updated).toMatchObject({
      displayName: "Policy v2.pdf",
      providerVersion: "2",
    })
    expect(listed).toHaveLength(1)
  })

  it("upserts cursors by connection and cursor key", async () => {
    const repository = createMemoryConnectorsRepository()

    await Effect.runPromise(
      repository.upsertConnectorSyncCursorEffect({
        connectionId: "conn_repo",
        cursorKey: "changes",
        cursorValueJson: {
          pageToken: "first",
        },
        id: "conncursor_repo_1",
        organizationId: "org_repo",
        providerId: "mock",
      })
    )
    const updated = await Effect.runPromise(
      repository.upsertConnectorSyncCursorEffect({
        connectionId: "conn_repo",
        cursorKey: "changes",
        cursorValueJson: {
          pageToken: "second",
        },
        id: "conncursor_repo_2",
        organizationId: "org_repo",
        providerId: "mock",
        updatedAt: connectorsTestDate,
      })
    )

    expect(updated.id).toBe("conncursor_repo_1")
    expect(updated.cursorValueJson).toEqual({
      pageToken: "second",
    })
  })

  it("marks resources missing from a complete full sync as deleted", async () => {
    const repository = createMemoryConnectorsRepository()

    await Effect.runPromise(
      repository.upsertConnectorExternalResourceEffect({
        connectionId: "conn_repo",
        displayName: "Policy.pdf",
        id: "connres_repo_policy",
        organizationId: "org_repo",
        providerId: "mock",
        providerResourceId: "drive_file_policy",
        resourceType: "file",
      })
    )
    await Effect.runPromise(
      repository.upsertConnectorExternalResourceEffect({
        connectionId: "conn_repo",
        displayName: "Evidence.pdf",
        id: "connres_repo_evidence",
        organizationId: "org_repo",
        providerId: "mock",
        providerResourceId: "drive_file_evidence",
        resourceType: "file",
      })
    )

    const deletedCount = await Effect.runPromise(
      repository.markMissingConnectorExternalResourcesDeletedEffect({
        connectionId: "conn_repo",
        organizationId: "org_repo",
        providerId: "mock",
        seenProviderResourceIds: ["drive_file_policy"],
        updatedAt: connectorsTestDate,
      })
    )
    const activeResources = await Effect.runPromise(
      repository.listConnectorExternalResourcesEffect({
        connectionId: "conn_repo",
        limit: 10,
        organizationId: "org_repo",
        status: "active",
      })
    )
    const deletedResources = await Effect.runPromise(
      repository.listConnectorExternalResourcesEffect({
        connectionId: "conn_repo",
        limit: 10,
        organizationId: "org_repo",
        status: "deleted",
      })
    )

    expect(deletedCount).toBe(1)
    expect(activeResources.map((resource) => resource.providerResourceId)).toEqual([
      "drive_file_policy",
    ])
    expect(deletedResources.map((resource) => resource.providerResourceId)).toEqual([
      "drive_file_evidence",
    ])
  })

  it("does not apply terminal sync job updates to stale jobs", async () => {
    const repository = createMemoryConnectorsRepository({
      syncJobs: [
        buildConnectorSyncJobRecord({
          completedAt: connectorsTestDate,
          id: "connsync_completed",
          organizationId: "org_repo",
          status: "completed",
        }),
        buildConnectorSyncJobRecord({
          errorMessage: "Provider failed.",
          failedAt: connectorsTestDate,
          id: "connsync_failed",
          organizationId: "org_repo",
          status: "failed",
        }),
      ],
    })

    const staleFailedUpdate = await Effect.runPromise(
      repository.updateConnectorSyncJobFailedEffect({
        organizationId: "org_repo",
        syncJobId: "connsync_completed",
        values: {
          errorMessage: "Late provider failure.",
          failedAt: connectorsTestDate,
          status: "failed",
        },
      })
    )
    const staleCompletedUpdate = await Effect.runPromise(
      repository.updateConnectorSyncJobCompletedEffect({
        organizationId: "org_repo",
        syncJobId: "connsync_failed",
        values: {
          artifactCount: 0,
          completedAt: connectorsTestDate,
          resourceCount: 0,
          status: "completed",
        },
      })
    )

    expect(staleFailedUpdate).toBeNull()
    expect(staleCompletedUpdate).toBeNull()
  })
})
