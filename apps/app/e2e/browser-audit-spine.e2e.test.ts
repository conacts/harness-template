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
import { createBrowserSession } from "../test-support/browser-session"

const browserAuditE2eEnvSchema = z.object({
  HARNESS_API_URL: z.url(),
  HARNESS_APP_URL: z.url(),
  HARNESS_BROWSER_PROFILE: z.string().min(1),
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
    organizationIds.push(ownerOrganization.id)
    const siblingOrganization = await organizationBuilder()
      .id(`org_browser_audit_sibling_${suffix}`)
      .name("Browser Audit Sibling Organization")
      .slug(`browser-audit-sibling-${suffix}`)
      .insert(dbClient.db)
    organizationIds.push(siblingOrganization.id)
    const owner = await userBuilder()
      .id(`user_browser_audit_owner_${suffix}`)
      .email(`browser-audit-owner-${suffix}@example.test`)
      .name("Browser Audit Owner")
      .emailVerified()
      .insert(dbClient.db)
    userIds.push(owner.id)
    const member = await userBuilder()
      .id(`user_browser_audit_member_${suffix}`)
      .email(`browser-audit-member-${suffix}@example.test`)
      .name("Browser Audit Member")
      .emailVerified()
      .insert(dbClient.db)
    userIds.push(member.id)
    const siblingOwner = await userBuilder()
      .id(`user_browser_audit_sibling_owner_${suffix}`)
      .email(`browser-audit-sibling-owner-${suffix}@example.test`)
      .name("Browser Audit Sibling Owner")
      .emailVerified()
      .insert(dbClient.db)
    userIds.push(siblingOwner.id)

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
        .admin()
        .insert(dbClient.db),
      memberBuilder()
        .id(`member_browser_audit_sibling_owner_${suffix}`)
        .forUser(siblingOwner)
        .forOrganization(siblingOrganization)
        .owner()
        .insert(dbClient.db),
    ])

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
    const memberWorkspaceSlug = `member-browser-audit-workspace-${suffix}`
    const deniedWorkspaceSlug = `denied-browser-audit-workspace-${suffix}`
    const updatedOrganizationName = "Browser audit organization updated"
    const ownerBrowser = createBrowserSession(env, `browser-audit-owner-${suffix}`)
    const memberBrowser = createBrowserSession(env, `browser-audit-member-${suffix}`)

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
      await memberBrowser.setApiCookie(memberCookie)
      await memberBrowser.openApi("/health")
      await expect(
        memberBrowser.postJsonStatus("/workspaces", {
          name: "Member browser audit workspace",
          organizationId: ownerOrganization.id,
          slug: memberWorkspaceSlug,
        })
      ).resolves.toBe(201)

      const deniedDurableStateBefore = await readDeniedDurableState({
        deniedWorkspaceSlug,
        organizationIds: [ownerOrganization.id, siblingOrganization.id],
      })

      await expect(
        memberBrowser.postJsonStatus("/workspaces", {
          name: "Denied browser audit workspace",
          organizationId: siblingOrganization.id,
          slug: deniedWorkspaceSlug,
        })
      ).resolves.toBe(403)

      await expect(
        readDeniedDurableState({
          deniedWorkspaceSlug,
          organizationIds: [ownerOrganization.id, siblingOrganization.id],
        })
      ).resolves.toEqual(deniedDurableStateBefore)

      const auditEvents = await dbClient.pool.query<{
        action: string
        actor_id: string | null
        actor_type: string
        metadata_json: Record<string, unknown> | null
        organization_id: string
        outcome: string
        resource_id: string
        resource_type: string
      }>(
        `select "action", "actor_id", "actor_type", "metadata_json", "organization_id", "outcome", "resource_id", "resource_type"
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
            metadata_json: null,
            organization_id: ownerOrganization.id,
            outcome: "success",
            resource_id: ownerOrganization.id,
            resource_type: "organization",
          },
          {
            action: "workspace.created",
            actor_id: owner.id,
            actor_type: "user",
            metadata_json: {
              workspaceSlug,
            },
            organization_id: ownerOrganization.id,
            outcome: "success",
            resource_id: workspace.id,
            resource_type: "workspace",
          },
        ],
      })

      const outboxEvents = await dbClient.pool.query<{
        attempt_count: number
        event_name: string
        idempotency_key: string
        organization_id: string
        payload_json: Record<string, unknown>
        status: string
        workspace_id: string
      }>(
        `select "attempt_count", "event_name", "idempotency_key", "organization_id", "payload_json", "status", "workspace_id"
           from "workspace_outbox_event"
           where "organization_id" = $1 and "workspace_id" = $2`,
        [ownerOrganization.id, workspace.id]
      )
      expect({ rowCount: outboxEvents.rowCount, rows: outboxEvents.rows }).toEqual({
        rowCount: 1,
        rows: [
          {
            attempt_count: 0,
            event_name: "workspace.created",
            idempotency_key: `workspace.created:${workspace.id}`,
            organization_id: ownerOrganization.id,
            payload_json: {
              workspaceId: workspace.id,
            },
            status: "delivered",
            workspace_id: workspace.id,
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

  if (parsed.success) {
    return parsed.data
  }

  throw new Error("Browser audit e2e requires HARNESS_APP_URL and HARNESS_API_URL.")
}

async function readDeniedDurableState(input: {
  readonly deniedWorkspaceSlug: string
  readonly organizationIds: readonly [string, string]
}) {
  const [workspaceRows, auditRows, outboxRows] = await Promise.all([
    dbClient.pool.query<{ count: string }>(
      'select count(*)::text as "count" from "workspace" where "slug" = $1',
      [input.deniedWorkspaceSlug]
    ),
    dbClient.pool.query<{ count: string }>(
      'select count(*)::text as "count" from "audit_event" where "organization_id" in ($1, $2)',
      [...input.organizationIds]
    ),
    dbClient.pool.query<{ count: string }>(
      'select count(*)::text as "count" from "workspace_outbox_event" where "organization_id" in ($1, $2)',
      [...input.organizationIds]
    ),
  ])

  return {
    auditEventCount: readCount(auditRows.rows),
    workspaceCount: readCount(workspaceRows.rows),
    workspaceOutboxEventCount: readCount(outboxRows.rows),
  }
}

function readCount(rows: readonly { readonly count: string }[]) {
  return Number.parseInt(rows[0]?.count ?? "", 10)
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
