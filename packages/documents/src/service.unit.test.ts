import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AuditInputError, createAuditService, type AuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"

import { documentAuditActions } from "./audit.js"
import {
  DocumentsInputError,
  DocumentsNotFoundError,
  DocumentsParseRunStateError,
} from "./errors.js"
import { createDocumentsService } from "./service.js"
import { createMemoryDocumentsRepository, documentsTestDate } from "./testing/index.js"

describe("createDocumentsService", () => {
  it.effect("returns a health result for the package", () =>
    Effect.gen(function* () {
      const service = createDocumentsService()
      const result = yield* service.checkHealthEffect()

      assert.deepStrictEqual(result, {
        ok: true,
        packageName: "@repo/documents",
      })
    })
  )

  it.effect("creates and lists normalized document records", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createDocumentId: createIdSequence([" doc_1 ", "doc_2"]),
        getAuditService: () => audit.service,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const document = yield* service.createDocumentEffect({
        createdByUserId: " user_1 ",
        description: " Security policy ",
        organizationId: " org_1 ",
        sourceType: "pasted_text",
        title: " Vendor Security Policy ",
      })
      yield* service.createDocumentEffect({
        organizationId: "org_2",
        sourceType: "fixture",
        title: "Other Policy",
      })

      const fetched = yield* service.getDocumentEffect({
        documentId: " doc_1 ",
        organizationId: " org_1 ",
      })
      const documents = yield* service.listDocumentsEffect({
        limit: 10,
        organizationId: " org_1 ",
      })

      assert.deepStrictEqual(document, {
        createdAt: documentsTestDate,
        createdByUserId: "user_1",
        description: "Security policy",
        id: "doc_1",
        organizationId: "org_1",
        sourceType: "pasted_text",
        status: "active",
        title: "Vendor Security Policy",
        updatedAt: documentsTestDate,
      })
      assert.strictEqual(fetched.id, document.id)
      assert.deepStrictEqual(
        documents.map((record) => record.id),
        ["doc_1"]
      )
    })
  )

  it.effect("creates document versions with monotonically increasing numbers", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: createIdSequence(["docver_1", "docver_2"]),
        getAuditService: () => audit.service,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "fixture",
        title: "Security Policy",
      })
      const firstVersion = yield* service.createDocumentVersionEffect({
        byteSize: 42,
        checksumSha256: " checksum ",
        contentType: " text/plain ",
        documentId: document.id,
        organizationId: "org_1",
        originalFilename: " policy.txt ",
        sourceType: "fixture",
      })
      const secondVersion = yield* service.createDocumentVersionEffect({
        contentType: "text/plain",
        documentId: document.id,
        organizationId: "org_1",
        sourceType: "fixture",
      })
      const fetchedVersion = yield* service.getDocumentVersionEffect({
        documentVersionId: " docver_1 ",
        organizationId: " org_1 ",
      })

      assert.strictEqual(firstVersion.versionNumber, 1)
      assert.strictEqual(firstVersion.checksumSha256, "checksum")
      assert.strictEqual(firstVersion.originalFilename, "policy.txt")
      assert.strictEqual(fetchedVersion.id, firstVersion.id)
      assert.strictEqual(secondVersion.versionNumber, 2)
    })
  )

  it.effect("fails loudly when creating a version for a missing document", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        getAuditService: () => audit.service,
        getRepository: () => repository,
      })
      const error = yield* Effect.flip(
        service.createDocumentVersionEffect({
          contentType: "text/plain",
          documentId: "missing_doc",
          organizationId: "org_1",
          sourceType: "fixture",
        })
      )

      assert.instanceOf(error, DocumentsNotFoundError)
      assert.strictEqual(error.resourceType, "document")
      assert.strictEqual(error.resourceId, "missing_doc")
    })
  )

  it.effect("starts and completes parse runs with durable chunks", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createChunkId: createIdSequence(["docchunk_1", "docchunk_2"]),
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createSourceSpanId: createIdSequence(["docspan_1", "docspan_2"]),
        createVersionId: () => "docver_1",
        getAuditService: () => audit.service,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "fixture",
        title: "Security Policy",
      })
      const version = yield* service.createDocumentVersionEffect({
        contentType: "text/plain",
        documentId: document.id,
        organizationId: document.organizationId,
        sourceType: "fixture",
      })
      const parseRun = yield* service.startParseRunEffect({
        documentVersionId: version.id,
        organizationId: document.organizationId,
        parserType: " plain_text ",
      })
      const completed = yield* service.completeParseRunEffect({
        chunks: [
          {
            contentText: " First chunk. ",
            sourceSpans: [
              {
                endOffset: 12,
                spanKind: "text_offset",
                startOffset: 0,
              },
            ],
            tokenCount: 2,
          },
          {
            contentHash: " hash_2 ",
            contentText: "Second chunk.",
          },
        ],
        organizationId: document.organizationId,
        parseRunId: parseRun.id,
      })
      const chunks = yield* service.listDocumentChunksEffect({
        limit: 10,
        organizationId: document.organizationId,
        parseRunId: parseRun.id,
      })

      assert.strictEqual(parseRun.status, "running")
      assert.strictEqual(completed.parseRun.status, "completed")
      assert.strictEqual(completed.parseRun.chunkCount, 2)
      assert.deepStrictEqual(
        completed.sourceSpans.map((sourceSpan) => ({
          chunkId: sourceSpan.documentChunkId,
          endOffset: sourceSpan.endOffset,
          id: sourceSpan.id,
          spanKind: sourceSpan.spanKind,
          startOffset: sourceSpan.startOffset,
        })),
        [
          {
            chunkId: "docchunk_1",
            endOffset: 12,
            id: "docspan_1",
            spanKind: "text_offset",
            startOffset: 0,
          },
        ]
      )
      assert.deepStrictEqual(
        completed.chunks.map((chunk) => ({
          contentHash: chunk.contentHash,
          contentText: chunk.contentText,
          id: chunk.id,
          index: chunk.chunkIndex,
          tokenCount: chunk.tokenCount,
        })),
        [
          {
            contentHash: null,
            contentText: "First chunk.",
            id: "docchunk_1",
            index: 0,
            tokenCount: 2,
          },
          {
            contentHash: "hash_2",
            contentText: "Second chunk.",
            id: "docchunk_2",
            index: 1,
            tokenCount: null,
          },
        ]
      )
      assert.deepStrictEqual(
        chunks.map((chunk) => chunk.id),
        ["docchunk_1", "docchunk_2"]
      )
    })
  )

  it.effect("fails parse runs and rejects terminal parse-run transitions", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createVersionId: () => "docver_1",
        getAuditService: () => audit.service,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "fixture",
        title: "Security Policy",
      })
      const version = yield* service.createDocumentVersionEffect({
        contentType: "text/plain",
        documentId: document.id,
        organizationId: document.organizationId,
        sourceType: "fixture",
      })
      const parseRun = yield* service.startParseRunEffect({
        documentVersionId: version.id,
        organizationId: document.organizationId,
        parserType: "plain_text",
      })
      const failed = yield* service.failParseRunEffect({
        errorMessage: " Parser failed. ",
        organizationId: document.organizationId,
        parseRunId: parseRun.id,
      })
      const error = yield* Effect.flip(
        service.completeParseRunEffect({
          chunks: [
            {
              contentText: "Chunk.",
            },
          ],
          organizationId: document.organizationId,
          parseRunId: parseRun.id,
        })
      )

      assert.strictEqual(failed.status, "failed")
      assert.strictEqual(failed.errorMessage, "Parser failed.")
      assert.instanceOf(error, DocumentsParseRunStateError)
      assert.strictEqual(error.status, "failed")
    })
  )

  it.effect("rejects invalid lifecycle input", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        getAuditService: () => audit.service,
        getRepository: () => repository,
      })
      const emptyTitle = yield* Effect.flip(
        service.createDocumentEffect({
          organizationId: "org_1",
          sourceType: "fixture",
          title: " ",
        })
      )
      const unscopedChunks = yield* Effect.flip(
        service.listDocumentChunksEffect({
          organizationId: "org_1",
        })
      )

      assert.instanceOf(emptyTitle, DocumentsInputError)
      assert.strictEqual(emptyTitle.field, "title")
      assert.instanceOf(unscopedChunks, DocumentsInputError)
      assert.strictEqual(unscopedChunks.field, "documentVersionId")
    })
  )

  it.effect("emits audit events for successful document lifecycle transitions", () =>
    Effect.gen(function* () {
      const audit = createTestAuditHarness()
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createChunkId: () => "docchunk_1",
        createDocumentId: () => "doc_1",
        createParseRunId: createIdSequence(["docparse_1", "docparse_2"]),
        createSourceSpanId: () => "docspan_1",
        createVersionId: createIdSequence(["docver_1", "docver_2"]),
        getAuditService: () => audit.service,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const document = yield* service.createDocumentEffect({
        actor: {
          id: "api_key_1",
          type: "api_key",
        },
        createdByUserId: "user_1",
        organizationId: "org_1",
        sourceType: "fixture",
        title: "Security Policy",
      })
      const failedVersion = yield* service.createDocumentVersionEffect({
        contentType: "text/plain",
        documentId: document.id,
        organizationId: document.organizationId,
        sourceType: "fixture",
      })
      const failedParseRun = yield* service.startParseRunEffect({
        documentVersionId: failedVersion.id,
        organizationId: document.organizationId,
        parserType: "plain_text",
      })
      yield* service.failParseRunEffect({
        errorMessage: "Parser failed.",
        organizationId: document.organizationId,
        parseRunId: failedParseRun.id,
      })
      const completedVersion = yield* service.createDocumentVersionEffect({
        contentType: "text/plain",
        documentId: document.id,
        organizationId: document.organizationId,
        sourceType: "fixture",
      })
      const completedParseRun = yield* service.startParseRunEffect({
        documentVersionId: completedVersion.id,
        organizationId: document.organizationId,
        parserType: "plain_text",
      })
      yield* service.completeParseRunEffect({
        chunks: [
          {
            contentText: "Chunk.",
            sourceSpans: [
              {
                endOffset: 6,
                spanKind: "text_offset",
                startOffset: 0,
              },
            ],
          },
        ],
        organizationId: document.organizationId,
        parseRunId: completedParseRun.id,
      })

      const events = yield* audit.service.listAuditEventsEffect({
        limit: 20,
        organizationId: document.organizationId,
      })
      const actions = events.map((event) => event.action).sort()
      const documentCreated = events.find((event) => event.action === documentAuditActions.created)
      const parseCompleted = events.find(
        (event) => event.action === documentAuditActions.parseCompleted
      )
      const parseFailed = events.find((event) => event.action === documentAuditActions.parseFailed)

      assert.deepStrictEqual(actions, [
        "document.created",
        "document.parse.completed",
        "document.parse.failed",
        "document.parse.started",
        "document.parse.started",
        "document.version.created",
        "document.version.created",
      ])
      assert.strictEqual(documentCreated?.actorType, "api_key")
      assert.strictEqual(documentCreated?.actorId, "api_key_1")
      assert.strictEqual(documentCreated?.resourceType, "document")
      assert.strictEqual(parseCompleted?.outcome, "success")
      assert.strictEqual(parseCompleted?.metadataJson?.sourceSpanCount, 1)
      assert.strictEqual(parseFailed?.outcome, "failure")
      assert.strictEqual(parseFailed?.message, "Document parse failed.")
    })
  )

  it.effect("stops composed downstream work when audit event recording fails", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        getAuditService: () => createFailingAuditService(),
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const error = yield* Effect.flip(
        Effect.gen(function* () {
          const document = yield* service.createDocumentEffect({
            organizationId: "org_1",
            sourceType: "fixture",
            title: "Security Policy",
          })

          yield* service.createDocumentVersionEffect({
            contentType: "text/plain",
            documentId: document.id,
            organizationId: document.organizationId,
            sourceType: "fixture",
          })
        })
      )
      const versions = yield* repository.listDocumentVersionsEffect({
        documentId: "doc_1",
        organizationId: "org_1",
      })

      assert.instanceOf(error, AuditInputError)
      assert.deepStrictEqual(versions, [])
    })
  )
})

function createTestAuditHarness() {
  const repository = createMemoryAuditEventRepository()
  const service = createAuditService({
    createId: createAuditEventIdFactory(),
    getRepository: () => repository,
    now: () => documentsTestDate,
  })

  return {
    repository,
    service,
  }
}

function createAuditEventIdFactory(): () => string {
  let index = 0

  return () => {
    index += 1

    return `audit_documents_${index}`
  }
}

function createFailingAuditService(): AuditService {
  const fail = () =>
    Effect.fail(
      new AuditInputError({
        field: "audit",
        message: "Audit is unavailable.",
      })
    )

  return {
    checkHealthEffect: () =>
      Effect.succeed({
        ok: true,
        packageName: "@repo/audit",
      }),
    getResourceTimelineEffect: () => Effect.succeed([]),
    listAuditEventsEffect: () => Effect.succeed([]),
    recordAuditEventEffect: fail,
  } satisfies AuditService
}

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
