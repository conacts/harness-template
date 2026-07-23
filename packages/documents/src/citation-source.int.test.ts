import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  document,
  documentChunk,
  documentParseRun,
  documentSourceSpan,
  documentVersion,
  organization,
} from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { createDocumentsCitationSourceReader } from "./citation-source.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })

  createdOrganizationIds.length = 0
})

describe("Documents citation-source reader", () => {
  it("returns key-only exact relationships and rejects every mismatched parent key", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_documents_citation_${runId}_primary`,
      slug: `documents-citation-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_documents_citation_${runId}_other`,
      slug: `documents-citation-${runId}-other`,
    })
    const documentId = `doc_documents_citation_${runId}`
    const documentVersionId = `docver_documents_citation_${runId}`
    const parseRunId = `docparse_documents_citation_${runId}`
    const chunkId = `docchunk_documents_citation_${runId}`
    const otherChunkId = `docchunk_documents_citation_${runId}_other`
    const sourceSpanId = `docspan_documents_citation_${runId}`
    const otherChunkSourceSpanId = `docspan_documents_citation_${runId}_other`

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)

    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])
    await dbClient.db.insert(document).values({
      id: documentId,
      organizationId: primaryOrganization.id,
      sourceType: "fixture",
      title: "Citation source",
    })
    await dbClient.db.insert(documentVersion).values({
      contentType: "text/plain",
      documentId,
      id: documentVersionId,
      organizationId: primaryOrganization.id,
      sourceType: "fixture",
      versionNumber: 1,
    })
    await dbClient.db.insert(documentParseRun).values({
      chunkCount: 2,
      documentId,
      documentVersionId,
      id: parseRunId,
      organizationId: primaryOrganization.id,
      parserType: "plain_text",
      status: "completed",
    })
    await dbClient.db.insert(documentChunk).values([
      {
        chunkIndex: 0,
        contentHash: "sha256:primary-content",
        contentText: "Sensitive primary content",
        documentId,
        documentParseRunId: parseRunId,
        documentVersionId,
        id: chunkId,
        organizationId: primaryOrganization.id,
        tokenCount: 3,
      },
      {
        chunkIndex: 1,
        contentHash: "sha256:other-content",
        contentText: "Sensitive sibling content",
        documentId,
        documentParseRunId: parseRunId,
        documentVersionId,
        id: otherChunkId,
        organizationId: primaryOrganization.id,
        tokenCount: 3,
      },
    ])
    await dbClient.db.insert(documentSourceSpan).values([
      {
        documentChunkId: chunkId,
        documentId,
        documentVersionId,
        endOffset: 9,
        id: sourceSpanId,
        organizationId: primaryOrganization.id,
        spanKind: "text_offset",
        startOffset: 0,
      },
      {
        documentChunkId: otherChunkId,
        documentId,
        documentVersionId,
        endOffset: 19,
        id: otherChunkSourceSpanId,
        organizationId: primaryOrganization.id,
        pageNumber: null,
        spanKind: "text_offset",
        startOffset: 10,
      },
    ])

    const reader = createDocumentsCitationSourceReader(dbClient.db)
    const read = (
      overrides: Partial<Parameters<typeof reader.getDocumentCitationSourceEffect>[0]>
    ) =>
      Effect.runPromise(
        reader.getDocumentCitationSourceEffect({
          documentChunkId: chunkId,
          documentId,
          documentSourceSpanId: sourceSpanId,
          documentVersionId,
          organizationId: primaryOrganization.id,
          ...overrides,
        })
      )

    const exactSource = await read({})
    const chunkOnlySource = await read({ documentSourceSpanId: null })
    const [
      missingChunk,
      otherOrganizationSource,
      wrongDocument,
      wrongVersion,
      wrongChunkForSpan,
      wrongSpan,
    ] = await Promise.all([
      read({ documentChunkId: "docchunk_missing" }),
      read({ organizationId: otherOrganization.id }),
      read({ documentId: "doc_wrong" }),
      read({ documentVersionId: "docver_wrong" }),
      read({ documentSourceSpanId: otherChunkSourceSpanId }),
      read({ documentSourceSpanId: "docspan_missing" }),
    ])

    expect(exactSource).toEqual({
      documentChunkId: chunkId,
      documentId,
      documentSourceSpanId: sourceSpanId,
      documentVersionId,
      organizationId: primaryOrganization.id,
    })
    expect(Object.keys(exactSource ?? {}).sort()).toEqual([
      "documentChunkId",
      "documentId",
      "documentSourceSpanId",
      "documentVersionId",
      "organizationId",
    ])
    expect(chunkOnlySource).toEqual({
      documentChunkId: chunkId,
      documentId,
      documentSourceSpanId: null,
      documentVersionId,
      organizationId: primaryOrganization.id,
    })
    expect([
      missingChunk,
      otherOrganizationSource,
      wrongDocument,
      wrongVersion,
      wrongChunkForSpan,
      wrongSpan,
    ]).toEqual([null, null, null, null, null, null])
  })
})
