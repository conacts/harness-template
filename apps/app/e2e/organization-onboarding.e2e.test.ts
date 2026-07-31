import crypto from "node:crypto"

import {
  assertTestDatabaseReady,
  cleanupTestDatabaseResources,
  userBuilder,
} from "@repo/db/testing"
import {
  assertCurrentWorktreeTestDatabaseTarget,
  loadResolvedHarnessEnv,
} from "@repo/harness/testing/env"
import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { z } from "zod"

import { env as appEnv } from "../env"
import { createBrowserSession } from "../test-support/browser-session"

const organizationOnboardingE2eEnvSchema = z.object({
  HARNESS_API_URL: z.url(),
  HARNESS_APP_URL: z.url(),
  HARNESS_BROWSER_PROFILE: z.string().min(1),
})

type AuthTestingModule = typeof import("@repo/auth/testing")
type DbClientModule = typeof import("@repo/db/client")
type DbEnvModule = typeof import("@repo/db/env")

let authTesting: AuthTestingModule
let dbClient: DbClientModule
let databaseEnv: DbEnvModule
const organizationIds: string[] = []
const organizationSlugs: string[] = []
const userIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  ;[authTesting, dbClient, databaseEnv] = await Promise.all([
    import("@repo/auth/testing"),
    import("@repo/db/client"),
    import("@repo/db/env"),
  ])
  assertCurrentWorktreeTestDatabaseTarget({
    databaseUrl: databaseEnv.env.DATABASE_URL,
  })
  await assertTestDatabaseReady(dbClient.pool)
})

afterEach(async () => {
  if (organizationSlugs.length > 0) {
    const discoveredOrganizations = await dbClient.pool.query<{ id: string }>(
      `select "id" from "organization" where "slug" = any($1::text[])`,
      [organizationSlugs]
    )
    organizationIds.push(...discoveredOrganizations.rows.map(({ id }) => id))
  }

  await cleanupTestDatabaseResources(dbClient.pool, { organizationIds, userIds })
  organizationIds.length = 0
  organizationSlugs.length = 0
  userIds.length = 0
})

describe("organization onboarding", () => {
  it("creates an owner organization through the app proxy and refreshes into the protected shell", async () => {
    const env = readOrganizationOnboardingE2eEnv()
    const suffix = crypto.randomUUID().replaceAll("-", "")
    const user = await userBuilder()
      .id(`user_organization_onboarding_${suffix}`)
      .email(`organization-onboarding-${suffix}@example.test`)
      .name("Organization Onboarding User")
      .emailVerified()
      .insert(dbClient.db)
    userIds.push(user.id)

    const cookie = await authTesting.createBrowserSessionCookieForTesting({
      userId: user.id,
    })
    const organizationName = "Browser Onboarding Organization"
    const organizationSlug = `browser-onboarding-${suffix}`
    organizationSlugs.push(organizationSlug)
    const browser = createBrowserSession(env, `organization-onboarding-${suffix}`)

    try {
      await browser.setCookie(cookie)
      await browser.open("/")
      await browser.waitForText("Create your organization")
      await browser.fill("Organization name", organizationName)
      await browser.fill("Organization URL", organizationSlug)
      await browser.clickButton("Create organization")
      await browser.waitForText("No workspaces yet")
      await browser.waitForText("Organization Created")
      await expect(browser.hasText(organizationName)).resolves.toBe(true)
      await expect(browser.hasFrameworkError()).resolves.toBe(false)
      await expect(browser.readPageErrors()).resolves.toEqual([])
    } finally {
      await browser.close()
    }

    const organizations = await dbClient.pool.query<{ id: string; name: string }>(
      `select "id", "name" from "organization" where "slug" = $1`,
      [organizationSlug]
    )
    expect(organizations.rows).toHaveLength(1)
    const organization = organizations.rows[0]

    if (organization === undefined) {
      throw new Error("Organization onboarding did not persist an organization.")
    }

    expect(organization.name).toBe(organizationName)
    expect(organization.id.length).toBeGreaterThan(0)
    const organizationId = organization.id

    organizationIds.push(organizationId)
    await expect(
      dbClient.pool.query<{ role: string }>(
        `select "role" from "member" where "organization_id" = $1 and "user_id" = $2`,
        [organizationId, user.id]
      )
    ).resolves.toMatchObject({ rows: [{ role: "owner" }] })
    await expect(
      dbClient.pool.query<{ active_organization_id: string }>(
        `select "active_organization_id" from "session" where "user_id" = $1`,
        [user.id]
      )
    ).resolves.toMatchObject({ rows: [{ active_organization_id: organizationId }] })
    await expect(
      dbClient.pool.query<{
        action: string
        actor_id: string
        outcome: string
        resource_id: string
      }>(
        `select "action", "actor_id", "outcome", "resource_id"
           from "audit_event"
           where "organization_id" = $1 and "action" = $2`,
        [organizationId, "organization.created"]
      )
    ).resolves.toMatchObject({
      rows: [
        {
          action: "organization.created",
          actor_id: user.id,
          outcome: "success",
          resource_id: organizationId,
        },
      ],
    })
  }, 90_000)
})

function readOrganizationOnboardingE2eEnv() {
  const parsed = organizationOnboardingE2eEnvSchema.safeParse(appEnv)

  if (parsed.success) {
    return parsed.data
  }

  throw new Error(
    "Organization onboarding e2e requires HARNESS_APP_URL, HARNESS_API_URL, and HARNESS_BROWSER_PROFILE."
  )
}
