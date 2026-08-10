import crypto from "node:crypto"

import {
  assertCurrentWorktreeTestDatabaseTarget,
  loadResolvedHarnessEnv,
} from "@repo/harness/testing/env"
import { createRetryableCleanupSlot } from "@repo/harness/testing/cleanup"
import {
  assertTestDatabaseReady,
  cleanupTestDatabaseResources,
  organizationBuilder,
  type CleanupTestDatabaseResourcesInput,
  userBuilder,
} from "@repo/db/testing"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"

type AuthTestingModule = typeof import("../index.js")
type DbClientModule = typeof import("@repo/db/client")
type DbEnvModule = typeof import("@repo/db/env")
type AuthTestRuntimeModule = typeof import("../test-auth.js")
type ReferenceOrganizationModule = typeof import("./reference-organization.js")
type ReferenceOrganizationScenario = Awaited<
  ReturnType<AuthTestingModule["createReferenceOrganizationScenarioForTesting"]>
>

let authTesting: AuthTestingModule
let authTestRuntime: AuthTestRuntimeModule
let dbClient: DbClientModule
let databaseEnv: DbEnvModule
let referenceOrganizationModule: ReferenceOrganizationModule
const cleanupBoundary = createAuthIntegrationCleanupBoundary((resources) =>
  cleanupTestDatabaseResources(dbClient.pool, resources)
)

beforeAll(async () => {
  loadResolvedHarnessEnv()
  ;[authTesting, authTestRuntime, dbClient, databaseEnv, referenceOrganizationModule] =
    await Promise.all([
      import("../index.js"),
      import("../test-auth.js"),
      import("@repo/db/client"),
      import("@repo/db/env"),
      import("./reference-organization.js"),
    ])
  assertCurrentWorktreeTestDatabaseTarget({
    databaseUrl: databaseEnv.env.DATABASE_URL,
  })
  await assertTestDatabaseReady(dbClient.pool)
})

beforeEach(() => cleanupBoundary.run())
afterEach(() => cleanupBoundary.run())
afterAll(() => cleanupBoundary.run())

