import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  auditEvent,
  documentChunk,
  documentParseRun,
  documentSourceSpan,
  organization,
} from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { documentAuditActions } from "./audit/index.js"
import { DocumentsAuditRecordError } from "./errors.js"
import { createDocumentsService } from "./service.js"
import type { DocumentsService } from "./service/types.js"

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

describe("documents service transaction integration", () => {
  it("commits parse completion status, chunks, source spans, and audit together", async () => {
    const organizationRecord = await createTestOrganization("complete_commit")
    const service = createDocumentsService()
    const version = await createDocumentVersionFixture({
      label: "complete_commit",
      organizationId: organizationRecord.id,
      service,
    })
    const parseRun = await Effect.runPromise(
      service.startParseRunEffect({
        context: {
          requestId: "request_documents_parse_start_commit",
        },
        documentVersionId: version.id,
        organizationId: organizationRecord.id,
        parserType: "plain_text",
      })
    )

    const result = await Effect.runPromise(
      service.completeParseRunEffect({
        chunks: [
          {
            contentHash: "hash_1",
            contentText: "Vendor encrypts customer data at rest.",
            sourceSpans: [
              {
                endOffset: 39,
                spanKind: "text_offset",
                startOffset: 0,
              },
            ],
            tokenCount: 6,
          },
        ],
        context: {
          requestId: "request_documents_parse_complete_commit",
        },
        organizationId: organizationRecord.id,
        parseRunId: parseRun.id,
      })
    )
    const persistedParseRun = await getParseRun(parseRun.id, organizationRecord.id)
    const chunks = await listChunks(parseRun.id, organizationRecord.id)
    const sourceSpans = await listSourceSpans(organizationRecord.id)
    const startedAuditEvents = await listParseAuditEvents({
      action: documentAuditActions.parseStarted,
      organizationId: organizationRecord.id,
      parseRunId: parseRun.id,
    })
    const completedAuditEvents = await listParseAuditEvents({
      action: documentAuditActions.parseCompleted,
      organizationId: organizationRecord.id,
      parseRunId: parseRun.id,
    })

    expect(result.parseRun.status).toBe("completed")
    expect(result.chunks).toHaveLength(1)
    expect(result.sourceSpans).toHaveLength(1)
    expect(persistedParseRun?.status).toBe("completed")
    expect(persistedParseRun?.chunkCount).toBe(1)
    expect(chunks.map((record) => record.id)).toEqual([result.chunks[0]?.id])
    expect(sourceSpans.map((record) => record.id)).toEqual([result.sourceSpans[0]?.id])
    expect(startedAuditEvents).toHaveLength(1)
    expect(completedAuditEvents).toHaveLength(1)
    expect(completedAuditEvents[0]).toMatchObject({
      action: documentAuditActions.parseCompleted,
      organizationId: organizationRecord.id,
      requestId: "request_documents_parse_complete_commit",
      resourceId: parseRun.id,
      resourceType: "document_parse_run",
    })
    expect(completedAuditEvents[0]?.metadataJson).toMatchObject({
      chunkCount: 1,
      sourceSpanCount: 1,
      status: "completed",
    })
  })

  it("rolls back parse completion status and chunks when required audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("complete_rollback")
    const service = createDocumentsService()
    const version = await createDocumentVersionFixture({
      label: "complete_rollback",
      organizationId: organizationRecord.id,
      service,
    })
    const parseRun = await Effect.runPromise(
      service.startParseRunEffect({
        context: {
          requestId: "request_documents_parse_start_rollback",
        },
        documentVersionId: version.id,
        organizationId: organizationRecord.id,
        parserType: "plain_text",
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.completeParseRunEffect({
          chunks: [
            {
              contentText: "This chunk should roll back.",
              sourceSpans: [
                {
                  endOffset: 27,
                  spanKind: "text_offset",
                  startOffset: 0,
                },
              ],
            },
          ],
          context: {
            requestId: " ",
          },
          organizationId: organizationRecord.id,
          parseRunId: parseRun.id,
        })
      )
    )
    const persistedParseRun = await getParseRun(parseRun.id, organizationRecord.id)
    const chunks = await listChunks(parseRun.id, organizationRecord.id)
    const sourceSpans = await listSourceSpans(organizationRecord.id)
    const completedAuditEvents = await listParseAuditEvents({
      action: documentAuditActions.parseCompleted,
      organizationId: organizationRecord.id,
      parseRunId: parseRun.id,
    })

    expect(error).toBeInstanceOf(DocumentsAuditRecordError)
    expect(error._tag).toBe("DocumentsAuditRecordError")
    expect(persistedParseRun?.status).toBe("running")
    expect(persistedParseRun?.chunkCount).toBe(0)
    expect(chunks).toEqual([])
    expect(sourceSpans).toEqual([])
    expect(completedAuditEvents).toEqual([])
  })

  it("commits parse failure status and audit together", async () => {
    const organizationRecord = await createTestOrganization("fail_commit")
    const service = createDocumentsService()
    const version = await createDocumentVersionFixture({
      label: "fail_commit",
      organizationId: organizationRecord.id,
      service,
    })
    const parseRun = await Effect.runPromise(
      service.startParseRunEffect({
        context: {
          requestId: "request_documents_parse_start_before_fail_commit",
        },
        documentVersionId: version.id,
        organizationId: organizationRecord.id,
        parserType: "plain_text",
      })
    )

    const failed = await Effect.runPromise(
      service.failParseRunEffect({
        context: {
          requestId: "request_documents_parse_fail_commit",
        },
        errorMessage: "Parser failed as expected.",
        organizationId: organizationRecord.id,
        parseRunId: parseRun.id,
      })
    )
    const persistedParseRun = await getParseRun(parseRun.id, organizationRecord.id)
    const failedAuditEvents = await listParseAuditEvents({
      action: documentAuditActions.parseFailed,
      organizationId: organizationRecord.id,
      parseRunId: parseRun.id,
    })

    expect(failed.status).toBe("failed")
    expect(failed.errorMessage).toBe("Parser failed as expected.")
    expect(persistedParseRun?.status).toBe("failed")
    expect(persistedParseRun?.errorMessage).toBe("Parser failed as expected.")
    expect(failedAuditEvents).toHaveLength(1)
    expect(failedAuditEvents[0]).toMatchObject({
      action: documentAuditActions.parseFailed,
      organizationId: organizationRecord.id,
      requestId: "request_documents_parse_fail_commit",
      resourceId: parseRun.id,
      resourceType: "document_parse_run",
    })
  })

  it("rolls back parse-run creation when required start audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("start_rollback")
    const parseRunId = `docparse_tx_start_${crypto.randomUUID().slice(0, 8)}`
    const service = createDocumentsService({
      createParseRunId: () => parseRunId,
    })
    const version = await createDocumentVersionFixture({
      label: "start_rollback",
      organizationId: organizationRecord.id,
      service,
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.startParseRunEffect({
          context: {
            requestId: " ",
          },
          documentVersionId: version.id,
          organizationId: organizationRecord.id,
          parserType: "plain_text",
        })
      )
    )
    const persistedParseRun = await getParseRun(parseRunId, organizationRecord.id)
    const startedAuditEvents = await listParseAuditEvents({
      action: documentAuditActions.parseStarted,
      organizationId: organizationRecord.id,
      parseRunId,
    })

    expect(error).toBeInstanceOf(DocumentsAuditRecordError)
    expect(error._tag).toBe("DocumentsAuditRecordError")
    expect(persistedParseRun).toBeNull()
    expect(startedAuditEvents).toEqual([])
  })

  it("rolls back parse failure status when required failure audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("fail_rollback")
    const service = createDocumentsService()
    const version = await createDocumentVersionFixture({
      label: "fail_rollback",
      organizationId: organizationRecord.id,
      service,
    })
    const parseRun = await Effect.runPromise(
      service.startParseRunEffect({
        context: {
          requestId: "request_documents_parse_start_before_fail",
        },
        documentVersionId: version.id,
        organizationId: organizationRecord.id,
        parserType: "plain_text",
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        service.failParseRunEffect({
          context: {
            requestId: " ",
          },
          errorMessage: "Parser exploded.",
          organizationId: organizationRecord.id,
          parseRunId: parseRun.id,
        })
      )
    )
    const persistedParseRun = await getParseRun(parseRun.id, organizationRecord.id)
    const failedAuditEvents = await listParseAuditEvents({
      action: documentAuditActions.parseFailed,
      organizationId: organizationRecord.id,
      parseRunId: parseRun.id,
    })

    expect(error).toBeInstanceOf(DocumentsAuditRecordError)
    expect(error._tag).toBe("DocumentsAuditRecordError")
    expect(persistedParseRun?.status).toBe("running")
    expect(persistedParseRun?.errorMessage).toBeNull()
    expect(failedAuditEvents).toEqual([])
  })
})

