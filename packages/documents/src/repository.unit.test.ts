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
  it.effect("mirrors every complete Drizzle ordering tuple", () =>
    Effect.gen(function* () {
      const timestamp = new Date("2026-07-28T00:00:00.000Z")
      const repository = createMemoryDocumentsRepository({ now: () => timestamp })
      const orderSuffixes = ["x_a", "x😀", "x-a", "x\uE000", "xé"]
      const documentIds = orderSuffixes.map((suffix) => `doc_tie_${suffix}`)

      for (const id of documentIds) {
        yield* repository.createDocumentEffect(
          buildCreateDocumentRecordInput({
            createdAt: timestamp,
            id,
            organizationId: "org_1",
            title: id,
            updatedAt: timestamp,
          })
        )
      }

      const parent = yield* repository.createDocumentEffect(
        buildCreateDocumentRecordInput({
          createdAt: new Date(timestamp.getTime() - 1),
          id: "doc_parent",
          organizationId: "org_1",
          title: "Parent",
          updatedAt: timestamp,
        })
      )
      const parseRun = yield* repository.createDocumentParseRunEffect(
        buildCreateDocumentParseRunRecordInput({
          documentId: parent.id,
          documentVersionId: "docver_tie_a",
          id: "docparse_ties",
          organizationId: "org_1",
        })
      )

      for (const id of ["docver_tie_b", "docver_tie_c", "docver_tie_a"]) {
        yield* repository.createDocumentVersionEffect(
          buildCreateDocumentVersionRecordInput({
            createdAt: timestamp,
            documentId: parent.id,
            id,
            organizationId: "org_1",
            versionNumber: 1,
          })
        )
      }
      for (const id of orderSuffixes.map((suffix) => `docchunk_tie_${suffix}`)) {
        yield* repository.createDocumentChunkEffect(
          buildCreateDocumentChunkRecordInput({
            chunkIndex: 0,
            createdAt: timestamp,
            documentId: parent.id,
            documentParseRunId: parseRun.id,
            documentVersionId: "docver_tie_a",
            id,
            organizationId: "org_1",
          })
        )
      }
      for (const id of orderSuffixes.map((suffix) => `docspan_tie_${suffix}`)) {
        yield* repository.createDocumentSourceSpanEffect(
          buildCreateDocumentSourceSpanRecordInput({
            createdAt: timestamp,
            documentChunkId: "docchunk_tie_x_a",
            documentId: parent.id,
            documentVersionId: "docver_tie_a",
            id,
            organizationId: "org_1",
          })
        )
      }

      const documents = yield* repository.listDocumentsEffect({
        limit: 10,
        organizationId: "org_1",
      })
      const versions = yield* repository.listDocumentVersionsEffect({
        documentId: parent.id,
        organizationId: "org_1",
      })
      const chunks = yield* repository.listDocumentChunksEffect({
        documentVersionId: "docver_tie_a",
        limit: 10,
        organizationId: "org_1",
      })
      const spans = yield* repository.listDocumentSourceSpansEffect({
        documentVersionId: "docver_tie_a",
        limit: 10,
        organizationId: "org_1",
      })

      assert.deepStrictEqual(
        documents.slice(0, 5).map((record) => record.id),
        ["doc_tie_x😀", "doc_tie_x\uE000", "doc_tie_xé", "doc_tie_x_a", "doc_tie_x-a"]
      )
      assert.deepStrictEqual(
        versions.map((record) => record.id),
        ["docver_tie_a", "docver_tie_b", "docver_tie_c"]
      )
      assert.deepStrictEqual(
        chunks.map((record) => record.id),
        [
          "docchunk_tie_x-a",
          "docchunk_tie_x_a",
          "docchunk_tie_xé",
          "docchunk_tie_x\uE000",
          "docchunk_tie_x😀",
        ]
      )
      assert.deepStrictEqual(
        spans.map((record) => record.id),
        [
          "docspan_tie_x-a",
          "docspan_tie_x_a",
          "docspan_tie_xé",
          "docspan_tie_x\uE000",
          "docspan_tie_x😀",
        ]
      )
    })
  )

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
