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

const browserAuditE2eEnvSchema = z.object({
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
  await cleanupTestDatabaseResources(dbClient.pool, { organizationIds, userIds })
  organizationIds.length = 0
  userIds.length = 0
})

describe("browser dashboard audit spine", () => {
  it("renders an owner's workspace lifecycle, persists settings, and leaves a denied sibling request untouched", async () => {
    const env = readBrowserAuditE2eEnv()
    const suffix = crypto.randomUUID().replaceAll("-", "")
    const ownerOrganization = await organizationBuilder()
      .id(`org_browser_audit_owner_${suffix}`)
      .name("Browser Audit Owner Organization")
      .slug(`browser-audit-owner-${suffix}`)
      .insert(dbClient.db)
    const siblingOrganization = await organizationBuilder()
      .id(`org_browser_audit_sibling_${suffix}`)
      .name("Browser Audit Sibling Organization")
      .slug(`browser-audit-sibling-${suffix}`)
      .insert(dbClient.db)
    const owner = await userBuilder()
      .id(`user_browser_audit_owner_${suffix}`)
      .email(`browser-audit-owner-${suffix}@example.test`)
      .name("Browser Audit Owner")
      .emailVerified()
      .insert(dbClient.db)
    const member = await userBuilder()
      .id(`user_browser_audit_member_${suffix}`)
      .email(`browser-audit-member-${suffix}@example.test`)
      .name("Browser Audit Member")
      .emailVerified()
      .insert(dbClient.db)
    const siblingOwner = await userBuilder()
      .id(`user_browser_audit_sibling_owner_${suffix}`)
      .email(`browser-audit-sibling-owner-${suffix}@example.test`)
      .name("Browser Audit Sibling Owner")
      .emailVerified()
      .insert(dbClient.db)

    await Promise.all([
      memberBuilder()
        .id(`member_browser_audit_owner_${suffix}`)
        .forUser(owner)
        .forOrganization(ownerOrganization)
        .owner()
        .insert(dbClient.db),
      memberBuilder()
        .id(`member_browser_audit_member_${suffix}`)
        .forUser(member)
        .forOrganization(ownerOrganization)
        .role("member")
        .insert(dbClient.db),
      memberBuilder()
        .id(`member_browser_audit_sibling_owner_${suffix}`)
        .forUser(siblingOwner)
        .forOrganization(siblingOrganization)
        .owner()
        .insert(dbClient.db),
    ])
    organizationIds.push(ownerOrganization.id, siblingOrganization.id)
    userIds.push(owner.id, member.id, siblingOwner.id)

    const [ownerCookie, memberCookie] = await Promise.all([
      authTesting.createSignedBrowserSessionForTesting({
        organizationId: ownerOrganization.id,
        userId: owner.id,
      }),
      authTesting.createSignedBrowserSessionForTesting({
        organizationId: ownerOrganization.id,
        userId: member.id,
      }),
    ])
    const workspaceName = "Browser audit workspace"
    const workspaceSlug = `browser-audit-workspace-${suffix}`
    const deniedWorkspaceSlug = `denied-browser-audit-workspace-${suffix}`
    const updatedOrganizationName = "Browser audit organization updated"
    const ownerBrowser = createSecretSafeBrowserSession(env, `browser-audit-owner-${suffix}`)
    const memberBrowser = createSecretSafeBrowserSession(env, `browser-audit-member-${suffix}`)

    try {
      await ownerBrowser.setCookie(ownerCookie)
      await ownerBrowser.open("/")
      await ownerBrowser.waitForText("No workspaces yet")

      const createdWorkspace = await postWorkspace(env, ownerCookie, {
        name: workspaceName,
        organizationId: ownerOrganization.id,
        slug: workspaceSlug,
      })
      expect(createdWorkspace.status).toBe(201)
      const workspace = workspaceResponseSchema.parse(await createdWorkspace.json())

      await ownerBrowser.reload()
      await ownerBrowser.waitForText(workspaceName)
      await ownerBrowser.waitForText("Workspace Created")
      await ownerBrowser.open("/settings")
      await ownerBrowser.waitForText("Settings")
      await ownerBrowser.fill("Organization name", updatedOrganizationName)
      await ownerBrowser.clickButton("Save organization")
      await ownerBrowser.waitForText("Organization profile updated.")
      await ownerBrowser.reload()
      await expect(ownerBrowser.readInputValue("#organization-name")).resolves.toBe(
        updatedOrganizationName
      )
      await expect(ownerBrowser.hasFrameworkError()).resolves.toBe(false)

      await memberBrowser.setCookie(memberCookie)
      await memberBrowser.openApi("/health")
      await expect(
        memberBrowser.postJsonStatus("/workspaces", {
          name: "Denied browser audit workspace",
          organizationId: siblingOrganization.id,
          slug: deniedWorkspaceSlug,
        })
      ).resolves.toBe(403)

      await expect(
        dbClient.pool.query<{ id: string }>(
          'select "id" from "workspace" where "organization_id" = $1 and "slug" = $2',
          [siblingOrganization.id, deniedWorkspaceSlug]
        )
      ).resolves.toMatchObject({ rows: [] })
      await expect(
        dbClient.pool.query<{ id: string }>(
          'select "id" from "audit_event" where "organization_id" = $1 and "actor_id" = $2 and "metadata_json" ->> \'workspaceSlug\' = $3',
          [siblingOrganization.id, member.id, deniedWorkspaceSlug]
        )
      ).resolves.toMatchObject({ rows: [] })

      const auditEvents = await dbClient.pool.query<{
        action: string
        actor_id: string | null
        actor_type: string
        organization_id: string
        outcome: string
        resource_id: string
        resource_type: string
      }>(
        `select "action", "actor_id", "actor_type", "organization_id", "outcome", "resource_id", "resource_type"
           from "audit_event"
           where "organization_id" = $1
             and (("action" = $2 and "resource_id" = $3) or ("action" = $4 and "resource_id" = $1))
           order by "action" asc`,
        [ownerOrganization.id, "workspace.created", workspace.id, "organization.profile.updated"]
      )
      expect({ rowCount: auditEvents.rowCount, rows: auditEvents.rows }).toEqual({
        rowCount: 2,
        rows: [
          {
            action: "organization.profile.updated",
            actor_id: owner.id,
            actor_type: "user",
            organization_id: ownerOrganization.id,
            outcome: "success",
            resource_id: ownerOrganization.id,
            resource_type: "organization",
          },
          {
            action: "workspace.created",
            actor_id: owner.id,
            actor_type: "user",
            organization_id: ownerOrganization.id,
            outcome: "success",
            resource_id: workspace.id,
            resource_type: "workspace",
          },
        ],
      })
    } finally {
      await Promise.allSettled([ownerBrowser.close(), memberBrowser.close()])
    }
  }, 90_000)
})

