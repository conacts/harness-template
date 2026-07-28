import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AuditInputError, AuditMetadataError, AuditRepositoryError } from "./errors.js"
import { createAuditService } from "./service.js"
import {
  auditEventInputBuilder,
  auditTestDate,
  createMemoryAuditEventRepository,
} from "./testing/index.js"

describe("createAuditService", () => {
  it.effect("records audit events with redacted metadata", () =>
    Effect.gen(function* () {
      const repository = createMemoryAuditEventRepository()
      const service = createAuditService({
        createId: () => "audit_1",
        getRepository: () => repository,
        now: () => auditTestDate,
      })
      const record = yield* service.recordAuditEventEffect(
        auditEventInputBuilder()
          .forOrganization(" org_1 ")
          .actor({
            id: " api_key_1 ",
            type: "api_key",
          })
          .resource({
            id: " workspace_1 ",
            type: " workspace ",
          })
          .metadata({
            count: 1,
            nested: {
              safe: true,
              token: "secret-token",
            },
            rawPrompt: "do not store this",
          })
          .build()
      )

      assert.deepStrictEqual(record, {
        action: "workspace.created",
        actorId: "api_key_1",
        actorType: "api_key",
        correlationId: null,
        createdAt: auditTestDate,
        id: "audit_1",
        idempotencyKey: null,
        message: null,
        metadataJson: {
          count: 1,
          nested: {
            safe: true,
            token: "[REDACTED]",
          },
          rawPrompt: "[REDACTED]",
        },
        occurredAt: auditTestDate,
        organizationId: "org_1",
        outcome: "success",
        requestId: null,
        resourceId: "workspace_1",
        resourceType: "workspace",
        targetId: null,
        targetType: null,
        workflowRunId: null,
      })
    })
  )

  it.effect("normalizes target and correlation context fields", () =>
    Effect.gen(function* () {
      const repository = createMemoryAuditEventRepository()
      const service = createAuditService({
        createId: () => " audit_1 ",
        getRepository: () => repository,
        now: () => auditTestDate,
      })
      const record = yield* service.recordAuditEventEffect(
        auditEventInputBuilder()
          .with({
            context: {
              correlationId: " correlation_1 ",
              idempotencyKey: " idempotency_1 ",
              requestId: " request_1 ",
              workflowRunId: " workflow_1 ",
            },
            message: " Workspace created. ",
            target: {
              id: " document_1 ",
              type: " document ",
            },
          })
          .build()
      )

      assert.strictEqual(record.id, "audit_1")
      assert.strictEqual(record.correlationId, "correlation_1")
      assert.strictEqual(record.idempotencyKey, "idempotency_1")
      assert.strictEqual(record.message, "Workspace created.")
      assert.strictEqual(record.requestId, "request_1")
      assert.strictEqual(record.targetId, "document_1")
      assert.strictEqual(record.targetType, "document")
      assert.strictEqual(record.workflowRunId, "workflow_1")
    })
  )

  it.effect("lists audit events and resource timelines by organization", () =>
    Effect.gen(function* () {
      const repository = createMemoryAuditEventRepository()
      const service = createAuditService({
        createId: createIdSequence(["audit_1", "audit_2", "audit_3"]),
        getRepository: () => repository,
        now: () => auditTestDate,
      })

      yield* service.recordAuditEventEffect(
        auditEventInputBuilder()
          .forOrganization("org_1")
          .resource({
            id: "workspace_1",
            type: "workspace",
          })
          .build()
      )
      yield* service.recordAuditEventEffect(
        auditEventInputBuilder()
          .forOrganization("org_1")
          .action("workspace.updated")
          .resource({
            id: "workspace_1",
            type: "workspace",
          })
          .build()
      )
      yield* service.recordAuditEventEffect(
        auditEventInputBuilder()
          .forOrganization("org_2")
          .resource({
            id: "workspace_2",
            type: "workspace",
          })
          .build()
      )

      const orgEvents = yield* service.listAuditEventsEffect({
        organizationId: "org_1",
      })
      const timeline = yield* service.getResourceTimelineEffect({
        organizationId: "org_1",
        resource: {
          id: "workspace_1",
          type: "workspace",
        },
      })

      assert.deepStrictEqual(
        orgEvents.map((event) => event.id),
        ["audit_1", "audit_2"]
      )
      assert.deepStrictEqual(
        timeline.map((event) => event.action),
        ["workspace.created", "workspace.updated"]
      )
    })
  )

  it.effect("lists audit events by idempotency key", () =>
    Effect.gen(function* () {
      const repository = createMemoryAuditEventRepository()
      const service = createAuditService({
        createId: createIdSequence(["audit_1", "audit_2", "audit_3"]),
        getRepository: () => repository,
        now: () => auditTestDate,
      })

      yield* service.recordAuditEventEffect(
        auditEventInputBuilder()
          .forOrganization("org_1")
          .with({
            context: {
              idempotencyKey: " event_1 ",
            },
          })
          .build()
      )
      yield* service.recordAuditEventEffect(
        auditEventInputBuilder()
          .forOrganization("org_1")
          .with({
            context: {
              idempotencyKey: "event_2",
            },
          })
          .build()
      )
      yield* service.recordAuditEventEffect(
        auditEventInputBuilder()
          .forOrganization("org_2")
          .with({
            context: {
              idempotencyKey: "event_1",
            },
          })
          .build()
      )

      const events = yield* service.listAuditEventsEffect({
        idempotencyKey: " event_1 ",
        organizationId: "org_1",
      })

      assert.deepStrictEqual(
        events.map((event) => event.id),
        ["audit_1"]
      )
    })
  )

  it.effect("fails loudly for invalid event input", () =>
    Effect.gen(function* () {
      let repositoryResolved = false
      const service = createAuditService({
        getRepository: () => {
          repositoryResolved = true
          throw new Error("repository unavailable")
        },
      })
      const error = yield* Effect.flip(
        service.recordAuditEventEffect(
          auditEventInputBuilder()
            .forOrganization(" ")
            .resource({
              id: "workspace_1",
              type: "workspace",
            })
            .build()
        )
      )

      assert.instanceOf(error, AuditInputError)
      assert.strictEqual(error.field, "organizationId")
      assert.strictEqual(repositoryResolved, false)
    })
  )

  it.effect("fails loudly when generated ids are invalid", () =>
    Effect.gen(function* () {
      const service = createAuditService({
        createId: () => " ",
        getRepository: () => createMemoryAuditEventRepository(),
      })
      const error = yield* Effect.flip(
        service.recordAuditEventEffect(auditEventInputBuilder().build())
      )

      assert.instanceOf(error, AuditInputError)
      assert.strictEqual(error.field, "id")
    })
  )

  it.effect("fails loudly for invalid event dates", () =>
    Effect.gen(function* () {
      const service = createAuditService({
        getRepository: () => createMemoryAuditEventRepository(),
      })
      const error = yield* Effect.flip(
        service.recordAuditEventEffect(
          auditEventInputBuilder()
            .with({
              occurredAt: new Date(Number.NaN),
            })
            .build()
        )
      )

      assert.instanceOf(error, AuditInputError)
      assert.strictEqual(error.field, "occurredAt")
    })
  )

  it.effect("fails loudly for blank list filters", () =>
    Effect.gen(function* () {
      let repositoryResolved = false
      const service = createAuditService({
        getRepository: () => {
          repositoryResolved = true
          throw new Error("repository unavailable")
        },
      })
      const error = yield* Effect.flip(
        service.listAuditEventsEffect({
          action: " ",
          organizationId: "org_1",
        })
      )

      assert.instanceOf(error, AuditInputError)
      assert.strictEqual(error.field, "action")
      assert.strictEqual(repositoryResolved, false)
    })
  )

  it.effect("rejects non-json metadata", () =>
    Effect.gen(function* () {
      let repositoryResolved = false
      const service = createAuditService({
        getRepository: () => {
          repositoryResolved = true
          throw new Error("repository unavailable")
        },
      })
      const error = yield* Effect.flip(
        service.recordAuditEventEffect(
          auditEventInputBuilder()
            .metadata({
              startedAt: new Date("2026-05-20T00:00:00.000Z"),
            })
            .build()
        )
      )

      assert.instanceOf(error, AuditMetadataError)
      assert.strictEqual(error.path, "$.startedAt")
      assert.strictEqual(repositoryResolved, false)
    })
  )

  it.effect("reports repository failures only after valid input normalization", () =>
    Effect.gen(function* () {
      const service = createAuditService({
        getRepository: () => {
          throw new Error("repository unavailable")
        },
      })
      const error = yield* Effect.flip(
        service.recordAuditEventEffect(auditEventInputBuilder().build())
      )

      assert.instanceOf(error, AuditRepositoryError)
      assert.strictEqual(error.operation, "resolveAuditEventRepository")
    })
  )
})

function createIdSequence(ids: string[]): () => string {
  let index = 0

  return () => {
    const id = ids[index]

    if (id === undefined || id.length === 0) {
      throw new Error("Test id sequence exhausted.")
    }

    index += 1

    return id
  }
}
