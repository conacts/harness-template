import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { auditEvent, organization } from "@repo/db/schema"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  createDrizzleAuditEventRepository,
  type AuditEventRepository,
  type CreateAuditEventRecordInput,
} from "./repository.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: AuditEventRepository

const createdAuditEventIds: string[] = []
const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  repository = createDrizzleAuditEventRepository(dbClient.db)

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    auditEventIds: createdAuditEventIds,
    organizationIds: createdOrganizationIds,
  })

  createdAuditEventIds.length = 0
  createdOrganizationIds.length = 0
})

describe("Drizzle audit event repository", () => {
  it("uses the immutable id as the final descending tie-breaker", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const testOrganization = buildOrganization({
      id: `org_audit_order_${runId}`,
      slug: `audit-order-${runId}`,
    })
    const timestamp = new Date("2026-07-28T00:00:00.000Z")
    const suffixes = ["x_a", "x😀", "x-a", "x\uE000", "xé"]
    const ids = suffixes.map((suffix) => `audit_order_${runId}_${suffix}`)

    createdOrganizationIds.push(testOrganization.id)
    createdAuditEventIds.push(...ids)

    await dbClient.db.insert(organization).values(testOrganization)
    await dbClient.db.insert(auditEvent).values(
      ids.map((id) => ({
        action: "workspace.updated",
        actorType: "system" as const,
        createdAt: timestamp,
        id,
        occurredAt: timestamp,
        organizationId: testOrganization.id,
        outcome: "success" as const,
        resourceId: "workspace_order",
        resourceType: "workspace",
      }))
    )

    const records = await Effect.runPromise(
      repository.listAuditEventsEffect({
        limit: 10,
        organizationId: testOrganization.id,
      })
    )

    expect(records.map((record) => record.id)).toEqual([
      `audit_order_${runId}_x😀`,
      `audit_order_${runId}_x\uE000`,
      `audit_order_${runId}_xé`,
      `audit_order_${runId}_x_a`,
      `audit_order_${runId}_x-a`,
    ])
  })

  it("persists append-only audit events and scopes timelines by organization", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_audit_repo_${runId}_primary`,
      slug: `audit-repo-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_audit_repo_${runId}_other`,
      slug: `audit-repo-${runId}-other`,
    })

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)

    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])

    const primaryEvent = createAuditEventInput(primaryOrganization.id, {
      id: `audit_repo_${runId}_primary`,
      occurredAt: new Date("2026-05-20T00:00:01.000Z"),
      resourceId: `workspace_audit_repo_${runId}`,
    })
    const laterEvent = createAuditEventInput(primaryOrganization.id, {
      action: "workspace.updated",
      id: `audit_repo_${runId}_later`,
      idempotencyKey: `audit-idempotency-${runId}`,
      occurredAt: new Date("2026-05-20T00:00:02.000Z"),
      resourceId: primaryEvent.resourceId,
    })
    const otherOrganizationEvent = createAuditEventInput(otherOrganization.id, {
      id: `audit_repo_${runId}_other`,
      occurredAt: new Date("2026-05-20T00:00:03.000Z"),
      resourceId: primaryEvent.resourceId,
    })

    createdAuditEventIds.push(primaryEvent.id, laterEvent.id, otherOrganizationEvent.id)

    await expect(
      Effect.runPromise(repository.createAuditEventEffect(primaryEvent))
    ).resolves.toMatchObject({
      id: primaryEvent.id,
      organizationId: primaryOrganization.id,
      resourceId: primaryEvent.resourceId,
    })
    await Effect.runPromise(repository.createAuditEventEffect(laterEvent))
    await Effect.runPromise(repository.createAuditEventEffect(otherOrganizationEvent))

    const primaryEvents = await Effect.runPromise(
      repository.listAuditEventsEffect({
        limit: 10,
        organizationId: primaryOrganization.id,
      })
    )
    const primaryTimeline = await Effect.runPromise(
      repository.listAuditEventsEffect({
        limit: 10,
        organizationId: primaryOrganization.id,
        resource: {
          id: primaryEvent.resourceId,
          type: primaryEvent.resourceType,
        },
      })
    )
    const idempotentEvents = await Effect.runPromise(
      repository.listAuditEventsEffect({
        idempotencyKey: `audit-idempotency-${runId}`,
        limit: 10,
        organizationId: primaryOrganization.id,
      })
    )

    expect(primaryEvents.map((event) => event.id)).toEqual([laterEvent.id, primaryEvent.id])
    expect(primaryTimeline.map((event) => event.id)).toEqual([laterEvent.id, primaryEvent.id])
    expect(primaryTimeline.map((event) => event.organizationId)).toEqual([
      primaryOrganization.id,
      primaryOrganization.id,
    ])
    expect(idempotentEvents.map((event) => event.id)).toEqual([laterEvent.id])
  })
})

function createAuditEventInput(
  organizationId: string,
  overrides: Partial<Omit<CreateAuditEventRecordInput, "organizationId">> = {}
): CreateAuditEventRecordInput {
  const fallbackId = crypto.randomUUID().slice(0, 8)

  return {
    action: "workspace.created",
    actorId: "api_key_1",
    actorType: "api_key",
    id: `audit_repo_${fallbackId}`,
    metadataJson: {
      source: "repository.int.test",
    },
    organizationId,
    outcome: "success",
    resourceId: `workspace_audit_repo_${fallbackId}`,
    resourceType: "workspace",
    ...overrides,
  }
}