describe("reference organization testing scenario", () => {
  it("creates the canonical role graph and lazy isolated browser sessions", async () => {
    const scenario = await authTesting.createReferenceOrganizationScenarioForTesting({
      scopeId: createScope("graph"),
    })
    cleanupBoundary.registerScenarioCleanup(scenario.cleanup)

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
    const password = `local-${crypto.randomUUID()}`
    await Promise.all([
      scenario.owner.setPassword(password),
      scenario.admin.setPassword(password),
      scenario.member.setPassword(password),
      scenario.outsider.setPassword(password),
    ])
    const credentials = await dbClient.pool.query<{ password: string | null; user_id: string }>(
      `select "password", "user_id" from "account" where "user_id" = any($1::text[]) order by "user_id"`,
      [userIds]
    )

    expect(credentials.rows).toHaveLength(4)
    expect(
      credentials.rows.every(({ password: hashedPassword }) => hashedPassword !== password)
    ).toBe(true)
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

    await cleanupBoundary.runScenarioCleanup()
    await scenario.cleanup()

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
    cleanupBoundary.registerScenarioCleanup(scenario.cleanup)

    const cookiePromise = scenario.owner.getBrowserSessionCookie()
    const cleanupPromise = cleanupBoundary.runScenarioCleanup()
    await Promise.all([cookiePromise, cleanupPromise])

    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "session" where "user_id" = $1`,
        [scenario.owner.user.id]
      )
    ).resolves.toMatchObject({ rows: [{ count: "0" }] })
  })

  it("waits for an in-flight password write before removing credential state", async () => {
    const scenario = await authTesting.createReferenceOrganizationScenarioForTesting({
      scopeId: createScope("password-race"),
    })
    cleanupBoundary.registerScenarioCleanup(scenario.cleanup)

    const passwordPromise = scenario.owner.setPassword(`local-${crypto.randomUUID()}`)
    const cleanupPromise = cleanupBoundary.runScenarioCleanup()
    await Promise.all([passwordPromise, cleanupPromise])

    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "account" where "user_id" = $1`,
        [scenario.owner.user.id]
      )
    ).resolves.toMatchObject({ rows: [{ count: "0" }] })
  })

  it("rejects concurrent acquisition of one scope without sharing records", async () => {
    const scopeId = createScope("lease")
    const scenario = await authTesting.createReferenceOrganizationScenarioForTesting({ scopeId })
    cleanupBoundary.registerScenarioCleanup(scenario.cleanup)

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
    const directResources = cleanupBoundary.registerDirectResources()
    const organization = await organizationBuilder()
      .id(`authref_org_${scopeId}`)
      .name("Existing Scope Owner")
      .slug(`existing-scope-${scopeId}`)
      .insert(dbClient.db)
    directResources.organizationIds.push(organization.id)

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
  })

  it("cleans acquired records after partial setup failure and preserves the collision", async () => {
    const scopeId = createScope("partial")
    const collidingUserId = `authref_user_owner_${scopeId}`
    const directResources = cleanupBoundary.registerDirectResources()
    const collidingUser = await userBuilder()
      .id(collidingUserId)
      .email(`collision-${scopeId}@example.test`)
      .name("Existing Collision")
      .emailVerified()
      .insert(dbClient.db)
    directResources.userIds.push(collidingUser.id)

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

    await cleanupBoundary.runDirectCleanup()

    const retry = await authTesting.createReferenceOrganizationScenarioForTesting({ scopeId })
    cleanupBoundary.registerScenarioCleanup(retry.cleanup)
    expect(retry.owner.user.id).toBe(collidingUserId)
  })

  it("surfaces both failures and preserves a foreign replacement claim", async () => {
    const scopeId = createScope("cleanup-fail")
    const organizationId = `authref_org_${scopeId}`
    const collidingUserId = `authref_user_owner_${scopeId}`
    const failedAcquisitionResources = cleanupBoundary.registerDirectResources()
    const collidingUser = await userBuilder()
      .id(collidingUserId)
      .email(`cleanup-collision-${scopeId}@example.test`)
      .name("Cleanup Collision")
      .emailVerified()
      .insert(dbClient.db)
    failedAcquisitionResources.userIds.push(collidingUser.id)
    const cleanupFailure = new Error("simulated cleanup failure")

    const failure = await captureFailure(() =>
      referenceOrganizationModule.createReferenceOrganizationScenarioWithRuntimeForTesting(
        { scopeId },
        {
          cleanupResources: async (resources) => {
            failedAcquisitionResources.organizationIds.push(...(resources.organizationIds ?? []))
            failedAcquisitionResources.userIds.push(...(resources.userIds ?? []))
            throw cleanupFailure
          },
          ensureDatabaseReady: async () => undefined,
          getOrganizationHelpers: authTestRuntime.getOrganizationTestHelpersForTesting,
        }
      )
    )

    expect(failure).toBeInstanceOf(AggregateError)
    if (!(failure instanceof AggregateError)) {
      throw new Error("Expected acquisition and cleanup failures to be aggregated.")
    }
    expect(failure.message).toBe(
      "Reference organization acquisition failed and cleanup could not complete."
    )
    expect(failure.errors).toHaveLength(2)
    expect(failure.errors[1]).toBe(cleanupFailure)
    expect(failure.cause).toBe(failure.errors[0])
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

    await cleanupBoundary.runDirectCleanup()

    const replacementResources = cleanupBoundary.registerDirectResources()
    const replacementOrganization = await organizationBuilder()
      .id(organizationId)
      .name("Foreign Replacement Claim")
      .slug(`foreign-replacement-${scopeId}`)
      .insert(dbClient.db)
    replacementResources.organizationIds.push(replacementOrganization.id)

    const replacementFailure = await captureFailure(async () => {
      const replacementAttempt = await authTesting.createReferenceOrganizationScenarioForTesting({
        scopeId,
      })
      cleanupBoundary.registerScenarioCleanup(replacementAttempt.cleanup)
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

    await cleanupBoundary.run()

    const retry = await authTesting.createReferenceOrganizationScenarioForTesting({ scopeId })
    cleanupBoundary.registerScenarioCleanup(retry.cleanup)
    expect(retry.owner.user.id).toBe(collidingUserId)
  })

  it("retains a saved organization before validating a malformed returned record", async () => {
    const scopeId = createScope("malformed-org")
    const organizationId = `authref_org_${scopeId}`
    const helpers = await authTestRuntime.getOrganizationTestHelpersForTesting()
    let cleanedOrganizationIds: string[] = []

    await expect(
      referenceOrganizationModule.createReferenceOrganizationScenarioWithRuntimeForTesting(
        { scopeId },
        {
          cleanupResources: async (resources) => {
            cleanedOrganizationIds = [...(resources.organizationIds ?? [])]
            await cleanupTestDatabaseResources(dbClient.pool, resources)
          },
          ensureDatabaseReady: async () => undefined,
          getOrganizationHelpers: async () => ({
            ...helpers,
            saveOrganization: async (organization) => {
              const savedOrganization = await helpers.saveOrganization(organization)

              return {
                ...savedOrganization,
                slug: undefined,
              }
            },
          }),
        }
      )
    ).rejects.toThrow("Better Auth returned an invalid reference organization record.")

    expect(cleanedOrganizationIds).toEqual([organizationId])
    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "organization" where "id" = $1`,
        [organizationId]
      )
    ).resolves.toMatchObject({ rows: [{ count: "0" }] })
  })

  it("retains a saved user before validating a malformed returned record", async () => {
    const scopeId = createScope("malformed-user")
    const organizationId = `authref_org_${scopeId}`
    const ownerUserId = `authref_user_owner_${scopeId}`
    const helpers = await authTestRuntime.getOrganizationTestHelpersForTesting()
    let cleanedUserIds: string[] = []
    let saveUserCalls = 0

    await expect(
      referenceOrganizationModule.createReferenceOrganizationScenarioWithRuntimeForTesting(
        { scopeId },
        {
          cleanupResources: async (resources) => {
            cleanedUserIds = [...(resources.userIds ?? [])]
            await cleanupTestDatabaseResources(dbClient.pool, resources)
          },
          ensureDatabaseReady: async () => undefined,
          getOrganizationHelpers: async () => ({
            ...helpers,
            saveUser: async (user) => {
              const savedUser = await helpers.saveUser(user)
              saveUserCalls += 1

              if (saveUserCalls === 1) {
                const malformedUser = { ...savedUser }
                Reflect.deleteProperty(malformedUser, "id")
                return malformedUser
              }

              return savedUser
            },
          }),
        }
      )
    ).rejects.toThrow("Better Auth did not preserve the scoped owner user identifier.")

    expect(cleanedUserIds).toEqual([ownerUserId])
    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "user" where "id" = $1`,
        [ownerUserId]
      )
    ).resolves.toMatchObject({ rows: [{ count: "0" }] })
    await expect(
      dbClient.pool.query<{ count: string }>(
        `select count(*)::text as "count" from "organization" where "id" = $1`,
        [organizationId]
      )
    ).resolves.toMatchObject({ rows: [{ count: "0" }] })
  })

  it("retains direct resource cleanup until a later before-test attempt succeeds", async () => {
    const cleanupFailure = new Error("transient direct cleanup failure")
    const observedResources: DirectTestResources[] = []
    let cleanupCanSucceed = false
    let nextTestBodyStarted = false
    const boundary = createAuthIntegrationCleanupBoundary(async (resources) => {
      observedResources.push({
        organizationIds: [...resources.organizationIds],
        userIds: [...resources.userIds],
      })

      if (!cleanupCanSucceed) {
        throw cleanupFailure
      }
    })
    const resources = boundary.registerDirectResources()
    resources.organizationIds.push("retained-organization")
    resources.userIds.push("retained-user")

    await expect(boundary.run()).rejects.toBe(cleanupFailure)
    await expect(
      runBeforeTestBody(boundary, () => {
        nextTestBodyStarted = true
      })
    ).rejects.toBe(cleanupFailure)
    expect(nextTestBodyStarted).toBe(false)

    cleanupCanSucceed = true
    await expect(
      runBeforeTestBody(boundary, () => {
        nextTestBodyStarted = true
      })
    ).resolves.toBeUndefined()

    expect(nextTestBodyStarted).toBe(true)
    expect(observedResources).toEqual([
      {
        organizationIds: ["retained-organization"],
        userIds: ["retained-user"],
      },
      {
        organizationIds: ["retained-organization"],
        userIds: ["retained-user"],
      },
      {
        organizationIds: ["retained-organization"],
        userIds: ["retained-user"],
      },
    ])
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

type DirectTestResources = Required<
  Pick<CleanupTestDatabaseResourcesInput, "organizationIds" | "userIds">
>

function createAuthIntegrationCleanupBoundary(
  cleanupDirectResources: (resources: DirectTestResources) => Promise<void>
) {
  const directResourceCleanup = createRetryableCleanupSlot()
  const scenarioCleanup = createRetryableCleanupSlot()

  return {
    registerDirectResources(): DirectTestResources {
      const resources: DirectTestResources = {
        organizationIds: [],
        userIds: [],
      }

      directResourceCleanup.register(() => cleanupDirectResources(resources))

      return resources
    },
    registerScenarioCleanup(cleanup: () => Promise<void>): void {
      scenarioCleanup.register(cleanup)
    },
    run: () => runCleanupAttempts([() => scenarioCleanup.run(), () => directResourceCleanup.run()]),
    runDirectCleanup: () => directResourceCleanup.run(),
    runScenarioCleanup: () => scenarioCleanup.run(),
  }
}

async function runCleanupAttempts(cleanups: ReadonlyArray<() => Promise<void>>): Promise<void> {
  const results = await Promise.allSettled(cleanups.map((cleanup) => cleanup()))
  const failures: unknown[] = []

  for (const result of results) {
    if (result.status === "rejected") {
      failures.push(result.reason)
    }
  }

  if (failures.length === 1) {
    throw failures[0]
  }

  if (failures.length > 1) {
    throw new AggregateError(failures, "Multiple retained auth integration cleanups failed.")
  }
}

async function runBeforeTestBody(
  boundary: {
    readonly run: () => Promise<void>
  },
  body: () => void
): Promise<void> {
  await boundary.run()
  body()
}
