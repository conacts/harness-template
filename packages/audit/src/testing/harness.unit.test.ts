import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AuditRepositoryError } from "../errors.js"
import type { AuditEventRecord } from "../repository.js"
import { auditEventInputBuilder } from "./builders/index.js"
import { createAuditTestHarness } from "./harness.js"
import { auditTestDate } from "./types.js"

describe("createAuditTestHarness", () => {
  it.effect("uses deterministic ids and isolated service and repository clocks", () =>
    Effect.gen(function* () {
      const { auditService } = createAuditTestHarness()
      const first = yield* auditService.recordAuditEventEffect(
        auditEventInputBuilder().action("workspace.created").build()
      )

      first.occurredAt.setUTCFullYear(2030)
      first.createdAt.setUTCFullYear(2030)

      const second = yield* auditService.recordAuditEventEffect(
        auditEventInputBuilder().action("workspace.updated").build()
      )
      const { auditService: independentAuditService } = createAuditTestHarness()
      const independent = yield* independentAuditService.recordAuditEventEffect(
        auditEventInputBuilder().action("workspace.created").build()
      )

      assert.strictEqual(first.id, "audit_test_1")
      assert.strictEqual(second.id, "audit_test_2")
      assert.strictEqual(independent.id, "audit_test_1")
      assert.strictEqual(second.occurredAt.getTime(), auditTestDate.getTime())
      assert.strictEqual(second.createdAt.getTime(), auditTestDate.getTime())
      assert.strictEqual(independent.occurredAt.getTime(), auditTestDate.getTime())
      assert.strictEqual(independent.createdAt.getTime(), auditTestDate.getTime())
      assert.notStrictEqual(second.occurredAt, auditTestDate)
      assert.notStrictEqual(second.createdAt, auditTestDate)
      assert.notStrictEqual(second.occurredAt, second.createdAt)
    })
  )

  it.effect("accepts caller ids and clocks while preserving seeded records", () =>
    Effect.gen(function* () {
      const seededRecord = createSeededRecord()
      const customDate = new Date("2026-07-25T12:00:00.000Z")
      const { auditRepository, auditService } = createAuditTestHarness({
        createId: () => "audit_custom_1",
        now: () => customDate,
        records: [seededRecord],
      })
      const created = yield* auditService.recordAuditEventEffect(
        auditEventInputBuilder()
          .forOrganization("org_audit_test")
          .action("workspace.updated")
          .build()
      )
      const records = yield* auditRepository.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_audit_test",
      })

      assert.strictEqual(created.id, "audit_custom_1")
      assert.strictEqual(created.occurredAt, customDate)
      assert.strictEqual(created.createdAt, customDate)
      assert.deepStrictEqual(
        records.map((record) => record.id),
        ["audit_custom_1", seededRecord.id]
      )
    })
  )

  it.effect("continues the default id sequence after seeded harness ids", () =>
    Effect.gen(function* () {
      const { auditService } = createAuditTestHarness({
        records: [createSeededRecord("audit_test_1"), createSeededRecord("audit_other")],
      })
      const recorded = yield* auditService.recordAuditEventEffect(
        auditEventInputBuilder().action("workspace.updated").build()
      )

      assert.strictEqual(recorded.id, "audit_test_2")
    })
  )

  it.effect("continues the default id sequence beyond the safe integer boundary", () =>
    Effect.gen(function* () {
      const { auditService } = createAuditTestHarness({
        records: [createSeededRecord("audit_test_9007199254740990")],
      })
      const input = auditEventInputBuilder().action("workspace.updated").build()

      const first = yield* auditService.recordAuditEventEffect(input)
      const second = yield* auditService.recordAuditEventEffect(input)
      const third = yield* auditService.recordAuditEventEffect(input)

      assert.deepStrictEqual(
        [first.id, second.id, third.id],
        [
          "audit_test_9007199254740991",
          "audit_test_9007199254740992",
          "audit_test_9007199254740993",
        ]
      )
    })
  )

  it.effect("redacts metadata through the real audit service", () =>
    Effect.gen(function* () {
      const { auditService } = createAuditTestHarness()
      const record = yield* auditService.recordAuditEventEffect(
        auditEventInputBuilder()
          .metadata({
            nested: {
              safe: true,
              token: "secret-token",
            },
            rawPrompt: "do not store this",
          })
          .build()
      )

      assert.deepStrictEqual(record.metadataJson, {
        nested: {
          safe: true,
          token: "[REDACTED]",
        },
        rawPrompt: "[REDACTED]",
      })
    })
  )

  it.effect("preserves duplicate-id typed failure semantics", () =>
    Effect.gen(function* () {
      const { auditRepository, auditService } = createAuditTestHarness({
        createId: () => "audit_duplicate",
      })
      const input = auditEventInputBuilder().build()

      yield* auditService.recordAuditEventEffect(input)
      const error = yield* Effect.flip(auditService.recordAuditEventEffect(input))
      const records = yield* auditRepository.listAuditEventsEffect({
        limit: 10,
        organizationId: input.organizationId,
      })

      assert.instanceOf(error, AuditRepositoryError)
      assert.strictEqual(error.operation, "createAuditEvent")
      assert.deepStrictEqual(
        records.map((record) => record.id),
        ["audit_duplicate"]
      )
    })
  )
})

function createSeededRecord(id = "audit_seeded_1"): AuditEventRecord {
  const seededDate = new Date("2026-07-24T12:00:00.000Z")

  return {
    action: "workspace.created",
    actorId: null,
    actorType: "system",
    correlationId: null,
    createdAt: seededDate,
    id,
    idempotencyKey: null,
    message: null,
    metadataJson: null,
    occurredAt: seededDate,
    organizationId: "org_audit_test",
    outcome: "success",
    requestId: null,
    resourceId: "workspace_seeded_1",
    resourceType: "workspace",
    targetId: null,
    targetType: null,
    workflowRunId: null,
  }
}
