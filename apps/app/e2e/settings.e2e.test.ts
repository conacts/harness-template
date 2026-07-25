import crypto from "node:crypto"

import {
  assertTestDatabaseReady,
  cleanupTestDatabaseResources,
  memberBuilder,
  organizationBuilder,
  userBuilder,
} from "@repo/db/testing"
import { createRetryableCleanupSlot } from "@repo/harness/testing/cleanup"
import {
  assertCurrentWorktreeTestDatabaseTarget,
  loadResolvedHarnessEnv,
} from "@repo/harness/testing/env"
import { createProxyServer } from "next/experimental/testmode/proxy"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { z } from "zod"

import { env as appEnv } from "../env"
import { createBrowserSession } from "../test-support/browser-session"

const settingsE2eEnvSchema = z.object({
  HARNESS_API_URL: z.url(),
  HARNESS_APP_URL: z.url(),
  HARNESS_BROWSER_PROFILE: z.string().min(1),
})

type DbClientModule = typeof import("@repo/db/client")
type DbEnvModule = typeof import("@repo/db/env")
type AuthTestingModule = typeof import("@repo/auth/testing")

let dbClient: DbClientModule
let databaseEnv: DbEnvModule
let authTesting: AuthTestingModule
let settingsE2eSetupComplete = false
const referenceOrganizationCleanup = createRetryableCleanupSlot()
const organizationIds: string[] = []
const userIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  ;[dbClient, databaseEnv, authTesting] = await Promise.all([
    import("@repo/db/client"),
    import("@repo/db/env"),
    import("@repo/auth/testing"),
  ])
  assertCurrentWorktreeTestDatabaseTarget({
    databaseUrl: databaseEnv.env.DATABASE_URL,
  })
  await assertTestDatabaseReady(dbClient.pool)
  settingsE2eSetupComplete = true
})

beforeEach(cleanupSettingsE2eResources)
afterEach(cleanupSettingsE2eResources)
afterAll(cleanupSettingsE2eResources)

