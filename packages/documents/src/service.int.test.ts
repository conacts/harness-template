import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  auditEvent,
  document,
  documentChunk,
  documentParseRun,
  documentSourceSpan,
  documentVersion,
  organization,
  storageObject,
} from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { documentAuditActions } from "./audit/index.js"
import { DocumentsAuditRecordError } from "./errors.js"
import {
  createDocumentsService as createDocumentsServiceBase,
  type CreateDocumentsServiceOptions,
  type DocumentsAccessAuthorizationInput,
  type DocumentsService,
} from "./service.js"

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
  it("commits document creation and required audit writes together", async () => {
    const organizationRecord = await createTestOrganization("document_commit")
    const service = createDocumentsService({
      createDocumentId: () => `doc_tx_document_commit_${organizationRecord.id}`,
    })
    const documentRecord = await Effect.runPromise(
      service.createDocumentEffect({
        context: {
          requestId: "request_documents_document_create_commit",
        },
        organizationId: organizationRecord.id,
        sourceType: "fixture",
        title: "Security Policy",
      })
    )
    const persistedDocument = await getDocument(documentRecord.id, organizationRecord.id)
    const createdAuditEvents = await listAuditEvents({
      action: documentAuditActions.created,
      organizationId: organizationRecord.id,
      resourceId: documentRecord.id,
    })

    expect(persistedDocument?.id).toBe(documentRecord.id)
    expect(createdAuditEvents).toHaveLength(1)
    expect(createdAuditEvents[0]).toMatchObject({
      action: documentAuditActions.created,
      organizationId: organizationRecord.id,
      requestId: "request_documents_document_create_commit",
      resourceId: documentRecord.id,
      resourceType: "document",
    })
  })

  it("rolls back document creation when required audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("document_rollback")
    const documentId = `doc_tx_document_rollback_${organizationRecord.id}`
    const service = createDocumentsService({
      createDocumentId: () => documentId,
    })
    const error = await Effect.runPromise(
      Effect.flip(
        service.createDocumentEffect({
          context: {
            requestId: " ",
          },
          organizationId: organizationRecord.id,
          sourceType: "fixture",
          title: "Security Policy",
        })
      )
    )
    const persistedDocument = await getDocument(documentId, organizationRecord.id)
    const createdAuditEvents = await listAuditEvents({
      action: documentAuditActions.created,
      organizationId: organizationRecord.id,
      resourceId: documentId,
    })

    expect(error).toBeInstanceOf(DocumentsAuditRecordError)
    expect(error._tag).toBe("DocumentsAuditRecordError")
    expect(persistedDocument).toBeNull()
    expect(createdAuditEvents).toEqual([])
  })

  it("commits text version creation and required audit writes together", async () => {
    const organizationRecord = await createTestOrganization("version_commit")
    const service = createDocumentsService({
      createVersionId: () => `docver_tx_version_commit_${organizationRecord.id}`,
    })
    const documentRecord = await Effect.runPromise(
      service.createDocumentEffect({
        organizationId: organizationRecord.id,
        sourceType: "fixture",
        title: "Security Policy",
      })
    )
    const version = await Effect.runPromise(
      service.createDocumentVersionEffect({
        contentType: "text/plain",
        context: {
          requestId: "request_documents_version_create_commit",
        },
        documentId: documentRecord.id,
        organizationId: organizationRecord.id,
        sourceType: "fixture",
      })
    )
    const persistedVersion = await getVersion(version.id, organizationRecord.id)
    const createdAuditEvents = await listAuditEvents({
      action: documentAuditActions.versionCreated,
      organizationId: organizationRecord.id,
      resourceId: version.id,
    })

    expect(persistedVersion?.id).toBe(version.id)
    expect(persistedVersion?.versionNumber).toBe(1)
    expect(createdAuditEvents).toHaveLength(1)
    expect(createdAuditEvents[0]).toMatchObject({
      action: documentAuditActions.versionCreated,
      organizationId: organizationRecord.id,
      requestId: "request_documents_version_create_commit",
      resourceId: version.id,
      resourceType: "document_version",
    })
  })

  it("rolls back text version creation when required audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("version_rollback")
    const versionId = `docver_tx_version_rollback_${organizationRecord.id}`
    const service = createDocumentsService({
      createVersionId: () => versionId,
    })
    const documentRecord = await Effect.runPromise(
      service.createDocumentEffect({
        organizationId: organizationRecord.id,
        sourceType: "fixture",
        title: "Security Policy",
      })
    )
    const error = await Effect.runPromise(
      Effect.flip(
        service.createDocumentVersionEffect({
          contentType: "text/plain",
          context: {
            requestId: " ",
          },
          documentId: documentRecord.id,
          organizationId: organizationRecord.id,
          sourceType: "fixture",
        })
      )
    )
    const persistedVersion = await getVersion(versionId, organizationRecord.id)
    const createdAuditEvents = await listAuditEvents({
      action: documentAuditActions.versionCreated,
      organizationId: organizationRecord.id,
      resourceId: versionId,
    })

    expect(error).toBeInstanceOf(DocumentsAuditRecordError)
    expect(error._tag).toBe("DocumentsAuditRecordError")
    expect(persistedVersion).toBeNull()
    expect(createdAuditEvents).toEqual([])
  })

  it("rolls back upload version creation when required audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("upload_version_rollback")
    const versionId = `docver_tx_upload_rollback_${organizationRecord.id}`
    const service = createDocumentsService({
      createVersionId: () => versionId,
    })
    const documentRecord = await Effect.runPromise(
      service.createDocumentEffect({
        organizationId: organizationRecord.id,
        sourceType: "fixture",
        title: "Security Policy",
      })
    )
    const storageObjectRecord = await createAvailableStorageObject({
      label: "upload_version_rollback",
      organizationId: organizationRecord.id,
    })
    const error = await Effect.runPromise(
      Effect.flip(
        service.createUploadDocumentVersionEffect({
          context: {
            requestId: " ",
          },
          documentId: documentRecord.id,
          organizationId: organizationRecord.id,
          storageObjectId: storageObjectRecord.id,
        })
      )
    )
    const persistedVersion = await getVersion(versionId, organizationRecord.id)
    const createdAuditEvents = await listAuditEvents({
      action: documentAuditActions.versionCreated,
      organizationId: organizationRecord.id,
      resourceId: versionId,
    })

    expect(error).toBeInstanceOf(DocumentsAuditRecordError)
    expect(error._tag).toBe("DocumentsAuditRecordError")
    expect(persistedVersion).toBeNull()
    expect(createdAuditEvents).toEqual([])
  })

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

  it("allows only one terminal parse-run transition to commit", async () => {
    const organizationRecord = await createTestOrganization("terminal_guard")
    const service = createDocumentsService()
    const version = await createDocumentVersionFixture({
      label: "terminal_guard",
      organizationId: organizationRecord.id,
      service,
    })
    const parseRun = await Effect.runPromise(
      service.startParseRunEffect({
        context: {
          requestId: "request_documents_parse_start_terminal_guard",
        },
        documentVersionId: version.id,
        organizationId: organizationRecord.id,
        parserType: "plain_text",
      })
    )

    const results = await Promise.allSettled([
      Effect.runPromise(
        service.completeParseRunEffect({
          chunks: [
            {
              contentText: "Only one terminal transition should win.",
            },
          ],
          context: {
            requestId: "request_documents_parse_complete_terminal_guard",
          },
          organizationId: organizationRecord.id,
          parseRunId: parseRun.id,
        })
      ),
      Effect.runPromise(
        service.failParseRunEffect({
          context: {
            requestId: "request_documents_parse_fail_terminal_guard",
          },
          errorMessage: "Competing parser failure.",
          organizationId: organizationRecord.id,
          parseRunId: parseRun.id,
        })
      ),
    ])
    const resultStatuses = results.map((result) => result.status)
    const persistedParseRun = await getParseRun(parseRun.id, organizationRecord.id)
    const chunks = await listChunks(parseRun.id, organizationRecord.id)
    const completedAuditEvents = await listParseAuditEvents({
      action: documentAuditActions.parseCompleted,
      organizationId: organizationRecord.id,
      parseRunId: parseRun.id,
    })
    const failedAuditEvents = await listParseAuditEvents({
      action: documentAuditActions.parseFailed,
      organizationId: organizationRecord.id,
      parseRunId: parseRun.id,
    })

    expect(resultStatuses.filter((status) => status === "fulfilled")).toHaveLength(1)
    expect(resultStatuses.filter((status) => status === "rejected")).toHaveLength(1)
    expect(
      [completedAuditEvents.length, failedAuditEvents.length].sort((left, right) => left - right)
    ).toEqual([0, 1])

    const expectedTerminalState =
      persistedParseRun?.status === "completed"
        ? {
            chunkCount: 1,
            completedAuditCount: 1,
            failedAuditCount: 0,
            status: "completed",
          }
        : {
            chunkCount: 0,
            completedAuditCount: 0,
            failedAuditCount: 1,
            status: "failed",
          }

    expect(persistedParseRun?.status).toBe(expectedTerminalState.status)
    expect(chunks).toHaveLength(expectedTerminalState.chunkCount)
    expect(completedAuditEvents).toHaveLength(expectedTerminalState.completedAuditCount)
    expect(failedAuditEvents).toHaveLength(expectedTerminalState.failedAuditCount)
  })
})

