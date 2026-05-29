import { Effect } from "effect"
import { afterEach, beforeAll, describe, it } from "vitest"

import { cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { createArtifactWorkflowExampleEffect } from "../example.js"
import { assertMaterializedArtifactWorkflow } from "./assertions.js"
import {
  createArtifactWorkflowMaterializerTarget,
  materializeArtifactWorkflowExampleEffect,
  type DbClientModule,
} from "./materialize.js"
import {
  listArtifactWorkflowAuditActionsEffect,
  readMaterializedArtifactWorkflowEffect,
} from "./readback.js"

let dbClient: DbClientModule
const target = createArtifactWorkflowMaterializerTarget({
  databaseUrl: "postgres://local:test@127.0.0.1:5432/harness_examples_test",
  harnessWorkspace: "examples-test-workspace",
  nodeEnv: "test",
})

const createdOrganizationIds: string[] = []
const createdUserIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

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
})
