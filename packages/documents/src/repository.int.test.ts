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
