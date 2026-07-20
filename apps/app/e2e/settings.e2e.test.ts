import crypto from "node:crypto"

import {
  cleanupTestDatabaseResources,
  memberBuilder,
  organizationBuilder,
  userBuilder,
} from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { z } from "zod"

import { env as appEnv } from "../env"

const settingsE2eEnvSchema = z.object({
  HARNESS_API_URL: z.url(),
  HARNESS_APP_URL: z.url(),
})

type DbClientModule = typeof import("@repo/db/client")
type AuthTestingModule = typeof import("@repo/auth/testing")

let dbClient: DbClientModule
let authTesting: AuthTestingModule
const organizationIds: string[] = []
const userIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  ;[dbClient, authTesting] = await Promise.all([
    import("@repo/db/client"),
    import("@repo/auth/testing"),
  ])
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds,
    userIds,
  })
  organizationIds.length = 0
  userIds.length = 0
})

describe("application settings", () => {
  it("persists account and organization updates through the app and denies a member update", async () => {
    const env = readSettingsE2eEnv()
    const suffix = crypto.randomUUID().replaceAll("-", "")
    const organization = await organizationBuilder()
      .id(`org_app_settings_${suffix}`)
      .name("Settings E2E Organization")
      .slug(`settings-e2e-${suffix}`)
      .insert(dbClient.db)
    const admin = await userBuilder()
      .id(`user_app_settings_admin_${suffix}`)
      .email(`settings-admin-${suffix}@example.test`)
      .name("Settings E2E Admin")
      .emailVerified()
      .insert(dbClient.db)
    const member = await userBuilder()
      .id(`user_app_settings_member_${suffix}`)
      .email(`settings-member-${suffix}@example.test`)
      .name("Settings E2E Member")
      .emailVerified()
      .insert(dbClient.db)

    await memberBuilder()
      .id(`member_app_settings_admin_${suffix}`)
      .forUser(admin)
      .forOrganization(organization)
      .admin()
      .insert(dbClient.db)
    await memberBuilder()
      .id(`member_app_settings_member_${suffix}`)
      .forUser(member)
      .forOrganization(organization)
      .role("member")
      .insert(dbClient.db)
    organizationIds.push(organization.id)
    userIds.push(admin.id, member.id)

    const adminCookie = await authTesting.createSignedBrowserSessionForTesting({
      organizationId: organization.id,
      userId: admin.id,
    })
    const memberCookie = await authTesting.createSignedBrowserSessionForTesting({
      organizationId: organization.id,
      userId: member.id,
    })

    const accountResponse = await postAppAuthMutation(env, "/api/auth/update-user", adminCookie, {
      name: "Persisted Settings Admin",
    })
    const organizationResponse = await postAppAuthMutation(
      env,
      "/api/auth/organization/update",
      adminCookie,
      {
        data: { name: "Persisted Settings Organization" },
        organizationId: organization.id,
      }
    )

    expect(accountResponse.status).toBe(200)
    expect(organizationResponse.status).toBe(200)
    await expect(loadApplicationContext(env, adminCookie)).resolves.toMatchObject({
      activeOrganization: { name: "Persisted Settings Organization" },
      user: { name: "Persisted Settings Admin" },
    })

    const deniedResponse = await postAppAuthMutation(
      env,
      "/api/auth/organization/update",
      memberCookie,
      {
        data: { name: "Denied Settings Organization" },
        organizationId: organization.id,
      }
    )

    expect(deniedResponse.status).toBe(403)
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
      rows: [
        {
          action: "organization.profile.updated",
          actor_id: admin.id,
        },
      ],
    })
  })
})

function readSettingsE2eEnv() {
  const parsed = settingsE2eEnvSchema.safeParse(appEnv)

  if (parsed.success) {
    return parsed.data
  }

  throw new Error("App settings e2e requires HARNESS_APP_URL and HARNESS_API_URL.")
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

async function loadApplicationContext(env: ReturnType<typeof readSettingsE2eEnv>, cookie: string) {
  const response = await fetch(
    new URL("/identity/session/application-context", env.HARNESS_API_URL),
    {
      headers: { cookie },
    }
  )

  expect(response.status).toBe(200)

  return response.json()
}
