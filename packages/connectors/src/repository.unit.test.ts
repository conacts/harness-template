import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { createMemoryConnectorsRepository, connectorsTestDate } from "./testing/index.js"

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
})