async function createTestOrganization(label: string) {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_documents_service_${label}_${runId}`,
    slug: `documents-service-${label}-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)

  return organizationRecord
}

async function createDocumentVersionFixture(input: {
  readonly label: string
  readonly organizationId: string
  readonly service: DocumentsService
}) {
  const document = await Effect.runPromise(
    input.service.createDocumentEffect({
      context: {
        requestId: `request_documents_${input.label}_create_document`,
      },
      organizationId: input.organizationId,
      sourceType: "fixture",
      title: `Security Policy ${input.label}`,
    })
  )

  return Effect.runPromise(
    input.service.createDocumentVersionEffect({
      contentType: "text/plain",
      context: {
        requestId: `request_documents_${input.label}_create_version`,
      },
      documentId: document.id,
      organizationId: input.organizationId,
      sourceType: "fixture",
    })
  )
}

async function getParseRun(parseRunId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(documentParseRun)
    .where(
      and(eq(documentParseRun.id, parseRunId), eq(documentParseRun.organizationId, organizationId))
    )
    .limit(1)

  return rows[0] ?? null
}

function listChunks(parseRunId: string, organizationId: string) {
  return dbClient.db
    .select()
    .from(documentChunk)
    .where(
      and(
        eq(documentChunk.documentParseRunId, parseRunId),
        eq(documentChunk.organizationId, organizationId)
      )
    )
}

function listSourceSpans(organizationId: string) {
  return dbClient.db
    .select()
    .from(documentSourceSpan)
    .where(eq(documentSourceSpan.organizationId, organizationId))
}

function listParseAuditEvents(input: {
  readonly action: string
  readonly organizationId: string
  readonly parseRunId: string
}) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.organizationId, input.organizationId),
        eq(auditEvent.action, input.action),
        eq(auditEvent.resourceId, input.parseRunId)
      )
    )
}
