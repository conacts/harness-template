import crypto from "node:crypto"

import { cleanupTestDatabaseResources } from "@repo/db/testing"
import * as dbTesting from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { projectResolvedExampleForMaterializationEffect } from "../../../local/projection.js"
import { ExampleInputError } from "../../../errors.js"
import { createReferenceOrganizationExampleEffect } from "../example.js"
import {
  assertDbClientSelectsMaterializerTarget,
  assertDatabaseSelectionsMatch,
  cleanupReferenceOrganizationExampleEffect,
  materializeReferenceOrganizationExampleEffect,
} from "./materialize.js"
import {
  createArtifactWorkflowMaterializerTarget,
  type ArtifactWorkflowMaterializerTarget,
  type DbClientModule,
} from "../../artifact-workflow/testing/materialize.js"

let dbClient: DbClientModule
let target: ArtifactWorkflowMaterializerTarget
const cleanupOrganizationIds: string[] = []
const cleanupUserIds: string[] = []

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
    harnessWorkspace: "examples-reference-test",
    nodeEnv: "test",
  })
  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: cleanupOrganizationIds,
    userIds: cleanupUserIds,
  })
  cleanupOrganizationIds.length = 0
  cleanupUserIds.length = 0
})

describe("reference organization example DB composition", () => {
  it("rejects an invalid independent run ID before materialization", async () => {
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: "valid-source" })
    )

    for (const runId of ["demo-", "demo--1"]) {
      const error = await Effect.runPromise(
        Effect.flip(
          materializeReferenceOrganizationExampleEffect({
            dbClient,
            password: "not-used",
            runId,
            signInUrl: "https://app.example.test/sign-in",
            sourceResolvedExample: source.resolvedExample,
            target,
          })
        )
      )

      expect(error).toBeInstanceOf(ExampleInputError)
      expect(error).toMatchObject({ field: "scopeId" })
    }
  })

  it("rejects a non-reference source with a typed input error before database queries", async () => {
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: "valid-source" })
    )
    const querySpy = vi.spyOn(dbClient.pool, "query")

    try {
      const error = await Effect.runPromise(
        Effect.flip(
          materializeReferenceOrganizationExampleEffect({
            dbClient,
            password: "not-used",
            runId: "valid-run",
            signInUrl: "https://app.example.test/sign-in",
            sourceResolvedExample: {
              ...source.resolvedExample,
              name: "artifact-workflow",
            },
            target,
          })
        )
      )

      expect(error).toBeInstanceOf(ExampleInputError)
      expect(error).toMatchObject({
        field: "sourceResolvedExample.name",
        message: 'Expected source resolved example "reference-organization".',
      })
      expect(querySpy).not.toHaveBeenCalled()
    } finally {
      querySpy.mockRestore()
    }
  })

  it("rejects an invalid cleanup run ID before database queries", async () => {
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: "valid-source" })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(source.resolvedExample)
    )
    const querySpy = vi.spyOn(dbClient.pool, "query")

    try {
      for (const runId of ["INVALID", "a".repeat(33)]) {
        const error = await Effect.runPromise(
          Effect.flip(
            cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
          )
        )

        expect(error).toBeInstanceOf(ExampleInputError)
        expect(error).toMatchObject({ field: "scopeId" })
      }

      expect(querySpy).not.toHaveBeenCalled()
    } finally {
      querySpy.mockRestore()
    }
  })

  it("rejects a supplied database client that does not select the materializer target", async () => {
    const query = vi
      .fn<
        (queryText: string) => Promise<{
          rows: Array<{
            databaseName: string
            serverAddress: string | null
            serverPort: number | null
          }>
        }>
      >()
      .mockResolvedValue({
        rows: [
          {
            databaseName: `${target.harnessDatabaseName}_sibling`,
            serverAddress: "127.0.0.1",
            serverPort: 5433,
          },
        ],
      })

    await expect(
      assertDbClientSelectsMaterializerTarget({ pool: { query } }, target)
    ).rejects.toMatchObject({
      _tag: "ExampleMaterializerTargetError",
      code: "EXAMPLES_MATERIALIZER_DB_CLIENT_MISMATCH",
    })
    expect(query).toHaveBeenCalledTimes(1)
    expect(query).toHaveBeenCalledWith(
      `select current_database() as "databaseName", inet_server_addr()::text as "serverAddress", inet_server_port() as "serverPort"`
    )
  })

  it("rejects database clients that select the same name on different servers", () => {
    expect(() => {
      assertDatabaseSelectionsMatch(
        {
          databaseName: target.harnessDatabaseName,
          serverAddress: "127.0.0.1",
          serverPort: 5433,
        },
        {
          databaseName: target.harnessDatabaseName,
          serverAddress: "127.0.0.2",
          serverPort: 5433,
        }
      )
    }).toThrow(
      expect.objectContaining({
        _tag: "ExampleMaterializerTargetError",
        code: "EXAMPLES_MATERIALIZER_DB_CLIENT_MISMATCH",
      })
    )
  })

  it("rejects a cleanup database client connected to a sibling server", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const siblingQuery = vi.fn<
      (queryText: string) => Promise<{
        rows: Array<{
          databaseName: string
          serverAddress: string | null
          serverPort: number | null
        }>
      }>
    >(() =>
      Promise.resolve({
        rows: [
          {
            databaseName: target.harnessDatabaseName,
            serverAddress: "203.0.113.10",
            serverPort: 5433,
          },
        ],
      })
    )
    const siblingDbClient: DbClientModule = {
      ...dbClient,
      pool: new Proxy(dbClient.pool, {
        get: (pool, property, receiver): unknown => {
          if (property === "query") {
            return siblingQuery
          }

          const value: unknown = Reflect.get(pool, property, receiver)
          return value
        },
      }),
    }

    await expect(
      Effect.runPromise(
        cleanupReferenceOrganizationExampleEffect({
          dbClient: siblingDbClient,
          projection,
          runId,
          target,
        })
      )
    ).rejects.toMatchObject({
      _tag: "ExampleMaterializerTargetError",
      code: "EXAMPLES_MATERIALIZER_DB_CLIENT_MISMATCH",
    })
    expect(siblingQuery).toHaveBeenCalledTimes(1)
    expect(siblingQuery).toHaveBeenCalledWith(
      `select current_database() as "databaseName", inet_server_addr()::text as "serverAddress", inet_server_port() as "serverPort"`
    )
  })

  it("creates hashed credentials, refreshes explicitly, and cleans up idempotently", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialize = (replaceExisting: boolean) =>
      Effect.runPromise(
        materializeReferenceOrganizationExampleEffect({
          dbClient,
          password,
          replaceExisting,
          runId,
          signInUrl: "https://app.example.test/sign-in",
          sourceResolvedExample: source.resolvedExample,
          target,
        })
      )

    const first = await materialize(false)
    const refreshed = await materialize(true)
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(refreshed.resolvedExample)
    )

    expect(refreshed.workspaceId).not.toBe(first.workspaceId)
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "workspace" where "id" = $1`, [
        first.workspaceId,
      ])
    ).resolves.toMatchObject({ rows: [] })
    await expect(
      dbClient.pool.query<{ role: string; user_id: string }>(
        `select "role", "user_id" from "member" where "organization_id" = $1 order by "role", "user_id"`,
        [identity.organization.id]
      )
    ).resolves.toMatchObject({
      rows: [
        { role: "admin", user_id: identity.admin.id },
        { role: "member", user_id: identity.member.id },
        { role: "owner", user_id: identity.owner.id },
      ],
    })
    const credentials = await dbClient.pool.query<{
      password: string | null
      provider_id: string
      user_id: string
    }>(
      `select "password", "provider_id", "user_id" from "account" where "user_id" = any($1::text[]) order by "user_id"`,
      [cleanupUserIds]
    )
    expect(credentials.rows).toHaveLength(4)
    expect(credentials.rows.every((account) => account.provider_id === "credential")).toBe(true)
    expect(credentials.rows.every((account) => account.password !== null)).toBe(true)
    expect(credentials.rows.every((account) => account.password !== password)).toBe(true)
    expect(refreshed.resolvedExample.metadata.values).not.toHaveProperty("password")

    const firstCleanup = await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )
    const secondCleanup = await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )

    expect(firstCleanup.counts).toEqual({ deleted: 9, failed: 0, skipped: 0 })
    expect(firstCleanup.deleted.map((resource) => resource.resourceKey)).toEqual(
      [...projection.cleanupHints]
        .sort((left, right) => {
          const orderDifference = left.order - right.order

          return orderDifference === 0
            ? left.resourceKey.localeCompare(right.resourceKey)
            : orderDifference
        })
        .map((hint) => hint.resourceKey)
    )
    expect(secondCleanup.counts).toEqual({ deleted: 0, failed: 0, skipped: 9 })
    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "user" where "id" = any($1::text[])`,
        [cleanupUserIds]
      )
    ).resolves.toMatchObject({ rows: [{ count: "0" }] })
  })

  it("rejects replacement when the prior organization contains unreceipted resources", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const first = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(first.resolvedExample)
    )
    const additionalWorkspaceId = `workspace_reference_replacement_${runId}`
    await dbClient.pool.query(
      `insert into "workspace" ("id", "organization_id", "name", "slug")
      values ($1, $2, $3, $4)`,
      [
        additionalWorkspaceId,
        identity.organization.id,
        "Operator Workspace",
        `operator-workspace-${runId}`,
      ]
    )

    const error = await Effect.runPromise(
      Effect.flip(
        materializeReferenceOrganizationExampleEffect({
          dbClient,
          password,
          replaceExisting: true,
          runId,
          signInUrl: "https://app.example.test/sign-in",
          sourceResolvedExample: source.resolvedExample,
          target,
        })
      )
    )

    expect(error).toMatchObject({
      _tag: "ExampleCleanupInputError",
      code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
      resourceKey: `organization:${identity.organization.id}`,
    })
    await expect(
      dbClient.pool.query<{ id: string }>(
        `select "id" from "workspace" where "id" = any($1::text[]) order by "id"`,
        [[additionalWorkspaceId, first.workspaceId]]
      )
    ).resolves.toMatchObject({
      rows: [{ id: additionalWorkspaceId }, { id: first.workspaceId }].sort((left, right) =>
        left.id.localeCompare(right.id)
      ),
    })

    await dbClient.pool.query(`delete from "workspace" where "id" = $1`, [additionalWorkspaceId])
    await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )
  })

  it("rejects unsupported cleanup hints before deleting reference resources", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const unsupportedProjection = {
      ...projection,
      cleanupHints: projection.cleanupHints.map((hint, index) =>
        index === 0 ? { ...hint, operation: "archive" as const } : hint
      ),
    }
    const error = await Effect.runPromise(
      Effect.flip(
        cleanupReferenceOrganizationExampleEffect({
          dbClient,
          projection: unsupportedProjection,
          runId,
          target,
        })
      )
    )

    expect(error).toMatchObject({
      _tag: "ExampleCleanupInputError",
      code: "EXAMPLES_CLEANUP_OPERATION_UNSUPPORTED",
      resourceKey: unsupportedProjection.cleanupHints[0]?.resourceKey,
    })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "organization" where "id" = $1`, [
        identity.organization.id,
      ])
    ).resolves.toMatchObject({ rows: [{ id: identity.organization.id }] })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "workspace" where "id" = $1`, [
        materialized.workspaceId,
      ])
    ).resolves.toMatchObject({ rows: [{ id: materialized.workspaceId }] })

    await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )
  })

  it("rejects reference receipts without one delete hint per created resource", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const omittedResource = projection.resources[0]

    if (omittedResource === undefined) {
      throw new Error("Expected the materialized receipt to include resources.")
    }

    const incompleteProjection = {
      ...projection,
      cleanupHints: projection.cleanupHints.filter(
        (hint) => hint.resourceKey !== omittedResource.resourceKey
      ),
      resources: projection.resources.map((resource) =>
        resource.resourceKey === omittedResource.resourceKey
          ? { ...resource, lifecycle: "referenced" as const }
          : resource
      ),
    }
    const error = await Effect.runPromise(
      Effect.flip(
        cleanupReferenceOrganizationExampleEffect({
          dbClient,
          projection: incompleteProjection,
          runId,
          target,
        })
      )
    )

    expect(error).toMatchObject({
      _tag: "ExampleCleanupInputError",
      code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
    })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "organization" where "id" = $1`, [
        identity.organization.id,
      ])
    ).resolves.toMatchObject({ rows: [{ id: identity.organization.id }] })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "workspace" where "id" = $1`, [
        materialized.workspaceId,
      ])
    ).resolves.toMatchObject({ rows: [{ id: materialized.workspaceId }] })

    await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )
  })

  it("cleans remaining receipt-owned resources after partial graph mutation", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )

    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const removedMember = projection.resources.find(
      (resource) => resource.resourceType === "member"
    )

    if (removedMember === undefined) {
      throw new Error("Expected the materialized receipt to include a membership.")
    }
    await dbClient.pool.query(`delete from "workspace" where "id" = $1`, [materialized.workspaceId])
    await dbClient.pool.query(`delete from "member" where "id" = $1`, [removedMember.resourceId])

    const cleanup = await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )

    expect(cleanup.counts).toEqual({ deleted: 7, failed: 0, skipped: 2 })
    expect(cleanup.skipped.map((resource) => resource.resourceKey).sort()).toEqual(
      [`member:${removedMember.resourceId}`, `workspace:${materialized.workspaceId}`].sort()
    )
    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "user" where "id" = any($1::text[])`,
        [cleanupUserIds]
      )
    ).resolves.toMatchObject({ rows: [{ count: "0" }] })
  })

  it("cleans active browser sessions owned by receipt actors", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const sessionId = `session_reference_owner_${runId}`
    await dbClient.pool.query(
      `insert into "session" (
        "id",
        "expires_at",
        "token",
        "user_id",
        "active_organization_id"
      ) values ($1, now() + interval '1 hour', $2, $3, $4)`,
      [sessionId, `token-reference-owner-${runId}`, identity.owner.id, identity.organization.id]
    )

    const cleanup = await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )

    expect(cleanup.counts).toEqual({ deleted: 9, failed: 0, skipped: 0 })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "session" where "id" = $1`, [sessionId])
    ).resolves.toMatchObject({ rows: [] })
  })

  it("rejects active reference sessions owned by users outside the receipt", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const externalUserId = `user_reference_external_${runId}`
    const externalSessionId = `session_reference_external_${runId}`
    cleanupUserIds.push(externalUserId)
    await dbClient.pool.query(`insert into "user" ("id", "name", "email") values ($1, $2, $3)`, [
      externalUserId,
      "External Session User",
      `${externalUserId}@example.test`,
    ])
    await dbClient.pool.query(
      `insert into "session" (
        "id",
        "expires_at",
        "token",
        "user_id",
        "active_organization_id"
      ) values ($1, now() + interval '1 hour', $2, $3, $4)`,
      [
        externalSessionId,
        `token-reference-external-${runId}`,
        externalUserId,
        identity.organization.id,
      ]
    )

    const error = await Effect.runPromise(
      Effect.flip(
        cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
      )
    )

    expect(error).toMatchObject({
      _tag: "ExampleCleanupInputError",
      code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
      resourceKey: `session:${externalSessionId}`,
    })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "organization" where "id" = $1`, [
        identity.organization.id,
      ])
    ).resolves.toMatchObject({ rows: [{ id: identity.organization.id }] })

    await dbClient.pool.query(`delete from "session" where "id" = $1`, [externalSessionId])
    await dbClient.pool.query(`delete from "user" where "id" = $1`, [externalUserId])
    await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )
  })

  it("reports ownership-preflight query failures without deleting receipt resources", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const failingDbClient: DbClientModule = {
      ...dbClient,
      pool: new Proxy(dbClient.pool, {
        get: (pool, property, receiver): unknown => {
          if (property === "connect") {
            return async () => {
              const client = await pool.connect()

              return new Proxy(client, {
                get: (connectedClient, clientProperty, clientReceiver): unknown => {
                  const value: unknown = Reflect.get(
                    connectedClient,
                    clientProperty,
                    clientReceiver
                  )

                  if (clientProperty === "query" && typeof value === "function") {
                    return (...args: unknown[]) => {
                      const [queryText] = args

                      if (
                        typeof queryText === "string" &&
                        queryText.startsWith(
                          `select "id", "organization_id", "user_id" from "member"`
                        )
                      ) {
                        return Promise.reject(
                          new Error("simulated ownership-preflight interruption")
                        )
                      }

                      const queryResult: unknown = Reflect.apply(value, connectedClient, args)
                      return queryResult
                    }
                  }

                  return typeof value === "function" ? value.bind(connectedClient) : value
                },
              })
            }
          }

          const value: unknown = Reflect.get(pool, property, receiver)
          return typeof value === "function" ? value.bind(pool) : value
        },
      }),
    }
    const cleanup = await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({
        dbClient: failingDbClient,
        projection,
        runId,
        target,
      })
    )

    expect(cleanup.counts).toEqual({ deleted: 0, failed: 9, skipped: 0 })
    expect(cleanup.failed.map((resource) => resource.resourceKey)).toEqual(
      [...projection.cleanupHints]
        .sort((left, right) => {
          const orderDifference = left.order - right.order

          return orderDifference === 0
            ? left.resourceKey.localeCompare(right.resourceKey)
            : orderDifference
        })
        .map((hint) => hint.resourceKey)
    )
    expect(
      cleanup.failed.every(
        (resource) =>
          resource.code === "EXAMPLES_CLEANUP_RESOURCE_PREFLIGHT_FAILED" &&
          resource.message ===
            "Failed to inspect a materialized reference-organization resource before cleanup." &&
          resource.status === "failed"
      )
    ).toBe(true)

    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "organization" where "id" = $1`, [
        identity.organization.id,
      ])
    ).resolves.toMatchObject({ rows: [{ id: identity.organization.id }] })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "workspace" where "id" = $1`, [
        materialized.workspaceId,
      ])
    ).resolves.toMatchObject({ rows: [{ id: materialized.workspaceId }] })
  })

  it("rejects an expanded organization before deleting receipt-owned resources", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const additionalWorkspaceId = `workspace_reference_additional_${runId}`
    await dbClient.pool.query(
      `insert into "workspace" ("id", "organization_id", "name", "slug")
      values ($1, $2, $3, $4)`,
      [
        additionalWorkspaceId,
        identity.organization.id,
        "Additional Workspace",
        `reference-additional-${runId}`,
      ]
    )

    const error = await Effect.runPromise(
      Effect.flip(
        cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
      )
    )

    expect(error).toMatchObject({
      _tag: "ExampleCleanupInputError",
      code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
      resourceKey: `workspace:${additionalWorkspaceId}`,
    })
    await expect(
      dbClient.pool.query<{ id: string }>(
        `select "id" from "workspace" where "id" = any($1::text[]) order by "id"`,
        [[additionalWorkspaceId, materialized.workspaceId]]
      )
    ).resolves.toMatchObject({
      rows: [{ id: additionalWorkspaceId }, { id: materialized.workspaceId }].sort((left, right) =>
        left.id.localeCompare(right.id)
      ),
    })

    await dbClient.pool.query(`delete from "workspace" where "id" = $1`, [additionalWorkspaceId])
    await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )
  })

  it("rejects workspace audit history created after materialization", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const laterAuditEventId = `audit_reference_workspace_updated_${runId}`
    await dbClient.pool.query(
      `insert into "audit_event" (
        "id",
        "organization_id",
        "actor_type",
        "actor_id",
        "action",
        "resource_type",
        "resource_id",
        "outcome"
      ) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        laterAuditEventId,
        identity.organization.id,
        "user",
        identity.owner.id,
        "workspace.updated",
        "workspace",
        materialized.workspaceId,
        "success",
      ]
    )

    const error = await Effect.runPromise(
      Effect.flip(
        cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
      )
    )

    expect(error).toMatchObject({
      _tag: "ExampleCleanupInputError",
      code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
      resourceKey: `audit_event:${laterAuditEventId}`,
    })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "audit_event" where "id" = $1`, [
        laterAuditEventId,
      ])
    ).resolves.toMatchObject({ rows: [{ id: laterAuditEventId }] })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "organization" where "id" = $1`, [
        identity.organization.id,
      ])
    ).resolves.toMatchObject({ rows: [{ id: identity.organization.id }] })

    await dbClient.pool.query(`delete from "audit_event" where "id" = $1`, [laterAuditEventId])
    await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )
  })

  it("rejects additional user-owned accounts and API keys before cleanup", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const additionalAccountId = `account_reference_additional_${runId}`
    await dbClient.pool.query(
      `insert into "account" ("id", "user_id", "account_id", "provider_id")
      values ($1, $2, $3, $4)`,
      [additionalAccountId, identity.owner.id, `external-${runId}`, "example-provider"]
    )

    const accountError = await Effect.runPromise(
      Effect.flip(
        cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
      )
    )

    expect(accountError).toMatchObject({
      _tag: "ExampleCleanupInputError",
      code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
      resourceKey: `account:${additionalAccountId}`,
    })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "account" where "id" = $1`, [
        additionalAccountId,
      ])
    ).resolves.toMatchObject({ rows: [{ id: additionalAccountId }] })

    await dbClient.pool.query(`delete from "account" where "id" = $1`, [additionalAccountId])
    const additionalApiKeyId = `apikey_reference_additional_${runId}`
    await dbClient.pool.query(
      `insert into "apikey" ("id", "key", "reference_id") values ($1, $2, $3)`,
      [additionalApiKeyId, `reference-key-${runId}`, identity.organization.id]
    )

    const apiKeyError = await Effect.runPromise(
      Effect.flip(
        cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
      )
    )

    expect(apiKeyError).toMatchObject({
      _tag: "ExampleCleanupInputError",
      code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
      resourceKey: `apikey:${additionalApiKeyId}`,
    })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "organization" where "id" = $1`, [
        identity.organization.id,
      ])
    ).resolves.toMatchObject({ rows: [{ id: identity.organization.id }] })

    await dbClient.pool.query(`delete from "apikey" where "id" = $1`, [additionalApiKeyId])
    await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )
  })

  it("rejects receipt actors that belong to an organization outside the receipt", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const externalOrganizationId = `organization_reference_external_${runId}`
    const externalMemberId = `member_reference_external_${runId}`
    cleanupOrganizationIds.push(externalOrganizationId)
    await dbClient.pool.query(
      `insert into "organization" ("id", "name", "slug") values ($1, $2, $3)`,
      [externalOrganizationId, "External Organization", `reference-external-${runId}`]
    )
    await dbClient.pool.query(
      `insert into "member" ("id", "organization_id", "user_id", "role")
      values ($1, $2, $3, $4)`,
      [externalMemberId, externalOrganizationId, identity.owner.id, "member"]
    )

    const error = await Effect.runPromise(
      Effect.flip(
        cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
      )
    )

    expect(error).toMatchObject({
      _tag: "ExampleCleanupInputError",
      code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
      resourceKey: `member:${externalMemberId}`,
    })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "member" where "id" = $1`, [
        externalMemberId,
      ])
    ).resolves.toMatchObject({ rows: [{ id: externalMemberId }] })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "organization" where "id" = $1`, [
        identity.organization.id,
      ])
    ).resolves.toMatchObject({ rows: [{ id: identity.organization.id }] })

    await dbClient.pool.query(`delete from "member" where "id" = $1`, [externalMemberId])
    await dbClient.pool.query(`delete from "organization" where "id" = $1`, [
      externalOrganizationId,
    ])
    await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )
  })

  it("rejects other records owned by a receipt actor before cleanup", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const storageObjectId = `storage_reference_external_${runId}`
    await dbClient.pool.query(
      `insert into "storage_object" (
        "id",
        "owner_type",
        "owner_id",
        "created_by_user_id",
        "provider",
        "bucket",
        "object_key",
        "content_type",
        "byte_size",
        "status",
        "visibility",
        "purpose"
      ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        storageObjectId,
        "user",
        identity.owner.id,
        identity.owner.id,
        "local_fake",
        "reference-test",
        `external/${runId}.txt`,
        "text/plain",
        1,
        "available",
        "private",
        "upload",
      ]
    )

    const error = await Effect.runPromise(
      Effect.flip(
        cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
      )
    )

    expect(error).toMatchObject({
      _tag: "ExampleCleanupInputError",
      code: "EXAMPLES_CLEANUP_SCOPE_INVALID",
      resourceKey: `storage_object:${storageObjectId}`,
    })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "storage_object" where "id" = $1`, [
        storageObjectId,
      ])
    ).resolves.toMatchObject({ rows: [{ id: storageObjectId }] })
    await expect(
      dbClient.pool.query<{ id: string }>(`select "id" from "organization" where "id" = $1`, [
        identity.organization.id,
      ])
    ).resolves.toMatchObject({ rows: [{ id: identity.organization.id }] })

    await dbClient.pool.query(`delete from "storage_object" where "id" = $1`, [storageObjectId])
    await Effect.runPromise(
      cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
    )
  })

  it("locks reference-owned write scopes across the final preflight and cleanup", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const cleanupImplementation = dbTesting.cleanupTestDatabaseResources
    const concurrentClient = await dbClient.pool.connect()
    const concurrentApiKeyId = `apikey_reference_concurrent_${runId}`
    const concurrentMemberId = `member_reference_concurrent_${runId}`
    await concurrentClient.query("set lock_timeout = '100ms'")
    const cleanupSpy = vi
      .spyOn(dbTesting, "cleanupTestDatabaseResources")
      .mockImplementationOnce(async (database, cleanupInput) => {
        await expect(
          concurrentClient.query(
            `insert into "member" ("id", "organization_id", "user_id", "role")
            values ($1, $2, $3, $4)`,
            [concurrentMemberId, identity.organization.id, identity.outsider.id, "member"]
          )
        ).rejects.toMatchObject({ code: "55P03" })
        await expect(
          concurrentClient.query(
            `insert into "apikey" ("id", "key", "reference_id") values ($1, $2, $3)`,
            [concurrentApiKeyId, `concurrent-reference-key-${runId}`, identity.organization.id]
          )
        ).rejects.toMatchObject({ code: "55P03" })
        await cleanupImplementation(database, cleanupInput)
      })

    try {
      const cleanup = await Effect.runPromise(
        cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
      )

      expect(cleanup.counts).toEqual({ deleted: 9, failed: 0, skipped: 0 })
      await expect(
        dbClient.pool.query<{ id: string }>(`select "id" from "member" where "id" = $1`, [
          concurrentMemberId,
        ])
      ).resolves.toMatchObject({ rows: [] })
      await expect(
        dbClient.pool.query<{ id: string }>(`select "id" from "apikey" where "id" = $1`, [
          concurrentApiKeyId,
        ])
      ).resolves.toMatchObject({ rows: [] })
    } finally {
      cleanupSpy.mockRestore()
      concurrentClient.release()
    }
  })

  it("rolls back and returns ordered failures after database cleanup is interrupted", async () => {
    const runId = `ref-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const source = await Effect.runPromise(
      createReferenceOrganizationExampleEffect({ scopeId: runId })
    )
    const identity = source.identity
    cleanupOrganizationIds.push(identity.organization.id)
    cleanupUserIds.push(
      identity.owner.id,
      identity.admin.id,
      identity.member.id,
      identity.outsider.id
    )
    const materialized = await Effect.runPromise(
      materializeReferenceOrganizationExampleEffect({
        dbClient,
        password,
        runId,
        signInUrl: "https://app.example.test/sign-in",
        sourceResolvedExample: source.resolvedExample,
        target,
      })
    )
    const projection = await Effect.runPromise(
      projectResolvedExampleForMaterializationEffect(materialized.resolvedExample)
    )
    const removedMember = projection.resources.find(
      (resource) => resource.resourceType === "member"
    )

    if (removedMember === undefined) {
      throw new Error("Expected the materialized receipt to include a membership.")
    }

    const cleanupSpy = vi
      .spyOn(dbTesting, "cleanupTestDatabaseResources")
      .mockImplementationOnce(async (database) => {
        await database.query('delete from "workspace" where "id" = any($1::text[])', [
          [materialized.workspaceId],
        ])
        await database.query('delete from "member" where "id" = any($1::text[])', [
          [removedMember.resourceId],
        ])
        throw new Error("simulated database interruption")
      })

    try {
      const cleanup = await Effect.runPromise(
        cleanupReferenceOrganizationExampleEffect({ dbClient, projection, runId, target })
      )
      const orderedResourceKeys = [...projection.cleanupHints]
        .sort((left, right) => {
          const orderDifference = left.order - right.order

          return orderDifference === 0
            ? left.resourceKey.localeCompare(right.resourceKey)
            : orderDifference
        })
        .map((hint) => hint.resourceKey)
      expect(cleanup.counts).toEqual({ deleted: 0, failed: 9, skipped: 0 })
      expect(cleanup.deleted).toEqual([])
      expect(cleanup.failed.map((resource) => resource.resourceKey)).toEqual(orderedResourceKeys)
      expect(
        cleanup.failed.every(
          (resource) =>
            resource.code === "EXAMPLES_CLEANUP_RESOURCE_DELETE_FAILED" &&
            resource.message ===
              "Failed to delete a materialized reference-organization resource." &&
            resource.status === "failed"
        )
      ).toBe(true)
    } finally {
      cleanupSpy.mockRestore()
    }
  })
})
