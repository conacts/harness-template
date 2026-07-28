import { organization, workspace } from "@repo/db/schema"
import { buildOrganization, buildWorkspace, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { createDrizzleWorkspaceOutboxRepository, type WorkspaceOutboxRepository } from "./outbox.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: WorkspaceOutboxRepository

const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  repository = createDrizzleWorkspaceOutboxRepository(dbClient.db)

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })

  createdOrganizationIds.length = 0
})

describe("Drizzle workspace outbox transitions", () => {
  it("uses id as the final ascending ready-event tie-breaker", async () => {
    const events = await Promise.all([
      createOutboxFixture("order_x_a"),
      createOutboxFixture("order_x😀"),
      createOutboxFixture("order_x-a"),
      createOutboxFixture("order_x\uE000"),
      createOutboxFixture("order_xé"),
    ])
    const timestamp = new Date("2026-07-20T19:00:00.000Z")

    await dbClient.pool.query(
      `
        update workspace_outbox_event
        set created_at = $1, updated_at = $1
        where id = any($2::text[])
      `,
      [timestamp, events.map((event) => event.id)]
    )

    const ready = await Effect.runPromise(
      repository.listReadyWorkspaceOutboxEventsEffect({ now: timestamp })
    )

    expect(ready.map((event) => event.id)).toEqual(
      [events[2], events[0], events[4], events[3], events[1]].map((event) => event.id)
    )
  })

  it("keeps the first delivered transition terminal across repeated writes", async () => {
    const event = await createOutboxFixture("terminal")
    const deliveredAt = new Date("2026-07-20T20:00:00.000Z")

    const delivered = await Effect.runPromise(
      repository.markWorkspaceOutboxEventDeliveredEffect({
        deliveredAt,
        outboxEventId: event.id,
      })
    )
    const retryable = await Effect.runPromise(
      repository.markWorkspaceOutboxEventRetryableEffect({
        errorMessage: "late failure",
        nextAttemptAt: new Date("2026-07-20T20:01:00.000Z"),
        outboxEventId: event.id,
      })
    )
    const repeatedDelivery = await Effect.runPromise(
      repository.markWorkspaceOutboxEventDeliveredEffect({
        deliveredAt: new Date("2026-07-20T20:02:00.000Z"),
        outboxEventId: event.id,
      })
    )
    const stored = await Effect.runPromise(
      repository.findWorkspaceOutboxEventByIdEffect({ outboxEventId: event.id })
    )

    expect(delivered).toMatchObject({ deliveredAt, status: "delivered" })
    expect(retryable).toBeNull()
    expect(repeatedDelivery).toBeNull()
    expect(stored).toMatchObject({
      attemptCount: 0,
      deliveredAt,
      lastErrorMessage: null,
      nextAttemptAt: null,
      status: "delivered",
    })
  })

  it("resolves competing delivered and retryable transitions to delivered", async () => {
    const event = await createOutboxFixture("competing")
    const deliveredAt = new Date("2026-07-20T21:00:00.000Z")

    await Promise.all([
      Effect.runPromise(
        repository.markWorkspaceOutboxEventDeliveredEffect({
          deliveredAt,
          outboxEventId: event.id,
        })
      ),
      Effect.runPromise(
        repository.markWorkspaceOutboxEventRetryableEffect({
          errorMessage: "competing failure",
          nextAttemptAt: new Date("2026-07-20T21:01:00.000Z"),
          outboxEventId: event.id,
        })
      ),
    ])

    const stored = await Effect.runPromise(
      repository.findWorkspaceOutboxEventByIdEffect({ outboxEventId: event.id })
    )

    expect(stored).toMatchObject({
      deliveredAt,
      lastErrorMessage: null,
      nextAttemptAt: null,
      status: "delivered",
    })
  })
})

async function createOutboxFixture(label: string) {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_workspace_outbox_${label}_${runId}`,
    slug: `workspace-outbox-${label}-${runId}`,
  })
  const workspaceRecord = buildWorkspace({
    id: `workspace_outbox_${label}_${runId}`,
    organizationId: organizationRecord.id,
    slug: `outbox-${label}-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)
  await dbClient.db.insert(workspace).values(workspaceRecord)

  return Effect.runPromise(
    repository.createWorkspaceOutboxEventEffect({
      eventName: "workspace.created",
      id: `workspace_outbox_event_${label}_${runId}`,
      idempotencyKey: `workspace.created:${workspaceRecord.id}`,
      organizationId: organizationRecord.id,
      payloadJson: { workspaceId: workspaceRecord.id },
      workspaceId: workspaceRecord.id,
    })
  )
}
