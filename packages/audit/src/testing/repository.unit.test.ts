import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AuditRepositoryError } from "../errors.js"
import { createMemoryAuditEventRepository } from "./repository.js"
import { auditTestDate } from "./types.js"

describe("memory audit event repository", () => {
  it.effect("returns an isolated default clock value for each record", () =>
    Effect.gen(function* () {
      const repository = createMemoryAuditEventRepository()
      const input = {
        action: "workspace.created",
        actorType: "api_key" as const,
        organizationId: "org_1",
        outcome: "success" as const,
        resourceId: "workspace_1",
        resourceType: "workspace",
      }

      const first = yield* repository.createAuditEventEffect({
        ...input,
        id: "audit_event_1",
      })
      first.createdAt.setUTCFullYear(2030)
      const second = yield* repository.createAuditEventEffect({
        ...input,
        id: "audit_event_2",
      })

      assert.strictEqual(second.createdAt.getTime(), auditTestDate.getTime())
      assert.notStrictEqual(second.createdAt, auditTestDate)
    })
  )

  it.effect("rejects duplicate audit event ids like the database primary key", () =>
    Effect.gen(function* () {
      const repository = createMemoryAuditEventRepository({
        now: () => auditTestDate,
      })
      const input = {
        action: "workspace.created",
        actorType: "api_key" as const,
        id: "audit_duplicate",
        organizationId: "org_1",
        outcome: "success" as const,
        resourceId: "workspace_1",
        resourceType: "workspace",
      }

      yield* repository.createAuditEventEffect(input)
      const error = yield* Effect.flip(repository.createAuditEventEffect(input))
      const records = yield* repository.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
      })

      assert.instanceOf(error, AuditRepositoryError)
      assert.strictEqual(error.operation, "createAuditEvent")
      assert.deepStrictEqual(
        records.map((record) => record.id),
        ["audit_duplicate"]
      )
    })
  )

  it.effect("filters by idempotency key", () =>
    Effect.gen(function* () {
      const repository = createMemoryAuditEventRepository({
        now: () => auditTestDate,
      })

      yield* repository.createAuditEventEffect({
        action: "workspace.created",
        actorType: "api_key",
        id: "audit_event_1",
        idempotencyKey: "event_1",
        organizationId: "org_1",
        outcome: "success",
        resourceId: "workspace_1",
        resourceType: "workspace",
      })
      yield* repository.createAuditEventEffect({
        action: "workspace.created",
        actorType: "api_key",
        id: "audit_event_2",
        idempotencyKey: "event_2",
        organizationId: "org_1",
        outcome: "success",
        resourceId: "workspace_1",
        resourceType: "workspace",
      })

      const records = yield* repository.listAuditEventsEffect({
        idempotencyKey: "event_1",
        limit: 10,
        organizationId: "org_1",
      })

      assert.deepStrictEqual(
        records.map((record) => record.id),
        ["audit_event_1"]
      )
    })
  )

  it.effect("uses the immutable id as the final descending tie-breaker", () =>
    Effect.gen(function* () {
      const repository = createMemoryAuditEventRepository({
        now: () => auditTestDate,
      })
      const input = {
        action: "workspace.updated",
        actorType: "api_key" as const,
        occurredAt: auditTestDate,
        organizationId: "org_1",
        outcome: "success" as const,
        resourceId: "workspace_1",
        resourceType: "workspace",
      }

      for (const id of [
        "audit_tie_x_a",
        "audit_tie_x😀",
        "audit_tie_x-a",
        "audit_tie_x\uE000",
        "audit_tie_xé",
      ]) {
        yield* repository.createAuditEventEffect({ ...input, id })
      }

      const records = yield* repository.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
      })

      assert.deepStrictEqual(
        records.map((record) => record.id),
        ["audit_tie_x😀", "audit_tie_x\uE000", "audit_tie_xé", "audit_tie_x_a", "audit_tie_x-a"]
      )
    })
  )
})