type DocumentsTestService = {
  readonly [Key in keyof DocumentsService]: WithOptionalDocumentAuthorization<DocumentsService[Key]>
}

type WithOptionalDocumentAuthorization<Method> = Method extends (input: infer Input) => infer Output
  ? Input extends { readonly authorization: DocumentsAccessAuthorizationInput }
    ? (
        input: Omit<Input, "authorization"> & {
          readonly authorization?: DocumentsAccessAuthorizationInput
        }
      ) => Output
    : Method
  : Method

function createDocumentsService(options: CreateDocumentsServiceOptions = {}): DocumentsTestService {
  const service = createDocumentsServiceBase(options)

  return {
    ...service,
    completeParseRunEffect: (input) =>
      service.completeParseRunEffect(addDefaultDocumentAuthorization(input)),
    createDocumentEffect: (input) =>
      service.createDocumentEffect(addDefaultDocumentAuthorization(input)),
    createDocumentVersionEffect: (input) =>
      service.createDocumentVersionEffect(addDefaultDocumentAuthorization(input)),
    createStorageBackedDocumentVersionEffect: (input) =>
      service.createStorageBackedDocumentVersionEffect(addDefaultDocumentAuthorization(input)),
    createUploadDocumentVersionEffect: (input) =>
      service.createUploadDocumentVersionEffect(addDefaultDocumentAuthorization(input)),
    failParseRunEffect: (input) =>
      service.failParseRunEffect(addDefaultDocumentAuthorization(input)),
    listDocumentChunksEffect: (input) =>
      service.listDocumentChunksEffect(addDefaultDocumentAuthorization(input)),
    parseUploadedTextDocumentVersionEffect: (input) =>
      service.parseUploadedTextDocumentVersionEffect(addDefaultDocumentAuthorization(input)),
    parseStorageBackedTextDocumentVersionEffect: (input) =>
      service.parseStorageBackedTextDocumentVersionEffect(addDefaultDocumentAuthorization(input)),
    startParseRunEffect: (input) =>
      service.startParseRunEffect(addDefaultDocumentAuthorization(input)),
  }
}

