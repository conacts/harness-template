import { AuditInputError, createAuditService, type AuditService } from "@repo/audit"
import { auditTestDate, createMemoryAuditEventRepository } from "@repo/audit/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { DocumentsAuditRecordError } from "../errors.js"
import type { DocumentRecord } from "../repository.js"
import { recordDocumentCreatedAuditEffect, resolveDocumentAuditActor } from "./recorders.js"

describe("document audit recorders", () => {
  it.effect("records document.created events", () =>
    Effect.gen(function* () {
      const audit = createDocumentsAuditService()
      const document = buildDocumentRecord()

      const event = yield* recordDocumentCreatedAuditEffect(audit, {
        actor: {
          id: "key_123",
          type: "api_key",
        },
        document,
      })

      assert.deepStrictEqual(event, {
        action: "document.created",
        actorId: "key_123",
        actorType: "api_key",
        correlationId: null,
        createdAt: auditTestDate,
        id: "audit_document_created",
        idempotencyKey: null,
        message: null,
        metadataJson: {
          createdByUserId: "user_123",
          sourceType: "fixture",
          status: "active",
        },
        occurredAt: auditTestDate,
        organizationId: document.organizationId,
        outcome: "success",
        requestId: null,
        resourceId: document.id,
        resourceType: "document",
        targetId: null,
        targetType: null,
        workflowRunId: null,
      })
    })
  )

  it("resolves actors from explicit input, document users, and system fallback", () => {
    assert.deepStrictEqual(
      resolveDocumentAuditActor({
        actor: {
          id: "key_123",
          type: "api_key",
        },
      }),
      {
        id: "key_123",
        type: "api_key",
      }
    )
    assert.deepStrictEqual(resolveDocumentAuditActor({ createdByUserId: "user_123" }), {
      id: "user_123",
      type: "user",
    })
    assert.deepStrictEqual(resolveDocumentAuditActor({}), {
      type: "system",
    })
  })

  it.effect("maps audit failures to document audit failures", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        recordDocumentCreatedAuditEffect(createFailingAuditService(), {
          document: buildDocumentRecord(),
        })
      )

      assert.ok(error instanceof DocumentsAuditRecordError)
    })
  )
})

function createDocumentsAuditService(): AuditService {
  return createAuditService({
    createId: () => "audit_document_created",
    getRepository: () => createMemoryAuditEventRepository(),
    now: () => auditTestDate,
  })
}

function createFailingAuditService(): AuditService {
  const fail = () =>
    Effect.fail(
      new AuditInputError({
        field: "organizationId",
        message: "Audit organizationId must be a non-empty string.",
      })
    )

  return {
    checkHealthEffect: () =>
      Effect.succeed({
        ok: true,
        packageName: "@repo/audit",
      }),
    getResourceTimelineEffect: fail,
    listAuditEventsEffect: fail,
    recordAuditEventEffect: fail,
  } satisfies AuditService
}

function buildDocumentRecord(): DocumentRecord {
  return {
    createdAt: auditTestDate,
    createdByUserId: "user_123",
    description: null,
    id: "doc_123",
    organizationId: "org_123",
    sourceType: "fixture",
    status: "active",
    title: "Security Policy",
    updatedAt: auditTestDate,
  }
}
