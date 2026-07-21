import { execFile } from "node:child_process"
import crypto from "node:crypto"
import path from "node:path"
import { promisify } from "node:util"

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
  HARNESS_BROWSER_PROFILE: z.string().min(1),
})

const execFileAsync = promisify(execFile)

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
  it("persists organization access changes and keeps a member read-only", async () => {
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

    const adminBrowser = createBrowserSession(env, `settings-admin-${suffix}`)
    const memberBrowser = createBrowserSession(env, `settings-member-${suffix}`)

    try {
      await adminBrowser.setCookie(adminCookie)
      await adminBrowser.open("/settings")
      await adminBrowser.waitForText("Settings")
      await expect(adminBrowser.readInputValue("#account-name")).resolves.toBe("Settings E2E Admin")
      await expect(adminBrowser.readInputValue("#organization-name")).resolves.toBe(
        "Settings E2E Organization"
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
      await adminBrowser.waitForText("Settings E2E Member")
      await adminBrowser.fill("Email address", `invitee-${suffix}@example.test`)
      await adminBrowser.select("#invitation-role", "member")
      await adminBrowser.clickButton("Send invitation")
      await adminBrowser.waitForText("Invitation sent.")
      await adminBrowser.waitForText(`invitee-${suffix}@example.test`)
      await adminBrowser.reload()
      await adminBrowser.waitForText(`invitee-${suffix}@example.test`)
      await adminBrowser.waitForText("Pending")
      await expect(adminBrowser.hasFrameworkError()).resolves.toBe(false)
      await expect(loadApplicationContext(env, adminCookie)).resolves.toMatchObject({
        activeOrganization: { name: "Persisted Settings Organization" },
        user: { name: "Persisted Settings Admin" },
      })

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

      await expect(
        adminBrowser.isControlDisabled(
          `[aria-label="Cancel invitation for invitee-${suffix}@example.test"]`
        )
      ).resolves.toBe(false)
      await adminBrowser.select(`#member-role-member_app_settings_member_${suffix}`, "admin")
      await expect(
        adminBrowser.isControlDisabled('[aria-label="Update role for Settings E2E Member"]')
      ).resolves.toBe(false)
      await expect(
        adminBrowser.isControlDisabled('[aria-label="Remove Settings E2E Member"]')
      ).resolves.toBe(false)
      await expect(adminBrowser.hasFrameworkError()).resolves.toBe(false)
    } finally {
      await Promise.allSettled([adminBrowser.close(), memberBrowser.close()])
    }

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
      rows: expect.arrayContaining([
        {
          action: "organization.profile.updated",
          actor_id: admin.id,
        },
        {
          action: "organization.invitation.sent",
          actor_id: admin.id,
        },
        {
          action: "organization.invitation.sent",
          actor_id: member.id,
        },
      ]),
    })
  }, 60_000)
})

function readSettingsE2eEnv() {
  const parsed = settingsE2eEnvSchema.safeParse(appEnv)

  if (parsed.success) {
    return parsed.data
  }

  throw new Error("App settings e2e requires HARNESS_APP_URL and HARNESS_API_URL.")
}

function createBrowserSession(env: ReturnType<typeof readSettingsE2eEnv>, session: string) {
  const profile = path.join(env.HARNESS_BROWSER_PROFILE, session)

  async function run(args: string[]) {
    const { stdout } = await execFileAsync(
      "agent-browser",
      ["--json", "--ignore-https-errors", "--profile", profile, "--session", session, ...args],
      { maxBuffer: 1_000_000 }
    )
    const result = z
      .object({
        data: z.object({ result: z.unknown().optional() }).passthrough(),
        error: z.string().nullable(),
        success: z.boolean(),
      })
      .parse(JSON.parse(stdout))

    if (!result.success) {
      throw new Error(result.error ?? `agent-browser ${args[0] ?? "command"} failed.`)
    }

    return result.data.result
  }

  return {
    clickButton: (name: string) =>
      run(["find", "role", "button", "click", "--name", name, "--exact"]),
    close: () => run(["close"]),
    fill: (label: string, value: string) => run(["find", "label", label, "fill", value, "--exact"]),
    hasFrameworkError: () =>
      run([
        "eval",
        'Boolean(document.querySelector("[data-nextjs-dialog], #webpack-dev-server-client-overlay"))',
      ]),
    hasText: (text: string) =>
      run(["eval", `document.body.innerText.includes(${JSON.stringify(text)})`]),
    isButtonDisabled: (name: string) =>
      run([
        "eval",
        `Array.from(document.querySelectorAll("button")).some((button) => button.textContent?.trim() === ${JSON.stringify(name)} && button.disabled)`,
      ]),
    isControlDisabled: (selector: string) =>
      run([
        "eval",
        `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLButtonElement && document.querySelector(${JSON.stringify(selector)}).disabled`,
      ]),
    isDisabled: (selector: string) =>
      run([
        "eval",
        `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLInputElement && document.querySelector(${JSON.stringify(selector)}).disabled`,
      ]),
    open: async (path: string) => {
      await run(["open", new URL(path, env.HARNESS_APP_URL).toString()])
    },
    readInputValue: (selector: string) =>
      run([
        "eval",
        `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLInputElement ? document.querySelector(${JSON.stringify(selector)}).value : null`,
      ]),
    reload: () => run(["reload"]),
    select: (selector: string, value: string) => run(["select", selector, value]),
    setCookie: async (cookieHeader: string) => {
      const cookie = readCookie(cookieHeader)
      await run([
        "cookies",
        "set",
        cookie.name,
        cookie.value,
        "--url",
        env.HARNESS_APP_URL,
        "--httpOnly",
        "--secure",
        "--sameSite",
        "Lax",
      ])
    },
    waitForText: (text: string) => run(["wait", "--text", text]),
  }
}

function readCookie(cookieHeader: string) {
  const pair = cookieHeader.split(";", 1)[0]
  const separator = pair?.indexOf("=") ?? -1

  if (!pair || separator <= 0) {
    throw new Error("Better Auth test login returned an invalid browser cookie.")
  }

  return {
    name: pair.slice(0, separator),
    value: pair.slice(separator + 1),
  }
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