function addDefaultDocumentAuthorization<
  T extends {
    readonly authorization?: DocumentsAccessAuthorizationInput
    readonly organizationId: string
  },
>(
  input: T
): Omit<T, "authorization"> & {
  readonly authorization: DocumentsAccessAuthorizationInput
} {
  return {
    ...input,
    authorization: input.authorization ?? createDocumentAuthorization(input.organizationId),
  }
}

function createDocumentAuthorization(organizationId: string): DocumentsAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: `key_documents_int_${organizationId}`,
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [
      { permissions: ["create"], resource: "document" },
      { permissions: ["read"], resource: "document_chunk" },
      { permissions: ["create", "parse"], resource: "document_version" },
    ],
  }
}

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

async function createAvailableStorageObject(input: {
  readonly label: string
  readonly organizationId: string
}) {
  const runId = crypto.randomUUID().slice(0, 8)
  const id = `obj_documents_${input.label}_${runId}`

  await dbClient.db.insert(storageObject).values({
    availableAt: new Date(),
    byteSize: 39,
    checksumSha256: `sha256:${runId}`,
    contentType: "text/plain",
    id,
    objectKey: `orgs/${input.organizationId}/documents/${id}.txt`,
    organizationId: input.organizationId,
    originalFilename: `${input.label}.txt`,
    ownerId: input.organizationId,
    ownerType: "organization",
    purpose: "document",
    status: "available",
  })

  return { id }
}

async function createDocumentVersionFixture(input: {
  readonly label: string
  readonly organizationId: string
  readonly service: DocumentsTestService
}) {
  const createdDocument = await Effect.runPromise(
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
      documentId: createdDocument.id,
      organizationId: input.organizationId,
      sourceType: "fixture",
    })
  )
}

async function getDocument(documentId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(document)
    .where(and(eq(document.id, documentId), eq(document.organizationId, organizationId)))
    .limit(1)

  return rows[0] ?? null
}

async function getVersion(documentVersionId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(documentVersion)
    .where(
      and(
        eq(documentVersion.id, documentVersionId),
        eq(documentVersion.organizationId, organizationId)
      )
    )
    .limit(1)

  return rows[0] ?? null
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
  return listAuditEvents({
    action: input.action,
    organizationId: input.organizationId,
    resourceId: input.parseRunId,
  })
}

function listAuditEvents(input: {
  readonly action: string
  readonly organizationId: string
  readonly resourceId: string
}) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.organizationId, input.organizationId),
        eq(auditEvent.action, input.action),
        eq(auditEvent.resourceId, input.resourceId)
      )
    )
}
