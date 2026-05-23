import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  buildCreateDocumentChunkRecordInput,
  buildCreateDocumentParseRunRecordInput,
  buildCreateDocumentRecordInput,
  buildCreateDocumentSourceSpanRecordInput,
  buildCreateDocumentVersionRecordInput,
  createMemoryDocumentsRepository,
  documentRecordInputBuilder,
  documentsTestDate,
} from "./testing/index.js"

describe("memory documents repository", () => {
  it.effect("creates and scopes document records by organization", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const document = yield* repository.createDocumentEffect(
        documentRecordInputBuilder()
          .id("doc_1")
          .forOrganization("org_1")
          .title("Security Policy")
          .build()
      )
      yield* repository.createDocumentEffect(
        buildCreateDocumentRecordInput({
          id: "doc_2",
          organizationId: "org_2",
          title: "Other Policy",
        })
      )

      assert.deepStrictEqual(document, {
        createdAt: documentsTestDate,
        createdByUserId: null,
        description: null,
        id: "doc_1",
        organizationId: "org_1",
        sourceType: "fixture",
        status: "active",
        title: "Security Policy",
        updatedAt: documentsTestDate,
      })

      const scopedDocuments = yield* repository.listDocumentsEffect({
        limit: 10,
        organizationId: "org_1",
      })
      const fetched = yield* repository.getDocumentEffect({
        documentId: "doc_1",
        organizationId: "org_1",
      })
      const crossOrganizationFetch = yield* repository.getDocumentEffect({
        documentId: "doc_1",
        organizationId: "org_2",
      })

      assert.deepStrictEqual(
        scopedDocuments.map((record) => record.id),
        ["doc_1"]
      )
      assert.strictEqual(fetched?.id, "doc_1")
      assert.strictEqual(crossOrganizationFetch, null)
    })
  )

  it.effect("stores versions, parse runs, chunks, and source spans", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const document = yield* repository.createDocumentEffect(buildCreateDocumentRecordInput())
      const firstVersion = yield* repository.createDocumentVersionEffect(
        buildCreateDocumentVersionRecordInput({
          documentId: document.id,
          id: "docver_1",
          organizationId: document.organizationId,
          versionNumber: 1,
        })
      )
      yield* repository.createDocumentVersionEffect(
        buildCreateDocumentVersionRecordInput({
          documentId: document.id,
          id: "docver_2",
          organizationId: document.organizationId,
          versionNumber: 2,
        })
      )
      const parseRun = yield* repository.createDocumentParseRunEffect(
        buildCreateDocumentParseRunRecordInput({
          documentId: document.id,
          documentVersionId: firstVersion.id,
          organizationId: document.organizationId,
          status: "running",
        })
      )
      const laterChunk = yield* repository.createDocumentChunkEffect(
        buildCreateDocumentChunkRecordInput({
          chunkIndex: 1,
          contentText: "Second chunk.",
          documentId: document.id,
          documentParseRunId: parseRun.id,
          documentVersionId: firstVersion.id,
          id: "docchunk_2",
          organizationId: document.organizationId,
        })
      )
      const firstChunk = yield* repository.createDocumentChunkEffect(
        buildCreateDocumentChunkRecordInput({
          chunkIndex: 0,
          contentText: "First chunk.",
          documentId: document.id,
          documentParseRunId: parseRun.id,
          documentVersionId: firstVersion.id,
          id: "docchunk_1",
          organizationId: document.organizationId,
        })
      )
      yield* repository.createDocumentSourceSpanEffect(
        buildCreateDocumentSourceSpanRecordInput({
          documentChunkId: firstChunk.id,
          documentId: document.id,
          documentVersionId: firstVersion.id,
          endOffset: 12,
          id: "docspan_1",
          organizationId: document.organizationId,
          startOffset: 0,
        })
      )
      yield* repository.createDocumentSourceSpanEffect(
        buildCreateDocumentSourceSpanRecordInput({
          documentChunkId: laterChunk.id,
          documentId: document.id,
          documentVersionId: firstVersion.id,
          endOffset: 25,
          id: "docspan_2",
          organizationId: document.organizationId,
          startOffset: 13,
        })
      )

      const versions = yield* repository.listDocumentVersionsEffect({
        documentId: document.id,
        organizationId: document.organizationId,
      })
      const chunks = yield* repository.listDocumentChunksEffect({
        documentVersionId: firstVersion.id,
        limit: 10,
        organizationId: document.organizationId,
      })
      const spans = yield* repository.listDocumentSourceSpansEffect({
        documentVersionId: firstVersion.id,
        limit: 10,
        organizationId: document.organizationId,
      })

      assert.deepStrictEqual(
        versions.map((record) => record.versionNumber),
        [1, 2]
      )
      assert.deepStrictEqual(
        chunks.map((record) => record.id),
        ["docchunk_1", "docchunk_2"]
      )
      assert.deepStrictEqual(
        spans.map((record) => record.id),
        ["docspan_1", "docspan_2"]
      )
    })
  )

  it.effect("allocates the next document version number inside the repository", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const document = yield* repository.createDocumentEffect(buildCreateDocumentRecordInput())

      const firstVersion = yield* repository.createNextDocumentVersionEffect({
        contentType: "text/plain",
        documentId: document.id,
        id: "docver_next_1",
        organizationId: document.organizationId,
        sourceType: "fixture",
      })
      const secondVersion = yield* repository.createNextDocumentVersionEffect({
        contentType: "text/plain",
        documentId: document.id,
        id: "docver_next_2",
        organizationId: document.organizationId,
        sourceType: "fixture",
      })

      assert.strictEqual(firstVersion.versionNumber, 1)
      assert.strictEqual(secondVersion.versionNumber, 2)
    })
  )

  it.effect("guards parse-run updates with the expected current status", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const document = yield* repository.createDocumentEffect(buildCreateDocumentRecordInput())
      const version = yield* repository.createDocumentVersionEffect(
        buildCreateDocumentVersionRecordInput({
          documentId: document.id,
          organizationId: document.organizationId,
        })
      )
      const parseRun = yield* repository.createDocumentParseRunEffect(
        buildCreateDocumentParseRunRecordInput({
          documentId: document.id,
          documentVersionId: version.id,
          organizationId: document.organizationId,
          status: "running",
        })
      )
      const completed = yield* repository.updateDocumentParseRunEffect({
        expectedStatus: "running",
        organizationId: document.organizationId,
        parseRunId: parseRun.id,
        values: {
          completedAt: documentsTestDate,
          status: "completed",
        },
      })
      const rejected = yield* repository.updateDocumentParseRunEffect({
        expectedStatus: "running",
        organizationId: document.organizationId,
        parseRunId: parseRun.id,
        values: {
          errorMessage: "Parser failed.",
          failedAt: documentsTestDate,
          status: "failed",
        },
      })

      assert.strictEqual(completed?.status, "completed")
      assert.strictEqual(rejected, null)
    })
  )
})