describe("application settings", () => {
  it("persists settings, organization access, and API-key lifecycle changes", async () => {
    const env = readSettingsE2eEnv()
    const suffix = crypto.randomUUID().replaceAll("-", "")
    const scenario = await authTesting.createReferenceOrganizationScenarioForTesting({
      scopeId: suffix,
    })
    referenceOrganizationCleanup.register(scenario.cleanup)
    const { admin, member, organization } = scenario
    const adminCookie = await admin.getBrowserSessionCookie()
    const memberCookie = await member.getBrowserSessionCookie()

    const adminBrowser = createBrowserSession(env, `settings-admin-${suffix}`)
    const memberBrowser = createBrowserSession(env, `settings-member-${suffix}`)

    try {
      await adminBrowser.setCookie(adminCookie)
      await adminBrowser.open("/settings")
      await adminBrowser.waitForText("Settings")
      await expect(adminBrowser.readInputValue("#account-name")).resolves.toBe("Reference Admin")
      await expect(adminBrowser.readInputValue("#organization-name")).resolves.toBe(
        "Harness Reference Organization"
      )

      await adminBrowser.fill("Display name", "Persisted Settings Admin")
      await adminBrowser.clickButton("Save account")
      await adminBrowser.waitForText("Account profile updated.")
      await adminBrowser.fill("Organization name", "Persisted Settings Organization")
      await adminBrowser.clickButton("Save organization")
      await adminBrowser.waitForText("Organization profile updated.")
      await adminBrowser.reload()
      await adminBrowser.waitForText("Settings")

      await expect(adminBrowser.readInputValue("#account-name")).resolves.toBe(
        "Persisted Settings Admin"
      )
      await expect(adminBrowser.readInputValue("#organization-name")).resolves.toBe(
        "Persisted Settings Organization"
      )
      await adminBrowser.waitForText("Reference Member")
      await adminBrowser.fill("Email address", `invitee-${suffix}@example.test`)
      await adminBrowser.select("#invitation-role", "member")
      await adminBrowser.clickButton("Send invitation")
      await adminBrowser.waitForText("Invitation sent.")
      await adminBrowser.waitForText(`invitee-${suffix}@example.test`)
      await adminBrowser.reload()
      await adminBrowser.waitForText(`invitee-${suffix}@example.test`)
      await adminBrowser.waitForText("Pending")
      await expect(adminBrowser.hasFrameworkError()).resolves.toBe(false)
      await adminBrowser.fill("Key name", "Settings browser key")
      await adminBrowser.clickButton("Create API key")
      await adminBrowser.waitForText("Copy this secret now")
      await adminBrowser.waitForText("Settings browser key")
      await adminBrowser.check("#api-key-secret-acknowledged")
      await adminBrowser.clickButton("Dismiss secret")
      await adminBrowser.clickButtonByText("Edit")
      await adminBrowser.waitForText("Only changed settings are submitted.")
      await adminBrowser.fillSelector('[id^="api-key-edit-name-"]', "Updated settings browser key")
      await adminBrowser.clickButton("Save key changes")
      await adminBrowser.waitForText("API key updated.")
      await adminBrowser.waitForText("Updated settings browser key")
      await adminBrowser.clickButtonByText("Revoke")
      await adminBrowser.waitForText("Revoke key")
      await adminBrowser.clickButtonByText("Revoke key")
      await adminBrowser.waitForText("API key revoked.")
      await adminBrowser.reload()
      await adminBrowser.waitForText("Revoked")
      await expect(adminBrowser.hasText("Copy this secret now")).resolves.toBe(false)

      await memberBrowser.setCookie(memberCookie)
      await memberBrowser.open("/settings")
      await memberBrowser.waitForText(
        "Your member role can view this profile but cannot update it."
      )
      await memberBrowser.waitForText("Your member role can view members but cannot change access.")
      await memberBrowser.waitForText("Your member role cannot create or manage invitations.")
      await expect(memberBrowser.isDisabled("#organization-name")).resolves.toBe(true)
      await expect(memberBrowser.isButtonDisabled("Save organization")).resolves.toBe(true)
      await expect(memberBrowser.hasText(`invitee-${suffix}@example.test`)).resolves.toBe(false)
      await memberBrowser.waitForText(
        "Your member role can view API key metadata but cannot create, update, or revoke keys."
      )
      await expect(memberBrowser.hasText("Updated settings browser key")).resolves.toBe(true)
      await expect(memberBrowser.hasText("Create API key")).resolves.toBe(false)
      await expect(memberBrowser.isButtonDisabled("Edit")).resolves.toBe(true)
      await expect(
        memberBrowser.postJsonStatus("/api/product/api-keys", {
          configId: "org_test",
          expiresIn: 604_800,
          name: "Denied member key",
          permissions: { organization: ["read"] },
        })
      ).resolves.toBe(403)
      await expect(
        memberBrowser.patchJsonStatus("/api/product/api-keys/unknown", {
          name: "Denied member update",
        })
      ).resolves.toBe(403)
      await expect(memberBrowser.hasFrameworkError()).resolves.toBe(false)

      const deniedInvitation = await postAppAuthMutation(
        env,
        "/auth/organization-settings",
        memberCookie,
        {
          action: "invite",
          email: `denied-${suffix}@example.test`,
          organizationId: organization.id,
          role: "member",
        }
      )
      expect(deniedInvitation.status).toBe(403)

      const deniedOrganizationUpdate = await postAppAuthMutation(
        env,
        "/api/auth/organization/update",
        memberCookie,
        {
          data: { name: "Denied Settings Organization" },
          organizationId: organization.id,
        }
      )
      expect(deniedOrganizationUpdate.status).toBe(403)

      const cancelInvitationSelector = `[aria-label="Cancel invitation for invitee-${suffix}@example.test"]`
      await expect(adminBrowser.isControlDisabled(cancelInvitationSelector)).resolves.toBe(false)
      await adminBrowser.clickButtonByAriaLabel(
        `Cancel invitation for invitee-${suffix}@example.test`
      )
      await adminBrowser.waitForText("Invitation canceled.")
      await adminBrowser.reload()
      await adminBrowser.waitForText("Canceled")
      await expect(adminBrowser.isControlDisabled(cancelInvitationSelector)).resolves.toBe(true)

      await adminBrowser.select(`#member-role-${member.membership.id}`, "admin")
      await adminBrowser.clickButtonByAriaLabel("Update role for Reference Member")
      await adminBrowser.waitForText("Member role updated.")
      await adminBrowser.reload()
      await adminBrowser.waitForText("Reference Member")
      await expect(
        adminBrowser.readSelectValue(`#member-role-${member.membership.id}`)
      ).resolves.toBe("admin")

      await adminBrowser.clickButtonByAriaLabel("Remove Reference Member")
      await adminBrowser.waitForText("Member removed.")
      await adminBrowser.reload()
      await adminBrowser.waitForText("Settings")
      await expect(adminBrowser.hasText("Reference Member")).resolves.toBe(false)
      await expect(adminBrowser.hasFrameworkError()).resolves.toBe(false)
    } finally {
      await Promise.allSettled([adminBrowser.close(), memberBrowser.close()])
    }
    await expect(
      dbClient.pool.query<{ name: string }>(`select "name" from "organization" where "id" = $1`, [
        organization.id,
      ])
    ).resolves.toMatchObject({ rows: [{ name: "Persisted Settings Organization" }] })
    await expect(
      dbClient.pool.query<{ action: string; actor_id: string }>(
        `select "action", "actor_id" from "audit_event" where "organization_id" = $1 order by "created_at"`,
        [organization.id]
      )
    ).resolves.toMatchObject({
      rows: expect.arrayContaining([
        {
          action: "organization.profile.updated",
          actor_id: admin.user.id,
        },
        {
          action: "organization.invitation.sent",
          actor_id: admin.user.id,
        },
        {
          action: "organization.invitation.sent",
          actor_id: member.user.id,
        },
        {
          action: "organization.invitation.canceled",
          actor_id: admin.user.id,
        },
        {
          action: "organization.member.role.updated",
          actor_id: admin.user.id,
        },
        {
          action: "organization.member.removed",
          actor_id: admin.user.id,
        },
        { action: "api_key.created", actor_id: admin.user.id },
        { action: "api_key.updated", actor_id: admin.user.id },
        { action: "api_key.revoked", actor_id: admin.user.id },
      ]),
    })
    await expect(
      dbClient.pool.query<{ enabled: boolean; name: string }>(
        `select "enabled", "name" from "apikey" where "reference_id" = $1`,
        [organization.id]
      )
    ).resolves.toMatchObject({
      rows: [{ enabled: false, name: "Updated settings browser key" }],
    })
    await expect(
      dbClient.pool.query<{ status: string }>(
        `select "status" from "invitation" where "organization_id" = $1 and "email" = $2`,
        [organization.id, `invitee-${suffix}@example.test`]
      )
    ).resolves.toMatchObject({ rows: [{ status: "canceled" }] })
    await expect(
      dbClient.pool.query(`select "id" from "member" where "user_id" = $1`, [member.user.id])
    ).resolves.toMatchObject({ rows: [] })
  }, 90_000)

  it("renders only the active organization's durable billing lifecycle", async () => {
    const env = readSettingsE2eEnv()
    const suffix = crypto.randomUUID().replaceAll("-", "")
    const organization = await organizationBuilder()
      .id(`org_app_billing_${suffix}`)
      .name("Billing E2E Organization")
      .slug(`billing-e2e-${suffix}`)
      .insert(dbClient.db)
    organizationIds.push(organization.id)
    const otherOrganization = await organizationBuilder()
      .id(`org_app_billing_other_${suffix}`)
      .name("Other Billing E2E Organization")
      .slug(`billing-e2e-other-${suffix}`)
      .insert(dbClient.db)
    organizationIds.push(otherOrganization.id)
    const owner = await userBuilder()
      .id(`user_app_billing_${suffix}`)
      .email(`billing-owner-${suffix}@example.test`)
      .name("Billing E2E Owner")
      .emailVerified()
      .insert(dbClient.db)
    userIds.push(owner.id)

    await memberBuilder()
      .id(`member_app_billing_${suffix}`)
      .forUser(owner)
      .forOrganization(organization)
      .owner()
      .insert(dbClient.db)

    await insertBillingCustomer({
      id: `billing_customer_other_${suffix}`,
      organizationId: otherOrganization.id,
      providerCustomerId: `cus_other_${suffix}`,
    })
    await insertBillingSubscription({
      billingCustomerId: `billing_customer_other_${suffix}`,
      id: `billing_subscription_other_${suffix}`,
      organizationId: otherOrganization.id,
      providerSubscriptionId: `sub_other_${suffix}`,
      status: "active",
    })

    const cookie = await authTesting.createSignedBrowserSessionForTesting({
      organizationId: organization.id,
      userId: owner.id,
    })
    const browser = createBrowserSession(env, `settings-billing-${suffix}`)
    const billingCustomerId = `billing_customer_${suffix}`
    const billingSubscriptionId = `billing_subscription_${suffix}`
    const providerCustomerId = `cus_private_${suffix}`
    const providerSubscriptionId = `sub_private_${suffix}`

    try {
      await browser.setCookie(cookie)
      await browser.open("/settings")
      await browser.waitForText("No subscription is recorded for this organization.")
      await expect(browser.hasText("The organization has an active subscription.")).resolves.toBe(
        false
      )
      await expect(
        getBillingStatusResponse(env, cookie, otherOrganization.id).then(
          (response) => response.status
        )
      ).resolves.toBe(403)

      await insertBillingCustomer({
        id: billingCustomerId,
        organizationId: organization.id,
        providerCustomerId,
      })
      await insertBillingSubscription({
        billingCustomerId,
        id: billingSubscriptionId,
        organizationId: organization.id,
        providerSubscriptionId,
        status: "past_due",
      })
      await browser.reload()
      await browser.waitForText(
        "The subscription needs attention. Contact your billing contact to resolve its payment status."
      )
      await expect(browser.hasText(providerCustomerId)).resolves.toBe(false)
      await expect(browser.hasText(providerSubscriptionId)).resolves.toBe(false)

      await dbClient.pool.query(
        `update "billing_subscription" set "status" = 'active' where "id" = $1`,
        [billingSubscriptionId]
      )
      await browser.reload()
      await browser.waitForText("The organization has an active subscription.")

      await dbClient.pool.query(`delete from "billing_subscription" where "id" = $1`, [
        billingSubscriptionId,
      ])
      await browser.reload()
      await browser.waitForText("No subscription is recorded for this organization.")
      await expect(browser.hasFrameworkError()).resolves.toBe(false)
    } finally {
      await browser.close()
    }
  }, 90_000)

  it("renders the capability-absent billing state through the real settings page", async () => {
    const env = readSettingsE2eEnv()
    const suffix = crypto.randomUUID().replaceAll("-", "")
    const organization = await organizationBuilder()
      .id(`org_app_billing_unconfigured_${suffix}`)
      .name("Unconfigured Billing E2E Organization")
      .slug(`billing-unconfigured-e2e-${suffix}`)
      .insert(dbClient.db)
    organizationIds.push(organization.id)
    const owner = await userBuilder()
      .id(`user_app_billing_unconfigured_${suffix}`)
      .email(`billing-unconfigured-owner-${suffix}@example.test`)
      .name("Unconfigured Billing E2E Owner")
      .emailVerified()
      .insert(dbClient.db)
    userIds.push(owner.id)

    await memberBuilder()
      .id(`member_app_billing_unconfigured_${suffix}`)
      .forUser(owner)
      .forOrganization(organization)
      .owner()
      .insert(dbClient.db)

    const cookie = await authTesting.createSignedBrowserSessionForTesting({
      organizationId: organization.id,
      userId: owner.id,
    })
    const browser = createBrowserSession(env, `settings-billing-unconfigured-${suffix}`)
    const testData = `payments-unconfigured-${suffix}`
    const billingStatusOrganizationIds: string[] = []
    const proxy = await createProxyServer({
      onFetch: async (receivedTestData, request) => {
        const url = new URL(request.url)

        if (
          receivedTestData === testData &&
          request.method === "GET" &&
          url.pathname === "/payments/status"
        ) {
          billingStatusOrganizationIds.push(url.searchParams.get("organizationId") ?? "")
          return new Response(null, { status: 404 })
        }

        return "continue"
      },
    })

    try {
      await browser.setCookie(cookie)
      await browser.openWithHeaders("/settings", {
        "Next-Test-Data": testData,
        "Next-Test-Proxy-Port": String(proxy.port),
      })
      expect(billingStatusOrganizationIds).not.toHaveLength(0)
      expect(new Set(billingStatusOrganizationIds)).toEqual(new Set([organization.id]))
      await browser.waitForText("Unconfigured")
      await browser.waitForText("Billing has not been configured for this application.")
      await expect(
        browser.hasText("No subscription is recorded for this organization.")
      ).resolves.toBe(false)
      await expect(browser.hasFrameworkError()).resolves.toBe(false)
      await expect(browser.readPageErrors()).resolves.toEqual([])
    } finally {
      await browser.close()
      proxy.close()
    }
  }, 90_000)
})

