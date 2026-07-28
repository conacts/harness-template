import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { organization } from "@repo/db/schema"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  buildCreateDocumentChunkRecordInput,
  buildCreateDocumentParseRunRecordInput,
  buildCreateDocumentRecordInput,
  buildCreateDocumentSourceSpanRecordInput,
  buildCreateDocumentVersionRecordInput,
} from "./testing/index.js"
import { createDrizzleDocumentsRepository, type DocumentsRepository } from "./repository.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: DocumentsRepository

const createdDocumentIds: string[] = []
const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  repository = createDrizzleDocumentsRepository(dbClient.db)

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    documentIds: createdDocumentIds,
    organizationIds: createdOrganizationIds,
  })

  createdDocumentIds.length = 0
  createdOrganizationIds.length = 0
})

describe("Drizzle documents repository", () => {
  it("uses complete deterministic tuples for every collection query", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const testOrganization = buildOrganization({
      id: `org_documents_order_${runId}`,
      slug: `documents-order-${runId}`,
    })
    const timestamp = new Date("2026-07-28T00:00:00.000Z")
    const parentId = `doc_order_${runId}_parent`
    const orderSuffixes = ["x_a", "x😀", "x-a", "x\uE000", "xé"]
    const versionIds = ["b", "c", "a"].map((suffix) => `docver_order_${runId}_${suffix}`)
    const chunkIds = orderSuffixes.map((suffix) => `docchunk_order_${runId}_${suffix}`)
    const parseRunIds = orderSuffixes.map((suffix) => `docparse_order_${runId}_${suffix}`)
    const spanIds = orderSuffixes.map((suffix) => `docspan_order_${runId}_${suffix}`)
    const versionNumbers = [2, 1, 3]

    createdOrganizationIds.push(testOrganization.id)
    createdDocumentIds.push(
      parentId,
      ...orderSuffixes.map((suffix) => `doc_order_${runId}_${suffix}`)
    )

    await dbClient.db.insert(organization).values(testOrganization)
    for (const suffix of orderSuffixes) {
      await Effect.runPromise(
        repository.createDocumentEffect(
          buildCreateDocumentRecordInput({
            createdAt: timestamp,
            id: `doc_order_${runId}_${suffix}`,
            organizationId: testOrganization.id,
            title: `Order ${suffix}`,
            updatedAt: timestamp,
          })
        )
      )
    }
    await Effect.runPromise(
      repository.createDocumentEffect(
        buildCreateDocumentRecordInput({
          createdAt: new Date(timestamp.getTime() - 1),
          id: parentId,
          organizationId: testOrganization.id,
          title: "Order parent",
          updatedAt: timestamp,
        })
      )
    )
    for (const [index, id] of versionIds.entries()) {
      await Effect.runPromise(
        repository.createDocumentVersionEffect(
          buildCreateDocumentVersionRecordInput({
            createdAt: timestamp,
            documentId: parentId,
            id,
            organizationId: testOrganization.id,
            versionNumber: versionNumbers[index],
          })
        )
      )
    }

    await expect(
      Effect.runPromise(
        repository.createDocumentVersionEffect(
          buildCreateDocumentVersionRecordInput({
            createdAt: timestamp,
            documentId: parentId,
            id: `docver_order_${runId}_duplicate`,
            organizationId: testOrganization.id,
            versionNumber: versionNumbers[1],
          })
        )
      )
    ).rejects.toMatchObject({
      _tag: "DocumentsRepositoryError",
      operation: "createDocumentVersion",
    })

    for (const id of parseRunIds) {
      await Effect.runPromise(
        repository.createDocumentParseRunEffect(
          buildCreateDocumentParseRunRecordInput({
            documentId: parentId,
            documentVersionId: versionIds[2],
            id,
            organizationId: testOrganization.id,
          })
        )
      )
    }
    for (const [index, id] of chunkIds.entries()) {
      await Effect.runPromise(
        repository.createDocumentChunkEffect(
          buildCreateDocumentChunkRecordInput({
            chunkIndex: 0,
            createdAt: timestamp,
            documentId: parentId,
            documentParseRunId: parseRunIds[index],
            documentVersionId: versionIds[2],
            id,
            organizationId: testOrganization.id,
          })
        )
      )
    }
    for (const id of spanIds) {
      await Effect.runPromise(
        repository.createDocumentSourceSpanEffect(
          buildCreateDocumentSourceSpanRecordInput({
            createdAt: timestamp,
            documentChunkId: chunkIds[2],
            documentId: parentId,
            documentVersionId: versionIds[2],
            id,
            organizationId: testOrganization.id,
          })
        )
      )
    }

    const documents = await Effect.runPromise(
      repository.listDocumentsEffect({ limit: 10, organizationId: testOrganization.id })
    )
    const versions = await Effect.runPromise(
      repository.listDocumentVersionsEffect({
        documentId: parentId,
        organizationId: testOrganization.id,
      })
    )
    const chunks = await Effect.runPromise(
      repository.listDocumentChunksEffect({
        documentVersionId: versionIds[2],
        limit: 10,
        organizationId: testOrganization.id,
      })
    )
    const spans = await Effect.runPromise(
      repository.listDocumentSourceSpansEffect({
        documentVersionId: versionIds[2],
        limit: 10,
        organizationId: testOrganization.id,
      })
    )

    expect(documents.slice(0, 5).map((record) => record.id)).toEqual(
      ["x😀", "x\uE000", "xé", "x_a", "x-a"].map((suffix) => `doc_order_${runId}_${suffix}`)
    )
    expect(versions.map((record) => record.id)).toEqual(
      ["c", "b", "a"].map((suffix) => `docver_order_${runId}_${suffix}`)
    )
    expect(chunks.map((record) => record.id)).toEqual(
      ["x-a", "x_a", "xé", "x\uE000", "x😀"].map((suffix) => `docchunk_order_${runId}_${suffix}`)
    )
    expect(spans.map((record) => record.id)).toEqual(
      ["x-a", "x_a", "xé", "x\uE000", "x😀"].map((suffix) => `docspan_order_${runId}_${suffix}`)
    )
  })

  it("persists document records and scopes artifact state by organization", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_documents_repo_${runId}_primary`,
      slug: `documents-repo-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_documents_repo_${runId}_other`,
      slug: `documents-repo-${runId}-other`,
    })

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)

    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])

    const document = await Effect.runPromise(
      repository.createDocumentEffect(
        buildCreateDocumentRecordInput({
          id: `doc_repo_${runId}_primary`,
          organizationId: primaryOrganization.id,
          title: "Vendor Security Policy",
        })
      )
    )
    const otherDocument = await Effect.runPromise(
      repository.createDocumentEffect(
        buildCreateDocumentRecordInput({
          id: `doc_repo_${runId}_other`,
          organizationId: otherOrganization.id,
          title: "Other Security Policy",
        })
      )
    )

    createdDocumentIds.push(document.id, otherDocument.id)

    const firstVersion = await Effect.runPromise(
      repository.createDocumentVersionEffect(
        buildCreateDocumentVersionRecordInput({
          documentId: document.id,
          id: `docver_repo_${runId}_1`,
          organizationId: primaryOrganization.id,
          versionNumber: 1,
        })
      )
    )
    await Effect.runPromise(
      repository.createDocumentVersionEffect(
        buildCreateDocumentVersionRecordInput({
          documentId: document.id,
          id: `docver_repo_${runId}_2`,
          organizationId: primaryOrganization.id,
          versionNumber: 2,
        })
      )
    )
    const parseRun = await Effect.runPromise(
      repository.createDocumentParseRunEffect(
        buildCreateDocumentParseRunRecordInput({
          documentId: document.id,
          documentVersionId: firstVersion.id,
          id: `docparse_repo_${runId}`,
          organizationId: primaryOrganization.id,
          status: "running",
        })
      )
    )
    const fetchedVersion = await Effect.runPromise(
      repository.getDocumentVersionEffect({
        documentVersionId: firstVersion.id,
        organizationId: primaryOrganization.id,
      })
    )
    const fetchedParseRun = await Effect.runPromise(
      repository.getDocumentParseRunEffect({
        organizationId: primaryOrganization.id,
        parseRunId: parseRun.id,
      })
    )
    const chunk = await Effect.runPromise(
      repository.createDocumentChunkEffect(
        buildCreateDocumentChunkRecordInput({
          documentId: document.id,
          documentParseRunId: parseRun.id,
          documentVersionId: firstVersion.id,
          id: `docchunk_repo_${runId}`,
          organizationId: primaryOrganization.id,
        })
      )
    )
    const completedParseRun = await Effect.runPromise(
      repository.updateDocumentParseRunEffect({
        organizationId: primaryOrganization.id,
        parseRunId: parseRun.id,
        values: {
          chunkCount: 1,
          completedAt: new Date("2026-05-20T00:00:00.000Z"),
          status: "completed",
        },
      })
    )
    await Effect.runPromise(
      repository.createDocumentSourceSpanEffect(
        buildCreateDocumentSourceSpanRecordInput({
          documentChunkId: chunk.id,
          documentId: document.id,
          documentVersionId: firstVersion.id,
          id: `docspan_repo_${runId}`,
          organizationId: primaryOrganization.id,
        })
      )
    )

    const primaryDocuments = await Effect.runPromise(
      repository.listDocumentsEffect({
        limit: 10,
        organizationId: primaryOrganization.id,
      })
    )
    const otherOrganizationFetch = await Effect.runPromise(
      repository.getDocumentEffect({
        documentId: document.id,
        organizationId: otherOrganization.id,
      })
    )
    const versions = await Effect.runPromise(
      repository.listDocumentVersionsEffect({
        documentId: document.id,
        organizationId: primaryOrganization.id,
      })
    )
    const chunks = await Effect.runPromise(
      repository.listDocumentChunksEffect({
        documentVersionId: firstVersion.id,
        limit: 10,
        organizationId: primaryOrganization.id,
      })
    )
    const spans = await Effect.runPromise(
      repository.listDocumentSourceSpansEffect({
        chunkId: chunk.id,
        limit: 10,
        organizationId: primaryOrganization.id,
      })
    )

    expect(primaryDocuments.map((record) => record.id)).toEqual([document.id])
    expect(otherOrganizationFetch).toBeNull()
    expect(fetchedVersion?.id).toBe(firstVersion.id)
    expect(fetchedParseRun?.id).toBe(parseRun.id)
    expect(completedParseRun?.status).toBe("completed")
    expect(completedParseRun?.chunkCount).toBe(1)
    expect(versions.map((record) => record.versionNumber)).toEqual([1, 2])
    expect(chunks.map((record) => record.id)).toEqual([chunk.id])
    expect(spans.map((record) => record.documentChunkId)).toEqual([chunk.id])
  })

  it("allocates document version numbers under concurrent creation", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_documents_next_${runId}`,
      slug: `documents-next-${runId}`,
    })

    createdOrganizationIds.push(primaryOrganization.id)

    await dbClient.db.insert(organization).values(primaryOrganization)

    const document = await Effect.runPromise(
      repository.createDocumentEffect(
        buildCreateDocumentRecordInput({
          id: `doc_next_${runId}`,
          organizationId: primaryOrganization.id,
          title: "Concurrent Version Policy",
        })
      )
    )

    createdDocumentIds.push(document.id)

    const versions = await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        Effect.runPromise(
          repository.createNextDocumentVersionEffect({
            contentType: "text/plain",
            documentId: document.id,
            id: `docver_next_${runId}_${index}`,
            organizationId: primaryOrganization.id,
            sourceType: "fixture",
          })
        )
      )
    )

    expect(
      versions.map((record) => record.versionNumber).sort((left, right) => left - right)
    ).toEqual([1, 2, 3, 4, 5])
  })

  it("guards parse-run updates with the expected current status", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_documents_guard_${runId}`,
      slug: `documents-guard-${runId}`,
    })

    createdOrganizationIds.push(primaryOrganization.id)

    await dbClient.db.insert(organization).values(primaryOrganization)

    const document = await Effect.runPromise(
      repository.createDocumentEffect(
        buildCreateDocumentRecordInput({
          id: `doc_guard_${runId}`,
          organizationId: primaryOrganization.id,
          title: "Guarded Parse Run Policy",
        })
      )
    )

    createdDocumentIds.push(document.id)

    const version = await Effect.runPromise(
      repository.createDocumentVersionEffect(
        buildCreateDocumentVersionRecordInput({
          documentId: document.id,
          id: `docver_guard_${runId}`,
          organizationId: primaryOrganization.id,
          versionNumber: 1,
        })
      )
    )
    const parseRun = await Effect.runPromise(
      repository.createDocumentParseRunEffect(
        buildCreateDocumentParseRunRecordInput({
          documentId: document.id,
          documentVersionId: version.id,
          id: `docparse_guard_${runId}`,
          organizationId: primaryOrganization.id,
          status: "running",
        })
      )
    )
    const completed = await Effect.runPromise(
      repository.updateDocumentParseRunEffect({
        expectedStatus: "running",
        organizationId: primaryOrganization.id,
        parseRunId: parseRun.id,
        values: {
          completedAt: new Date("2026-05-20T00:00:00.000Z"),
          status: "completed",
        },
      })
    )
    const rejected = await Effect.runPromise(
      repository.updateDocumentParseRunEffect({
        expectedStatus: "running",
        organizationId: primaryOrganization.id,
        parseRunId: parseRun.id,
        values: {
          errorMessage: "Parser failed.",
          failedAt: new Date("2026-05-20T00:00:00.000Z"),
          status: "failed",
        },
      })
    )

    expect(completed?.status).toBe("completed")
    expect(rejected).toBeNull()
  })
})