const workspaceResponseSchema = z.object({ id: z.string().min(1) })

function readBrowserAuditE2eEnv() {
  const parsed = browserAuditE2eEnvSchema.safeParse(appEnv)

  if (parsed.success) return parsed.data

  throw new Error("Browser audit e2e requires HARNESS_APP_URL and HARNESS_API_URL.")
}

function createSecretSafeBrowserSession(
  env: ReturnType<typeof readBrowserAuditE2eEnv>,
  session: string
) {
  const profile = path.join(env.HARNESS_BROWSER_PROFILE, session)

  async function run(args: string[]) {
    let stdout: string

    try {
      ;({ stdout } = await execFileAsync(
        "agent-browser",
        ["--json", "--ignore-https-errors", "--profile", profile, "--session", session, ...args],
        { maxBuffer: 1_000_000 }
      ))
    } catch {
      throw browserCommandFailure(args)
    }

    const parsed = z
      .object({
        data: z.object({ result: z.unknown().optional() }).passthrough(),
        success: z.boolean(),
      })
      .safeParse(JSON.parse(stdout))

    if (!parsed.success || !parsed.data.success) {
      throw browserCommandFailure(args)
    }

    return parsed.data.data.result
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
    open: (location: string) => run(["open", new URL(location, env.HARNESS_APP_URL).toString()]),
    openApi: (location: string) => run(["open", new URL(location, env.HARNESS_API_URL).toString()]),
    postJsonStatus: (location: string, body: unknown) =>
      run([
        "eval",
        `fetch(${JSON.stringify(location)}, { body: ${JSON.stringify(JSON.stringify(body))}, credentials: "same-origin", headers: { "content-type": "application/json" }, method: "POST" }).then((response) => response.status)`,
      ]),
    readInputValue: (selector: string) =>
      run([
        "eval",
        `document.querySelector(${JSON.stringify(selector)}) instanceof HTMLInputElement ? document.querySelector(${JSON.stringify(selector)}).value : null`,
      ]),
    reload: () => run(["reload"]),
    setCookie: async (cookieHeader: string) => {
      const cookie = readCookie(cookieHeader)
      for (const url of [env.HARNESS_APP_URL, env.HARNESS_API_URL]) {
        await run([
          "cookies",
          "set",
          cookie.name,
          cookie.value,
          "--url",
          url,
          "--httpOnly",
          "--secure",
          "--sameSite",
          "Lax",
        ])
      }
    },
    waitForText: (text: string) => run(["wait", "--text", text]),
  }
}

function browserCommandFailure(args: readonly string[]) {
  const command = args[0] ?? "command"

  return new Error(`Browser ${command} command failed. Browser command output is redacted.`)
}

function readCookie(cookieHeader: string) {
  const pair = cookieHeader.split(";", 1)[0]
  const separator = pair?.indexOf("=") ?? -1

  if (!pair || separator <= 0) {
    throw new Error("Browser test login returned an invalid cookie header.")
  }

  return { name: pair.slice(0, separator), value: pair.slice(separator + 1) }
}

function postWorkspace(
  env: ReturnType<typeof readBrowserAuditE2eEnv>,
  cookie: string,
  body: { readonly name: string; readonly organizationId: string; readonly slug: string }
) {
  return fetch(new URL("/workspaces", env.HARNESS_API_URL), {
    body: JSON.stringify(body),
    headers: {
      "content-type": "application/json",
      cookie,
    },
    method: "POST",
  })
}
