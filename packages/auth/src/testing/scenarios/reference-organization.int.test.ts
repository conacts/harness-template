import crypto from "node:crypto"

import {
  assertTestDatabaseReady,
  cleanupTestDatabaseResources,
  organizationBuilder,
  userBuilder,
} from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

type AuthTestingModule = typeof import("../index.js")
type DbClientModule = typeof import("@repo/db/client")
type ReferenceOrganizationModule = typeof import("./reference-organization.js")
type ReferenceOrganizationScenario = Awaited<
  ReturnType<AuthTestingModule["createReferenceOrganizationScenarioForTesting"]>
>

let authTesting: AuthTestingModule
let dbClient: DbClientModule
let referenceOrganizationModule: ReferenceOrganizationModule
let scenarioToCleanup: ReferenceOrganizationScenario | undefined

beforeAll(async () => {
  loadResolvedHarnessEnv()
  ;[authTesting, dbClient, referenceOrganizationModule] = await Promise.all([
    import("../index.js"),
    import("@repo/db/client"),
    import("./reference-organization.js"),
  ])
  await assertTestDatabaseReady(dbClient.pool)
})

afterEach(async () => {
  const scenario = scenarioToCleanup
  scenarioToCleanup = undefined
  await scenario?.cleanup()
})

describe("reference organization testing scenario", () => {
  it("creates the canonical role graph and lazy isolated browser sessions", async () => {
    const scenario = await authTesting.createReferenceOrganizationScenarioForTesting({
      scopeId: createScope("graph"),
    })
    scenarioToCleanup = scenario

    await expect(
      dbClient.pool.query<{ id: string; name: string; slug: string }>(
        `select "id", "name", "slug" from "organization" where "id" = $1`,
        [scenario.organization.id]
      )
    ).resolves.toMatchObject({
      rows: [scenario.organization],
    })

    const memberships = await dbClient.pool.query<{
      id: string
      organization_id: string
      role: string
      user_id: string
    }>(
      `select "id", "organization_id", "role", "user_id" from "member" where "organization_id" = $1 order by "role", "user_id"`,
      [scenario.organization.id]
    )

    expect(memberships.rows).toEqual(
      [scenario.admin.membership, scenario.member.membership, scenario.owner.membership]
        .map((membership) => ({
          id: membership.id,
          organization_id: membership.organizationId,
          role: membership.role,
          user_id: membership.userId,
        }))
        .sort((left, right) =>
          `${left.role}:${left.user_id}`.localeCompare(`${right.role}:${right.user_id}`)
        )
    )
    expect(memberships.rows.some(({ user_id }) => user_id === scenario.outsider.user.id)).toBe(
      false
    )

    const userIds = referenceUserIds(scenario)
    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "session" where "user_id" = any($1::text[])`,
        [userIds]
      )
    ).resolves.toMatchObject({ rows: [{ count: "0" }] })

    const [adminCookie] = await Promise.all([
      scenario.admin.getBrowserSessionCookie(),
      scenario.admin.getBrowserSessionCookie(),
    ])
    const outsiderCookie = await scenario.outsider.getBrowserSessionCookie()

    expect(typeof adminCookie).toBe("string")
    expect(typeof outsiderCookie).toBe("string")
    expect(JSON.stringify(scenario)).not.toMatch(/cookie|header|session|token/i)

    await expect(
      dbClient.pool.query<{
        active_organization_id: string | null
        user_id: string
      }>(
        `select "active_organization_id", "user_id" from "session" where "user_id" = any($1::text[]) order by "user_id"`,
        [[scenario.admin.user.id, scenario.outsider.user.id]]
      )
    ).resolves.toMatchObject({
      rows: [
        {
          active_organization_id: scenario.organization.id,
          user_id: scenario.admin.user.id,
        },
        {
          active_organization_id: null,
          user_id: scenario.outsider.user.id,
        },
      ].sort((left, right) => left.user_id.localeCompare(right.user_id)),
    })

    await scenario.cleanup()
    await scenario.cleanup()
    scenarioToCleanup = undefined

    await expect(scenario.member.getBrowserSessionCookie()).rejects.toThrow(
      "Reference organization sessions are unavailable after cleanup starts."
    )
    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "user" where "id" = any($1::text[])`,
        [userIds]
      )
    ).resolves.toMatchObject({ rows: [{ count: "0" }] })
    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "organization" where "id" = $1`,
        [scenario.organization.id]
      )
    ).resolves.toMatchObject({ rows: [{ count: "0" }] })
  })

  it("waits for an in-flight lazy login before removing all session state", async () => {
    const scenario = await authTesting.createReferenceOrganizationScenarioForTesting({
      scopeId: createScope("race"),
    })
    scenarioToCleanup = scenario

    const cookiePromise = scenario.owner.getBrowserSessionCookie()
    const cleanupPromise = scenario.cleanup()
    await Promise.all([cookiePromise, cleanupPromise])
    scenarioToCleanup = undefined

    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "session" where "user_id" = $1`,
        [scenario.owner.user.id]
      )
    ).resolves.toMatchObject({ rows: [{ count: "0" }] })
  })

  it("rejects concurrent acquisition of one scope without sharing records", async () => {
    const scopeId = createScope("lease")
    const scenario = await authTesting.createReferenceOrganizationScenarioForTesting({ scopeId })
    scenarioToCleanup = scenario

    await expect(
      authTesting.createReferenceOrganizationScenarioForTesting({ scopeId })
    ).rejects.toThrow(`Reference organization scope "${scopeId}" is already active.`)

    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "user" where "id" = any($1::text[])`,
        [referenceUserIds(scenario)]
      )
    ).resolves.toMatchObject({ rows: [{ count: "4" }] })
  })

  it("treats an existing database scope claim as owned by another process", async () => {
    const scopeId = createScope("claimed")
    const organization = await organizationBuilder()
      .id(`authref_org_${scopeId}`)
      .name("Existing Scope Owner")
      .slug(`existing-scope-${scopeId}`)
      .insert(dbClient.db)

    try {
      await expect(
        authTesting.createReferenceOrganizationScenarioForTesting({ scopeId })
      ).rejects.toBeInstanceOf(Error)
      await expect(
        dbClient.pool.query<{ name: string }>(`select "name" from "organization" where "id" = $1`, [
          organization.id,
        ])
      ).resolves.toMatchObject({ rows: [{ name: "Existing Scope Owner" }] })
      await expect(
        dbClient.pool.query<{ count: string }>(
          `select count(*)::text as "count" from "user" where "id" = any($1::text[])`,
          [referenceUserIdsForScope(scopeId)]
        )
      ).resolves.toMatchObject({ rows: [{ count: "0" }] })
    } finally {
      await cleanupTestDatabaseResources(dbClient.pool, {
        organizationIds: [organization.id],
      })
    }
  })

  it("cleans acquired records after partial setup failure and preserves the collision", async () => {
    const scopeId = createScope("partial")
    const collidingUserId = `authref_user_owner_${scopeId}`
    const collidingUser = await userBuilder()
      .id(collidingUserId)
      .email(`collision-${scopeId}@example.test`)
      .name("Existing Collision")
      .emailVerified()
      .insert(dbClient.db)

    try {
      await expect(
        authTesting.createReferenceOrganizationScenarioForTesting({ scopeId })
      ).rejects.toBeInstanceOf(Error)

      await expect(
        dbClient.pool.query<{ count: string }>(
          `select count(*)::text as "count" from "organization" where "id" = $1`,
          [`authref_org_${scopeId}`]
        )
      ).resolves.toMatchObject({ rows: [{ count: "0" }] })
      await expect(
        dbClient.pool.query<{ name: string }>(`select "name" from "user" where "id" = $1`, [
          collidingUser.id,
        ])
      ).resolves.toMatchObject({ rows: [{ name: "Existing Collision" }] })
    } finally {
      await cleanupTestDatabaseResources(dbClient.pool, {
        userIds: [collidingUser.id],
      })
    }

    const retry = await authTesting.createReferenceOrganizationScenarioForTesting({ scopeId })
    scenarioToCleanup = retry
    expect(retry.owner.user.id).toBe(collidingUserId)
  })

  it("surfaces both failures and preserves a foreign replacement claim", async () => {
    const scopeId = createScope("cleanup-fail")
    const organizationId = `authref_org_${scopeId}`
    const collidingUserId = `authref_user_owner_${scopeId}`
    const collidingUser = await userBuilder()
      .id(collidingUserId)
      .email(`cleanup-collision-${scopeId}@example.test`)
      .name("Cleanup Collision")
      .emailVerified()
      .insert(dbClient.db)
    const cleanupFailure = new Error("simulated cleanup failure")
    let failedCleanupCanRetry = false

    try {
      const failure = await captureFailure(() =>
        referenceOrganizationModule.createReferenceOrganizationScenarioWithRuntimeForTesting(
          { scopeId },
          {
            cleanupResources: async (resources) => {
              if (!failedCleanupCanRetry) {
                throw cleanupFailure
              }

              await cleanupTestDatabaseResources(dbClient.pool, resources)
            },
            ensureDatabaseReady: async () => undefined,
          }
        )
      )

      expect(failure).toBeInstanceOf(AggregateError)
      const aggregate = failure as AggregateError
      expect(aggregate.message).toBe(
        "Reference organization acquisition failed and cleanup could not complete."
      )
      expect(aggregate.errors).toHaveLength(2)
      expect(aggregate.errors[1]).toBe(cleanupFailure)
      expect(aggregate.cause).toBe(aggregate.errors[0])
      await expect(
        dbClient.pool.query<{ name: string }>(`select "name" from "organization" where "id" = $1`, [
          organizationId,
        ])
      ).resolves.toMatchObject({ rows: [{ name: "Harness Reference Organization" }] })
      await expect(
        dbClient.pool.query<{ name: string }>(`select "name" from "user" where "id" = $1`, [
          collidingUser.id,
        ])
      ).resolves.toMatchObject({ rows: [{ name: "Cleanup Collision" }] })

      const blockedRetry = await captureFailure(() =>
        authTesting.createReferenceOrganizationScenarioForTesting({ scopeId })
      )
      expect(blockedRetry).toBeInstanceOf(Error)
      expect(String(blockedRetry)).not.toContain("already active")
      await expect(
        dbClient.pool.query<{ name: string }>(`select "name" from "organization" where "id" = $1`, [
          organizationId,
        ])
      ).resolves.toMatchObject({ rows: [{ name: "Harness Reference Organization" }] })
      await expect(
        dbClient.pool.query<{ count: string }>(
          `select count(*)::text as "count" from "user" where "id" = any($1::text[])`,
          [referenceUserIdsForScope(scopeId)]
        )
      ).resolves.toMatchObject({ rows: [{ count: "1" }] })
    } finally {
      await cleanupTestDatabaseResources(dbClient.pool, {
        organizationIds: [organizationId],
        userIds: [collidingUser.id],
      })
      failedCleanupCanRetry = true
    }

    const replacementOrganization = await organizationBuilder()
      .id(organizationId)
      .name("Foreign Replacement Claim")
      .slug(`foreign-replacement-${scopeId}`)
      .insert(dbClient.db)
    let replacementAttempt: ReferenceOrganizationScenario | undefined

    try {
      const replacementFailure = await captureFailure(async () => {
        replacementAttempt = await authTesting.createReferenceOrganizationScenarioForTesting({
          scopeId,
        })
      })

      expect(replacementFailure).toBeInstanceOf(Error)
      await expect(
        dbClient.pool.query<{ name: string }>(`select "name" from "organization" where "id" = $1`, [
          replacementOrganization.id,
        ])
      ).resolves.toMatchObject({ rows: [{ name: "Foreign Replacement Claim" }] })
      await expect(
        dbClient.pool.query<{ count: string }>(
          `select count(*)::text as "count" from "user" where "id" = any($1::text[])`,
          [referenceUserIdsForScope(scopeId)]
        )
      ).resolves.toMatchObject({ rows: [{ count: "0" }] })
    } finally {
      await replacementAttempt?.cleanup()
      await cleanupTestDatabaseResources(dbClient.pool, {
        organizationIds: [replacementOrganization.id],
      })
    }

    const retry = await authTesting.createReferenceOrganizationScenarioForTesting({ scopeId })
    scenarioToCleanup = retry
    expect(retry.owner.user.id).toBe(collidingUserId)
  })

  it("rejects a stale sibling database even when the inherited database name agrees", () => {
    const currentDatabaseUrl = process.env.DATABASE_URL

    if (!currentDatabaseUrl) {
      throw new Error("Reference organization integration test requires DATABASE_URL.")
    }

    const staleDatabaseName = "harness_stale_sibling"
    const staleDatabaseUrl = new URL(currentDatabaseUrl)
    staleDatabaseUrl.pathname = `/${staleDatabaseName}`
    const previousHarnessDatabaseName = process.env.HARNESS_DATABASE_NAME
    process.env.HARNESS_DATABASE_NAME = staleDatabaseName

    try {
      expect(() =>
        referenceOrganizationModule.assertReferenceOrganizationDatabaseTarget({
          databaseUrl: staleDatabaseUrl.toString(),
        })
      ).toThrow(
        "Reference organization fixtures require the harness-selected worktree database. Run `pnpm db:setup` before DB-backed tests."
      )
    } finally {
      if (previousHarnessDatabaseName === undefined) {
        delete process.env.HARNESS_DATABASE_NAME
      } else {
        process.env.HARNESS_DATABASE_NAME = previousHarnessDatabaseName
      }
    }
  })

  it("rejects unsafe or ambiguous scope identifiers before acquiring resources", async () => {
    for (const scopeId of ["UPPERCASE", "contains spaces", "../outside", "a".repeat(33)]) {
      await expect(
        authTesting.createReferenceOrganizationScenarioForTesting({ scopeId })
      ).rejects.toThrow(
        "Reference organization scopeId must contain 1-32 lowercase letters, numbers, or hyphens."
      )
    }
  })
})

function createScope(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`
}

function referenceUserIds(scenario: ReferenceOrganizationScenario): string[] {
  return [
    scenario.admin.user.id,
    scenario.member.user.id,
    scenario.outsider.user.id,
    scenario.owner.user.id,
  ]
}

function referenceUserIdsForScope(scopeId: string): string[] {
  return ["admin", "member", "outsider", "owner"].map((actor) => `authref_user_${actor}_${scopeId}`)
}

async function captureFailure(operation: () => Promise<unknown>): Promise<unknown> {
  try {
    await operation()
    return undefined
  } catch (cause) {
    return cause
  }
}
