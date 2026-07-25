import { AuditInputError } from "@repo/audit"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { WorkspaceAuditRecordError, WorkspaceQueuePublishError } from "../errors.js"
import { buildWorkspaceActorContext, buildWorkspaceRecord } from "./factories/index.js"
import { createDirectWorkspacesTestHarness } from "./harness.js"

const organizationId = "org_workspaces_harness"
const actor = buildWorkspaceActorContext({ organizationId })

describe("createDirectWorkspacesTestHarness", () => {
  it.effect("keeps workspace, audit, and post-commit outbox state aligned", () =>
    Effect.gen(function* () {
      const harness = createDirectWorkspacesTestHarness()
      const workspace = yield* harness.service.createWorkspaceEffect(actor, {
        name: "Harness Workspace",
        organizationId,
        slug: "harness-workspace",
      })
      const auditEvents = yield* harness.audit.auditService.getResourceTimelineEffect({
        organizationId,
        resource: {
          id: workspace.id,
          type: "workspace",
        },
      })
      const outboxEvent = harness.outbox.records()[0]

      assert.strictEqual(harness.persistenceMode, "direct")
      assert.strictEqual(harness.workspaces.records()[0]?.id, workspace.id)
      assert.strictEqual(auditEvents[0]?.action, "workspace.created")
      assert.strictEqual(outboxEvent?.workspaceId, workspace.id)
      assert.strictEqual(outboxEvent?.status, "delivered")
    })
  )

  it.effect("allows an audit failure without reconstructing unrelated state", () =>
    Effect.gen(function* () {
      const harness = createDirectWorkspacesTestHarness({
        auditRecorder: {
          recordAuditEventEffect: () =>
            Effect.fail(
              new AuditInputError({
                field: "audit",
                message: "Workspaces harness audit failure.",
              })
            ),
        },
      })
      const error = yield* Effect.flip(
        harness.service.createWorkspaceEffect(actor, {
          name: "Retained Workspace",
          organizationId,
          slug: "retained-workspace",
        })
      )
      const auditEvents = yield* harness.audit.auditService.listAuditEventsEffect({
        organizationId,
      })

      assert.instanceOf(error, WorkspaceAuditRecordError)
      assert.strictEqual(harness.persistenceMode, "direct")
      assert.strictEqual(harness.workspaces.records()[0]?.slug, "retained-workspace")
      assert.deepStrictEqual(auditEvents, [])
      assert.deepStrictEqual(harness.outbox.records(), [])
    })
  )

  it.effect("allows a queue failure while preserving retryable outbox state", () =>
    Effect.gen(function* () {
      const harness = createDirectWorkspacesTestHarness({
        queuePublisher: {
          publishWorkspaceCreatedEffect: () =>
            Effect.fail(
              new WorkspaceQueuePublishError({
                cause: new Error("Workspaces harness queue failure."),
              })
            ),
        },
      })
      const workspace = yield* harness.service.createWorkspaceEffect(actor, {
        name: "Retryable Workspace",
        organizationId,
        slug: "retryable-workspace",
      })
      const outboxEvent = harness.outbox.records()[0]

      assert.strictEqual(harness.workspaces.records()[0]?.id, workspace.id)
      assert.strictEqual(outboxEvent?.workspaceId, workspace.id)
      assert.strictEqual(outboxEvent?.status, "retryable")
      assert.strictEqual(outboxEvent?.attemptCount, 1)
      assert.strictEqual(outboxEvent?.lastErrorMessage, "Workspace queue event publishing failed.")
    })
  )

  it.effect("isolates state between harness instances", () =>
    Effect.gen(function* () {
      const first = createDirectWorkspacesTestHarness()
      const second = createDirectWorkspacesTestHarness()
      const workspace = yield* first.service.createWorkspaceEffect(actor, {
        name: "First Harness",
        organizationId,
        slug: "first-harness",
      })
      const secondAuditEvents = yield* second.audit.auditService.listAuditEventsEffect({
        organizationId,
      })

      assert.strictEqual(first.workspaces.records()[0]?.id, workspace.id)
      assert.strictEqual(first.outbox.records().length, 1)
      assert.deepStrictEqual(second.workspaces.records(), [])
      assert.deepStrictEqual(second.outbox.records(), [])
      assert.deepStrictEqual(secondAuditEvents, [])
    })
  )

  it.effect("seeds only the harness-owned workspace store", () =>
    Effect.gen(function* () {
      const seededWorkspace = buildWorkspaceRecord({
        id: "workspace_seeded",
        organizationId,
        slug: "seeded-workspace",
      })
      const harness = createDirectWorkspacesTestHarness({
        workspaceRecords: [seededWorkspace],
      })
      const found = yield* harness.service.getWorkspaceEffect(actor, {
        workspaceId: seededWorkspace.id,
      })

      assert.deepStrictEqual(found, seededWorkspace)
      assert.deepStrictEqual(harness.workspaces.records(), [seededWorkspace])
      assert.deepStrictEqual(harness.outbox.records(), [])
    })
  )
})
