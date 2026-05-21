import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import { createDocumentsService, DocumentsNotFoundError } from "@repo/documents"
import { createMemoryDocumentsRepository, documentsTestDate } from "@repo/documents/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createDocumentsApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("createDocumentsApiService", () => {
  it.effect("exposes the minimal document lifecycle path", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const auditRepository = createMemoryAuditEventRepository()
      const audit = createAuditService({
        createId: createIdSequence(["audit_1", "audit_2", "audit_3", "audit_4"]),
        getRepository: () => auditRepository,
        now: () => documentsTestDate,
      })
      const documents = createDocumentsService({
        createChunkId: createIdSequence(["docchunk_1", "docchunk_2"]),
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createSourceSpanId: createIdSequence(["docspan_1", "docspan_2"]),
        createVersionId: () => "docver_1",
        getAuditService: () => audit,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const service = createDocumentsApiService({
        documents,
      })
      const document = yield* service.createDocumentEffect(validActor, {
        description: " Pasted policy. ",
        organizationId: "org_123",
        title: " Security Policy ",
      })
      const version = yield* service.createTextVersionEffect(validActor, {
        documentId: document.id,
        values: {
          contentText: "Alpha beta\n\nGamma delta",
          organizationId: document.organizationId,
          originalFilename: " policy.txt ",
        },
      })
      const parsed = yield* service.parseTextVersionEffect(validActor, {
        documentVersionId: version.id,
        values: {
          contentText: "Alpha beta\n\nGamma delta",
          maxChunkCharacters: 100,
          organizationId: document.organizationId,
        },
      })
      const listed = yield* service.listChunksEffect(validActor, {
        documentVersionId: version.id,
        query: {
          organizationId: document.organizationId,
        },
      })
      const events = yield* audit.listAuditEventsEffect({
        limit: 10,
        organizationId: document.organizationId,
      })

      assert.strictEqual(document.id, "doc_1")
      assert.strictEqual(document.sourceType, "pasted_text")
      assert.strictEqual(version.id, "docver_1")
      assert.strictEqual(version.byteSize, 23)
      assert.match(version.checksumSha256 ?? "", /^[a-f0-9]{64}$/)
      assert.strictEqual(parsed.parseRun.status, "completed")
      assert.deepStrictEqual(
        parsed.chunks.map((chunk) => chunk.contentText),
        ["Alpha beta", "Gamma delta"]
      )
      assert.deepStrictEqual(
        parsed.sourceSpans.map((span) => span.documentChunkId),
        ["docchunk_1", "docchunk_2"]
      )
      assert.deepStrictEqual(
        listed.chunks.map((chunk) => chunk.id),
        ["docchunk_1", "docchunk_2"]
      )
      assert.deepStrictEqual(events.map((event) => event.action).sort(), [
        "document.created",
        "document.parse.completed",
        "document.parse.started",
        "document.version.created",
      ])
    })
  )

  it.effect("rejects parsing text that does not match the version checksum", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const audit = createAuditService({
        getRepository: () => createMemoryAuditEventRepository(),
        now: () => documentsTestDate,
      })
      const documents = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        getAuditService: () => audit,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const service = createDocumentsApiService({
        documents,
      })
      const document = yield* service.createDocumentEffect(validActor, {
        organizationId: "org_123",
        title: "Security Policy",
      })
      const version = yield* service.createTextVersionEffect(validActor, {
        documentId: document.id,
        values: {
          contentText: "Original text",
          organizationId: document.organizationId,
        },
      })
      const error = yield* Effect.flip(
        service.parseTextVersionEffect(validActor, {
          documentVersionId: version.id,
          values: {
            contentText: "Different text",
            organizationId: document.organizationId,
          },
        })
      )

      assert.strictEqual(error._tag, "DocumentVersionContentMismatchError")
    })
  )

  it.effect("fails chunk listing when the version does not exist", () =>
    Effect.gen(function* () {
      const documents = createDocumentsService({
        getRepository: () => createMemoryDocumentsRepository(),
      })
      const service = createDocumentsApiService({
        documents,
      })
      const error = yield* Effect.flip(
        service.listChunksEffect(validActor, {
          documentVersionId: "docver_missing",
          query: {
            organizationId: "org_123",
          },
        })
      )

      assert.strictEqual(error._tag, "DocumentsNotFoundError")
      assert.instanceOf(error, DocumentsNotFoundError)
      assert.strictEqual(error.resourceId, "docver_missing")
      assert.strictEqual(error.resourceType, "document_version")
    })
  )

  it.effect("marks parse runs failed when parser execution fails", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const auditRepository = createMemoryAuditEventRepository()
      const audit = createAuditService({
        createId: createIdSequence(["audit_1", "audit_2", "audit_3", "audit_4"]),
        getRepository: () => auditRepository,
        now: () => documentsTestDate,
      })
      const documents = createDocumentsService({
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createVersionId: () => "docver_1",
        getAuditService: () => audit,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const service = createDocumentsApiService({
        documents,
      })
      const document = yield* service.createDocumentEffect(validActor, {
        organizationId: "org_123",
        title: "Security Policy",
      })
      const version = yield* service.createTextVersionEffect(validActor, {
        documentId: document.id,
        values: {
          contentText: "Original text",
          organizationId: document.organizationId,
        },
      })
      const error = yield* Effect.flip(
        service.parseTextVersionEffect(validActor, {
          documentVersionId: version.id,
          values: {
            contentText: "Original text",
            maxChunkCharacters: 0,
            organizationId: document.organizationId,
          },
        })
      )
      const events = yield* audit.listAuditEventsEffect({
        limit: 10,
        organizationId: document.organizationId,
      })

      assert.strictEqual(error._tag, "DocumentsParseResultError")
      assert.deepStrictEqual(events.map((event) => event.action).sort(), [
        "document.created",
        "document.parse.failed",
        "document.parse.started",
        "document.version.created",
      ])
    })
  )
})

function createIdSequence(values: readonly string[]): () => string {
  const remaining = [...values]

  return () => {
    const value = remaining.shift()

    if (!value) {
      throw new Error("No ids remain in test id sequence.")
    }

    return value
  }
}
