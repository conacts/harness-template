import type { ApiActorContext } from "@repo/auth"
import { auditEvent, organization, workspace } from "@repo/db/schema"
import { buildOrganization, buildWorkspace, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { createDashboardService } from "./service.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })
  createdOrganizationIds.length = 0
})

describe("dashboard service integration", () => {
  it("reads workspace and audit rows only from the actor organization", async () => {
    const suffix = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_dashboard_${suffix}_primary`,
      slug: `dashboard-${suffix}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_dashboard_${suffix}_other`,
      slug: `dashboard-${suffix}-other`,
    })
    const primaryWorkspace = buildWorkspace({
      id: `workspace_dashboard_${suffix}_primary`,
      name: "Primary Workspace",
      organizationId: primaryOrganization.id,
      slug: `primary-${suffix}`,
    })
    const otherWorkspace = buildWorkspace({
      id: `workspace_dashboard_${suffix}_other`,
      name: "Other Workspace",
      organizationId: otherOrganization.id,
      slug: `other-${suffix}`,
    })

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)
    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])
    await dbClient.db.insert(workspace).values([primaryWorkspace, otherWorkspace])
    await dbClient.db.insert(auditEvent).values([
      {
        action: "workspace.created",
        actorId: "key_primary",
        actorType: "api_key",
        id: `audit_dashboard_${suffix}_primary`,
        occurredAt: new Date("2026-07-19T00:00:00.000Z"),
        organizationId: primaryOrganization.id,
        outcome: "success",
        resourceId: primaryWorkspace.id,
        resourceType: "workspace",
      },
      {
        action: "workspace.created",
        actorId: "key_other",
        actorType: "api_key",
        id: `audit_dashboard_${suffix}_other`,
        occurredAt: new Date("2026-07-19T00:01:00.000Z"),
        organizationId: otherOrganization.id,
        outcome: "success",
        resourceId: otherWorkspace.id,
        resourceType: "workspace",
      },
    ])

    const dashboard = await Effect.runPromise(
      createDashboardService().getDashboardEffect(createActor(primaryOrganization.id))
    )

    expect(dashboard).toMatchObject({
      membershipRole: null,
      organizationId: primaryOrganization.id,
      setupState: "workspace_ready",
      workspaces: {
        recent: [
          {
            id: primaryWorkspace.id,
            name: primaryWorkspace.name,
            slug: primaryWorkspace.slug,
          },
        ],
        total: 1,
      },
    })
    expect(dashboard.recentActivity.map((event) => event.id)).toEqual([
      `audit_dashboard_${suffix}_primary`,
    ])
    expect(JSON.stringify(dashboard)).not.toContain(otherOrganization.id)
    expect(JSON.stringify(dashboard)).not.toContain(otherWorkspace.id)
  })
})

function createActor(organizationId: string): ApiActorContext {
  return {
    actorType: "api_key",
    apiKeyId: "key_dashboard",
    configId: "org_test",
    environment: "test",
    organizationId,
    permissions: {
      organization: ["read"],
      workspace: ["read"],
    },
  }
}
