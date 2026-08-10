import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { createArtifactWorkflowExampleEffect } from "../example.js"
import { cleanupArtifactWorkflowExampleEffect } from "../../../local/cleanup.js"
import { projectResolvedExampleForMaterializationEffect } from "../../../local/projection.js"
import { assertMaterializedArtifactWorkflow } from "./assertions.js"
import {
  createArtifactWorkflowMaterializerTarget,
  materializeArtifactWorkflowExampleEffect,
  type ArtifactWorkflowMaterializerTarget,
  type DbClientModule,
} from "./materialize.js"
import {
  listArtifactWorkflowAuditActionsEffect,
  readMaterializedArtifactWorkflowEffect,
} from "./readback.js"

let dbClient: DbClientModule
let target: ArtifactWorkflowMaterializerTarget

const createdOrganizationIds: string[] = []
const createdUserIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  const [loadedDbClient, databaseEnv, authEnv] = await Promise.all([
    import("@repo/db/client"),
    import("@repo/db/env"),
    import("@repo/auth/env"),
  ])
  dbClient = loadedDbClient
  target = createArtifactWorkflowMaterializerTarget({
    databaseUrl: databaseEnv.env.DATABASE_URL,
    harnessDatabaseName: authEnv.env.HARNESS_DATABASE_NAME ?? "",
    harnessWorkspace: "examples-test-workspace",
    nodeEnv: "test",
  })

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
    userIds: createdUserIds,
  })

  createdOrganizationIds.length = 0
  createdUserIds.length = 0
})

describe("artifact workflow example DB composition", () => {
  it("materializes a coherent artifact-workflow graph through package services", async () => {
    const runId = crypto.randomUUID().replaceAll("-", "").slice(0, 10)
    const sourceExample = await Effect.runPromise(
      createArtifactWorkflowExampleEffect().pipe(Effect.orDie)
    )
    const materialized = await Effect.runPromise(
      materializeArtifactWorkflowExampleEffect({
        dbClient,
        onCreatedOrganizationId: (organizationId) => {
          createdOrganizationIds.push(organizationId)
        },
        onCreatedUserId: (userId) => {
          createdUserIds.push(userId)
        },
        runId,
        sourceResolvedExample: sourceExample.resolvedExample,
        target,
      }).pipe(Effect.orDie)
    )
    const persisted = await Effect.runPromise(
      readMaterializedArtifactWorkflowEffect(materialized).pipe(Effect.orDie)
    )
    const auditActions = await Effect.runPromise(
      listArtifactWorkflowAuditActionsEffect({
        dbClient,
        organizationId: materialized.organization.id,
      })
    )

    assertMaterializedArtifactWorkflow({
      auditActions,
      materialized,
      persisted,
    })
  })

  it("refreshes an existing artifact-workflow graph for the same run id", async () => {
    const runId = crypto.randomUUID().replaceAll("-", "").slice(0, 10)
    const sourceExample = await Effect.runPromise(
      createArtifactWorkflowExampleEffect().pipe(Effect.orDie)
    )

    await Effect.runPromise(
      materializeArtifactWorkflowExampleEffect({
        dbClient,
        onCreatedOrganizationId: (organizationId) => {
          createdOrganizationIds.push(organizationId)
        },
        onCreatedUserId: (userId) => {
          createdUserIds.push(userId)
        },
        runId,
        sourceResolvedExample: sourceExample.resolvedExample,
        target,
      }).pipe(Effect.orDie)
    )

    const materialized = await Effect.runPromise(
      materializeArtifactWorkflowExampleEffect({
        dbClient,
        onCreatedOrganizationId: (organizationId) => {
          createdOrganizationIds.push(organizationId)
        },
        onCreatedUserId: (userId) => {
          createdUserIds.push(userId)
        },
        runId,
        sourceResolvedExample: sourceExample.resolvedExample,
        target,
      }).pipe(Effect.orDie)
    )
    const persisted = await Effect.runPromise(
      readMaterializedArtifactWorkflowEffect(materialized).pipe(Effect.orDie)
    )
    const auditActions = await Effect.runPromise(
      listArtifactWorkflowAuditActionsEffect({
        dbClient,
        organizationId: materialized.organization.id,
      })
    )

    assertMaterializedArtifactWorkflow({
      auditActions,
      materialized,
      persisted,
    })
  })

  it("materializes, cleans up, verifies removal, and skips an idempotent second cleanup", async () => {
    const runId = crypto.randomUUID().replaceAll("-", "").slice(0, 10)
    const sourceExample = await Effect.runPromise(
      createArtifactWorkflowExampleEffect().pipe(Effect.orDie)
    )
    const materialized = await Effect.runPromise(
      materializeArtifactWorkflowExampleEffect({
        dbClient,
        onCreatedOrganizationId: (organizationId) => {
          createdOrganizationIds.push(organizationId)
        },
        onCreatedUserId: (userId) => {
          createdUserIds.push(userId)
        },
        runId,
        sourceResolvedExample: sourceExample.resolvedExample,
        target,
      }).pipe(Effect.orDie)
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const firstCleanup = await Effect.runPromise(
      cleanupArtifactWorkflowExampleEffect({
        dbClient,
        projection,
        runId,
        target,
      })
    )
    const persistedOrganizations = await dbClient.pool.query<{ readonly id: string }>(
      'select "id" from "organization" where "id" = $1',
      [materialized.organization.id]
    )
    const persistedUsers = await dbClient.pool.query<{ readonly id: string }>(
      'select "id" from "user" where "id" = $1',
      [materialized.user.id]
    )
    const secondCleanup = await Effect.runPromise(
      cleanupArtifactWorkflowExampleEffect({
        dbClient,
        projection,
        runId,
        target,
      })
    )

    expect(firstCleanup.counts).toEqual({
      deleted: projection.cleanupHints.length,
      failed: 0,
      skipped: 0,
    })
    expect(persistedOrganizations.rows).toEqual([])
    expect(persistedUsers.rows).toEqual([])
    expect(secondCleanup.counts).toEqual({
      deleted: 0,
      failed: 0,
      skipped: projection.cleanupHints.length,
    })
  })
})