function readSettingsE2eEnv() {
  const parsed = settingsE2eEnvSchema.safeParse(appEnv)

  if (parsed.success) {
    return parsed.data
  }

  throw new Error("App settings e2e requires HARNESS_APP_URL and HARNESS_API_URL.")
}

async function cleanupSettingsE2eResources(): Promise<void> {
  if (!settingsE2eSetupComplete) {
    return
  }

  const failures: unknown[] = []

  try {
    await referenceOrganizationCleanup.run()
  } catch (cause) {
    failures.push(cause)
  }

  try {
    await cleanupTestDatabaseResources(dbClient.pool, {
      organizationIds,
      userIds,
    })
    organizationIds.length = 0
    userIds.length = 0
  } catch (cause) {
    failures.push(cause)
  }

  if (failures.length > 0) {
    throw new AggregateError(failures, "Settings e2e cleanup could not complete.")
  }
}

function insertBillingCustomer(input: {
  readonly id: string
  readonly organizationId: string
  readonly providerCustomerId: string
}) {
  return dbClient.pool.query(
    `insert into "billing_customer" ("id", "organization_id", "provider_customer_id") values ($1, $2, $3)`,
    [input.id, input.organizationId, input.providerCustomerId]
  )
}

function insertBillingSubscription(input: {
  readonly billingCustomerId: string
  readonly id: string
  readonly organizationId: string
  readonly providerSubscriptionId: string
  readonly status: "active" | "past_due"
}) {
  return dbClient.pool.query(
    `insert into "billing_subscription" ("id", "organization_id", "billing_customer_id", "provider_subscription_id", "status") values ($1, $2, $3, $4, $5)`,
    [
      input.id,
      input.organizationId,
      input.billingCustomerId,
      input.providerSubscriptionId,
      input.status,
    ]
  )
}

function getBillingStatusResponse(
  env: ReturnType<typeof readSettingsE2eEnv>,
  cookie: string,
  organizationId: string
) {
  const url = new URL("/payments/status", env.HARNESS_API_URL)
  url.searchParams.set("organizationId", organizationId)

  return fetch(url, {
    headers: {
      cookie,
    },
  })
}
function postAppAuthMutation(
  env: ReturnType<typeof readSettingsE2eEnv>,
  path: string,
  cookie: string,
  body: unknown
) {
  return fetch(new URL(path, env.HARNESS_APP_URL), {
    body: JSON.stringify(body),
    headers: {
      "content-type": "application/json",
      cookie,
      origin: env.HARNESS_APP_URL,
    },
    method: "POST",
  })
}
