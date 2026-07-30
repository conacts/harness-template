import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AccessInputError } from "@repo/access"
import { AuditInputError, type AuditActor, type AuditService } from "@repo/audit"
import { createAuditTestHarness } from "@repo/audit/testing"
import { aiAuditActions, createAiService } from "@repo/ai"
import { createFakeAiProvider } from "@repo/ai/providers/fake"
import { createMemoryAiGenerationRepository } from "@repo/ai/testing"
import {
  normalizeStorageObjectOwner,
  StorageBlobNotFoundError,
  StorageObjectNotFoundError,
  StorageObjectInputError,
  type StorageObjectRecord,
  type StorageService,
} from "@repo/storage/core"

import { documentAuditActions } from "./audit/index.js"
import {
  DocumentsAuditRecordError,
  DocumentsInputError,
  DocumentsNotFoundError,
  DocumentsParseRunStateError,
  DocumentsParserError,
  DocumentsStorageObjectError,
  DocumentsVersionStateError,
} from "./errors.js"
import {
  aiExtractionParserType,
  createAiExtractionDocumentParser,
} from "./parsers/ai-extraction.js"
import {
  createDocumentsService as createDocumentsServiceBase,
  type CreateDocumentsServiceOptions,
  type DocumentsAccessAuthorizationInput,
  type DocumentsService,
  type RunDocumentsLifecycleTransactionEffect,
} from "./service.js"
import {
  buildCreateDocumentVersionRecordInput,
  createMemoryDocumentsRepository,
  documentsTestDate,
} from "./testing/index.js"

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

  it.effect("uses the supplied runner in custom-transaction persistence mode", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      let runnerCallCount = 0
      const runLifecycleTransactionEffect: RunDocumentsLifecycleTransactionEffect = (run) =>
        Effect.sync(() => {
          runnerCallCount += 1
        }).pipe(
          Effect.flatMap(() =>
            run({
              auditService: audit.auditService,
              repository,
            })
          )
        )
      const service = createDocumentsService({
        createDocumentId: () => "doc_custom_transaction_1",
        getRepository: () => repository,
        now: () => documentsTestDate,
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "fixture",
        title: "Custom transaction policy",
      })
      const events = yield* audit.auditService.listAuditEventsEffect({
        limit: 10,
        organizationId: document.organizationId,
      })

      assert.strictEqual(runnerCallCount, 1)
      assert.strictEqual(document.id, "doc_custom_transaction_1")
      assert.strictEqual(events[0]?.action, documentAuditActions.created)
    })
  )

  it("rejects invalid untyped persistence combinations at construction", () => {
    const repository = createMemoryDocumentsRepository()
    const audit = createAuditTestHarness({ now: () => documentsTestDate })
    const runLifecycleTransactionEffect: RunDocumentsLifecycleTransactionEffect = (run) =>
      run({
        auditService: audit.auditService,
        repository,
      })

    assert.throws(
      () =>
        // @ts-expect-error Database persistence rejects repository overrides.
        createDocumentsServiceBase({
          getRepository: () => repository,
        }),
      /Select direct or custom-transaction persistence explicitly/
    )
    assert.throws(
      () =>
        createDocumentsServiceBase({
          persistenceMode: "direct",
          // @ts-expect-error Direct persistence rejects lifecycle transaction runners.
          runLifecycleTransactionEffect,
        }),
      /Select custom-transaction persistence explicitly/
    )
    assert.throws(
      () =>
        // @ts-expect-error Custom-transaction persistence requires a lifecycle runner.
        createDocumentsServiceBase({
          persistenceMode: "custom-transaction",
        }),
      /requires runLifecycleTransactionEffect/
    )
    assert.throws(
      () =>
        // @ts-expect-error Custom-transaction persistence requires an aligned root repository.
        createDocumentsServiceBase({
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect,
        }),
      /requires getRepository/
    )
    assert.throws(
      () =>
        createDocumentsServiceBase({
          audit: audit.auditService,
          // @ts-expect-error Custom transaction mode cannot be combined with audit.
          persistenceMode: "custom-transaction",
          // @ts-expect-error Custom transaction mode cannot be combined with audit.
          runLifecycleTransactionEffect,
        }),
      /runner must provide its transaction-scoped audit service/
    )
    assert.throws(
      () =>
        createDocumentsServiceBase({
          // @ts-expect-error Unsupported persistence modes fail loudly at runtime.
          persistenceMode: "unsupported",
        }),
      /Unsupported Documents persistence mode/
    )
  })

  it.effect("creates and lists normalized document records", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createDocumentId: createIdSequence([" doc_1 ", "doc_2"]),
        persistenceMode: "direct",
        audit: audit.auditService,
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
      const missingError = yield* Effect.flip(
        service.getDocumentEffect({
          documentId: "doc_missing",
          organizationId: "org_1",
        })
      )
      const foreignError = yield* Effect.flip(
        service.getDocumentEffect({
          documentId: "doc_2",
          organizationId: "org_1",
        })
      )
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
      assert.instanceOf(missingError, DocumentsNotFoundError)
      assert.instanceOf(foreignError, DocumentsNotFoundError)
      assert.strictEqual(missingError.resourceType, "document")
      assert.strictEqual(foreignError.resourceType, "document")
      assert.deepStrictEqual(
        documents.map((record) => record.id),
        ["doc_1"]
      )
    })
  )

  it.effect("creates document versions with monotonically increasing numbers", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: createIdSequence(["docver_1", "docver_2"]),
        persistenceMode: "direct",
        audit: audit.auditService,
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

  it.effect("creates upload-backed versions from organization storage object metadata", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const storage = createStorageValidationService([
        createStorageObjectRecord({
          byteSize: 2048,
          checksumSha256: "upload_checksum",
          contentType: "application/pdf",
          id: "obj_upload_1",
          objectKey: "orgs/org_1/documents/obj_upload_1/policy.pdf",
          organizationId: "org_1",
          originalFilename: "policy.pdf",
          ownerId: "org_1",
          ownerType: "organization",
          status: "available",
        }),
      ])
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
        storage,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "upload",
        title: "Security Policy",
      })
      const version = yield* service.createUploadDocumentVersionEffect({
        documentId: document.id,
        organizationId: document.organizationId,
        storageObjectId: "obj_upload_1",
      })

      assert.strictEqual(version.sourceType, "upload")
      assert.strictEqual(version.storageObjectId, "obj_upload_1")
      assert.strictEqual(version.contentType, "application/pdf")
      assert.strictEqual(version.originalFilename, "policy.pdf")
      assert.strictEqual(version.byteSize, 2048)
      assert.strictEqual(version.checksumSha256, "upload_checksum")
      assert.strictEqual(version.status, "available")
      assert.strictEqual(version.versionNumber, 1)
    })
  )

  it.effect("creates connector-backed versions from organization storage object metadata", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const storage = createStorageValidationService([
        createStorageObjectRecord({
          byteSize: 512,
          checksumSha256: "connector_checksum",
          contentType: "text/markdown",
          id: "obj_connector_1",
          objectKey: "orgs/org_1/documents/obj_connector_1/policy.md",
          organizationId: "org_1",
          originalFilename: "policy.md",
          ownerId: "org_1",
          ownerType: "organization",
          status: "available",
        }),
      ])
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
        storage,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "connector",
        title: "Security Policy",
      })
      const version = yield* service.createStorageBackedDocumentVersionEffect({
        documentId: document.id,
        organizationId: document.organizationId,
        sourceType: "connector",
        storageObjectId: "obj_connector_1",
      })

      assert.strictEqual(version.sourceType, "connector")
      assert.strictEqual(version.storageObjectId, "obj_connector_1")
      assert.strictEqual(version.contentType, "text/markdown")
      assert.strictEqual(version.originalFilename, "policy.md")
      assert.strictEqual(version.byteSize, 512)
      assert.strictEqual(version.checksumSha256, "connector_checksum")
    })
  )

  it.effect("rejects upload-backed versions for storage outside the document organization", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const storage = createStorageValidationService([
        createStorageObjectRecord({
          id: "obj_other_org",
          objectKey: "orgs/org_2/documents/obj_other_org/policy.pdf",
          organizationId: "org_2",
          ownerId: "org_2",
          ownerType: "organization",
          status: "available",
        }),
      ])
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
        storage,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "upload",
        title: "Security Policy",
      })
      const error = yield* Effect.flip(
        service.createUploadDocumentVersionEffect({
          documentId: document.id,
          organizationId: document.organizationId,
          storageObjectId: "obj_other_org",
        })
      )

      assert.instanceOf(error, DocumentsInputError)
      assert.strictEqual(error.field, "storageObjectId")
    })
  )

  it.effect("rejects upload-backed versions for unavailable storage objects", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const storage = createStorageValidationService([
        createStorageObjectRecord({
          id: "obj_pending",
          objectKey: "orgs/org_1/documents/obj_pending/policy.pdf",
          organizationId: "org_1",
          ownerId: "org_1",
          ownerType: "organization",
          status: "pending",
        }),
      ])
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
        storage,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "upload",
        title: "Security Policy",
      })
      const error = yield* Effect.flip(
        service.createUploadDocumentVersionEffect({
          documentId: document.id,
          organizationId: document.organizationId,
          storageObjectId: "obj_pending",
        })
      )

      assert.instanceOf(error, DocumentsInputError)
      assert.strictEqual(error.field, "storageObjectId")
    })
  )

  it.effect("rejects generic upload source versions", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "upload",
        title: "Security Policy",
      })
      const error = yield* Effect.flip(
        service.createDocumentVersionEffect({
          contentType: "application/pdf",
          documentId: document.id,
          organizationId: document.organizationId,
          sourceType: "upload",
          storageObjectId: "obj_upload_1",
        })
      )

      assert.instanceOf(error, DocumentsInputError)
      assert.strictEqual(error.field, "sourceType")
    })
  )

  it.effect("rejects generic connector source versions", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "connector",
        title: "Security Policy",
      })
      const error = yield* Effect.flip(
        service.createDocumentVersionEffect({
          contentType: "text/markdown",
          documentId: document.id,
          organizationId: document.organizationId,
          sourceType: "connector",
          storageObjectId: "obj_connector_1",
        })
      )

      assert.instanceOf(error, DocumentsInputError)
      assert.strictEqual(error.field, "sourceType")
    })
  )

  it.effect("parses upload-backed text/plain versions from storage content", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const storage = createStorageValidationService(
        [
          createStorageObjectRecord({
            byteSize: 43,
            contentType: "text/plain; charset=utf-8",
            id: "obj_text_1",
            objectKey: "orgs/org_1/documents/obj_text_1/policy.txt",
            organizationId: "org_1",
            originalFilename: "policy.txt",
            ownerId: "org_1",
            ownerType: "organization",
            status: "available",
          }),
        ],
        {
          contentByStorageObjectId: new Map([
            ["obj_text_1", "Access reviews happen quarterly.\n\nIncidents are tracked."],
          ]),
        }
      )
      const service = createDocumentsService({
        createChunkId: createIdSequence(["docchunk_1", "docchunk_2"]),
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createSourceSpanId: createIdSequence(["docspan_1", "docspan_2"]),
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
        storage,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "upload",
        title: "Security Policy",
      })
      const version = yield* service.createUploadDocumentVersionEffect({
        documentId: document.id,
        organizationId: document.organizationId,
        storageObjectId: "obj_text_1",
      })
      const result = yield* service.parseUploadedTextDocumentVersionEffect({
        documentVersionId: version.id,
        organizationId: document.organizationId,
      })
      const events = yield* audit.auditService.listAuditEventsEffect({
        limit: 20,
        organizationId: document.organizationId,
      })

      assert.strictEqual(result.parseRun.status, "completed")
      assert.strictEqual(result.parseRun.parserType, "plain_text")
      assert.deepStrictEqual(
        result.chunks.map((chunk) => chunk.contentText),
        ["Access reviews happen quarterly.", "Incidents are tracked."]
      )
      assert.deepStrictEqual(events.map((event) => event.action).sort(), [
        "document.created",
        "document.parse.completed",
        "document.parse.started",
        "document.version.created",
      ])
    })
  )

  it.effect("parses upload-backed Markdown and CSV versions from storage content", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const storage = createStorageValidationService(
        [
          createStorageObjectRecord({
            contentType: "text/markdown",
            id: "obj_markdown_1",
            objectKey: "orgs/org_1/documents/obj_markdown_1/policy.md",
            organizationId: "org_1",
            originalFilename: "policy.md",
            ownerId: "org_1",
            ownerType: "organization",
            status: "available",
          }),
          createStorageObjectRecord({
            contentType: "text/csv",
            id: "obj_csv_1",
            objectKey: "orgs/org_1/documents/obj_csv_1/controls.csv",
            organizationId: "org_1",
            originalFilename: "controls.csv",
            ownerId: "org_1",
            ownerType: "organization",
            status: "available",
          }),
        ],
        {
          contentByStorageObjectId: new Map([
            ["obj_markdown_1", "# Access Reviews\n\n- Owners review access **quarterly**."],
            ["obj_csv_1", "Control,Owner,Status\nAccess reviews,Security,Quarterly"],
          ]),
        }
      )
      const service = createDocumentsService({
        createChunkId: createIdSequence(["docchunk_1", "docchunk_2", "docchunk_3"]),
        createDocumentId: () => "doc_1",
        createParseRunId: createIdSequence(["docparse_markdown", "docparse_csv"]),
        createSourceSpanId: createIdSequence(["docspan_1", "docspan_2", "docspan_3"]),
        createVersionId: createIdSequence(["docver_markdown", "docver_csv"]),
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
        storage,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "upload",
        title: "Security Policy",
      })
      const markdownVersion = yield* service.createUploadDocumentVersionEffect({
        documentId: document.id,
        organizationId: document.organizationId,
        storageObjectId: "obj_markdown_1",
      })
      const csvVersion = yield* service.createUploadDocumentVersionEffect({
        documentId: document.id,
        organizationId: document.organizationId,
        storageObjectId: "obj_csv_1",
      })
      const markdownResult = yield* service.parseUploadedTextDocumentVersionEffect({
        documentVersionId: markdownVersion.id,
        organizationId: document.organizationId,
      })
      const csvResult = yield* service.parseUploadedTextDocumentVersionEffect({
        documentVersionId: csvVersion.id,
        organizationId: document.organizationId,
      })

      assert.strictEqual(markdownResult.parseRun.parserType, "markdown")
      assert.deepStrictEqual(
        markdownResult.chunks.map((chunk) => chunk.contentText),
        ["Access Reviews", "Owners review access quarterly."]
      )
      assert.strictEqual(csvResult.parseRun.parserType, "csv")
      assert.deepStrictEqual(
        csvResult.chunks.map((chunk) => chunk.contentText),
        ["Control: Access reviews; Owner: Security; Status: Quarterly"]
      )
    })
  )

  it.effect("parses connector-backed Markdown versions from storage content", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const storage = createStorageValidationService(
        [
          createStorageObjectRecord({
            contentType: "text/markdown",
            id: "obj_connector_markdown_1",
            objectKey: "orgs/org_1/documents/obj_connector_markdown_1/policy.md",
            organizationId: "org_1",
            originalFilename: "policy.md",
            ownerId: "org_1",
            ownerType: "organization",
            status: "available",
          }),
        ],
        {
          contentByStorageObjectId: new Map([
            ["obj_connector_markdown_1", "# Access Reviews\n\nOwners review access **quarterly**."],
          ]),
        }
      )
      const service = createDocumentsService({
        createChunkId: createIdSequence(["docchunk_1", "docchunk_2"]),
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createSourceSpanId: createIdSequence(["docspan_1", "docspan_2"]),
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
        storage,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "connector",
        title: "Security Policy",
      })
      const version = yield* service.createStorageBackedDocumentVersionEffect({
        documentId: document.id,
        organizationId: document.organizationId,
        sourceType: "connector",
        storageObjectId: "obj_connector_markdown_1",
      })
      const result = yield* service.parseStorageBackedTextDocumentVersionEffect({
        documentVersionId: version.id,
        organizationId: document.organizationId,
      })

      assert.strictEqual(result.parseRun.parserType, "markdown")
      assert.deepStrictEqual(
        result.chunks.map((chunk) => chunk.contentText),
        ["Access Reviews", "Owners review access quarterly."]
      )
    })
  )

  it.effect("rejects uploaded parsing for non-text storage-backed versions", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const storage = createStorageValidationService([
        createStorageObjectRecord({
          contentType: "application/pdf",
          id: "obj_pdf_1",
          objectKey: "orgs/org_1/documents/obj_pdf_1/policy.pdf",
          organizationId: "org_1",
          originalFilename: "policy.pdf",
          ownerId: "org_1",
          ownerType: "organization",
          status: "available",
        }),
      ])
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
        storage,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "upload",
        title: "Security Policy",
      })
      const version = yield* service.createUploadDocumentVersionEffect({
        documentId: document.id,
        organizationId: document.organizationId,
        storageObjectId: "obj_pdf_1",
      })
      const error = yield* Effect.flip(
        service.parseUploadedTextDocumentVersionEffect({
          documentVersionId: version.id,
          organizationId: document.organizationId,
        })
      )
      const events = yield* audit.auditService.listAuditEventsEffect({
        limit: 20,
        organizationId: document.organizationId,
      })

      assert.instanceOf(error, DocumentsInputError)
      assert.strictEqual(error.field, "contentType")
      assert.deepStrictEqual(events.map((event) => event.action).sort(), [
        "document.created",
        "document.version.created",
      ])
    })
  )

  it.effect("marks uploaded text parse runs failed when storage content cannot be read", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const storage = createStorageValidationService([
        createStorageObjectRecord({
          contentType: "text/plain",
          id: "obj_missing_text_1",
          objectKey: "orgs/org_1/documents/obj_missing_text_1/policy.txt",
          organizationId: "org_1",
          originalFilename: "policy.txt",
          ownerId: "org_1",
          ownerType: "organization",
          status: "available",
        }),
      ])
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
        storage,
      })
      const document = yield* service.createDocumentEffect({
        organizationId: "org_1",
        sourceType: "upload",
        title: "Security Policy",
      })
      const version = yield* service.createUploadDocumentVersionEffect({
        documentId: document.id,
        organizationId: document.organizationId,
        storageObjectId: "obj_missing_text_1",
      })
      const error = yield* Effect.flip(
        service.parseUploadedTextDocumentVersionEffect({
          documentVersionId: version.id,
          organizationId: document.organizationId,
        })
      )
      const events = yield* audit.auditService.listAuditEventsEffect({
        limit: 20,
        organizationId: document.organizationId,
      })

      assert.instanceOf(error, DocumentsStorageObjectError)
      assert.deepStrictEqual(events.map((event) => event.action).sort(), [
        "document.created",
        "document.parse.failed",
        "document.parse.started",
        "document.version.created",
      ])
    })
  )

  it.effect("fails loudly when creating a version for a missing document", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        persistenceMode: "direct",
        audit: audit.auditService,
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

  it.effect("rejects parse-run starts for non-available document versions", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
      })

      for (const status of ["pending", "failed", "deleted"] as const) {
        const version = yield* repository.createDocumentVersionEffect(
          buildCreateDocumentVersionRecordInput({
            documentId: "doc_1",
            id: `docver_${status}`,
            organizationId: "org_1",
            status,
          })
        )
        const error = yield* Effect.flip(
          service.startParseRunEffect({
            documentVersionId: version.id,
            organizationId: version.organizationId,
            parserType: "plain_text",
          })
        )

        assert.instanceOf(error, DocumentsVersionStateError)
        assert.strictEqual(error.documentVersionId, version.id)
        assert.strictEqual(error.status, status)
      }

      const events = yield* audit.auditService.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
      })

      assert.deepStrictEqual(events, [])
    })
  )

  it.effect("starts and completes parse runs with durable chunks", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createChunkId: createIdSequence(["docchunk_1", "docchunk_2"]),
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createSourceSpanId: createIdSequence(["docspan_1", "docspan_2"]),
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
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
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: audit.auditService,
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
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        persistenceMode: "direct",
        audit: audit.auditService,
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

  it.effect("denies explicit document action authorization before lifecycle writes", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const error = yield* Effect.flip(
        service.createDocumentEffect({
          authorization: createDocumentAuthorization("org_1", []),
          organizationId: "org_1",
          sourceType: "fixture",
          title: "Security Policy",
        })
      )
      const documents = yield* repository.listDocumentsEffect({
        limit: 10,
        organizationId: "org_1",
      })
      const events = yield* audit.auditService.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
      })

      assert.strictEqual(error._tag, "AccessDeniedError")
      assert.deepStrictEqual(documents, [])
      assert.deepStrictEqual(events, [])
    })
  )

  it.effect("fails closed when untyped document action authorization is omitted", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsServiceBase({
        persistenceMode: "direct",
        getRepository: () => repository,
      })
      const error = yield* Effect.flip(
        // @ts-expect-error Public Documents actions require authorization at the type boundary.
        service.createDocumentEffect({
          organizationId: "org_1",
          sourceType: "fixture",
          title: "Security Policy",
        })
      )

      assert.instanceOf(error, AccessInputError)
      assert.strictEqual(error.field, "authorization")
    })
  )

  it.effect("denies uploaded text parsing before version lookup", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsServiceBase({
        persistenceMode: "direct",
        getRepository: () => repository,
      })
      const error = yield* Effect.flip(
        service.parseUploadedTextDocumentVersionEffect({
          authorization: createDocumentAuthorization("org_1", []),
          documentVersionId: "docver_missing",
          organizationId: "org_1",
        })
      )

      assert.strictEqual(error._tag, "AccessDeniedError")
    })
  )

  it.effect("emits audit events for successful document lifecycle transitions", () =>
    Effect.gen(function* () {
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createChunkId: () => "docchunk_1",
        createDocumentId: () => "doc_1",
        createParseRunId: createIdSequence(["docparse_1", "docparse_2"]),
        createSourceSpanId: () => "docspan_1",
        createVersionId: createIdSequence(["docver_1", "docver_2"]),
        persistenceMode: "direct",
        audit: audit.auditService,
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

      const events = yield* audit.auditService.listAuditEventsEffect({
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

  it.effect("keeps the prior write but stops downstream work when direct audit fails", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const service = createDocumentsService({
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        persistenceMode: "direct",
        audit: createFailingAuditService(),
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
      const persistedDocument = yield* repository.getDocumentEffect({
        documentId: "doc_1",
        organizationId: "org_1",
      })

      assert.instanceOf(error, DocumentsAuditRecordError)
      assert.strictEqual(persistedDocument?.id, "doc_1")
      assert.deepStrictEqual(versions, [])
    })
  )

  it.effect("runs AI extraction between parse-run start and completion", () =>
    Effect.gen(function* () {
      const actor = {
        id: "api_key_1",
        type: "api_key",
      } satisfies AuditActor
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const aiRepository = createMemoryAiGenerationRepository({
        workspaceLinks: [
          {
            id: "workspace_1",
            organizationId: "org_1",
          },
        ],
      })
      const documentsRepository = createMemoryDocumentsRepository()
      const storage = createStorageValidationService([
        createStorageObjectRecord({
          contentType: "application/pdf",
          id: "storage_object_1",
          objectKey: "orgs/org_1/documents/storage_object_1/scanned-policy.pdf",
          organizationId: "org_1",
          originalFilename: "scanned-policy.pdf",
          ownerId: "org_1",
          ownerType: "organization",
          status: "available",
        }),
      ])
      const ai = createAiService({
        createGenerationId: () => "aigen_document_parse_1",
        audit: audit.auditService,
        getRepository: () => aiRepository,
        persistenceMode: "direct",
        now: () => documentsTestDate,
        provider: createFakeAiProvider({
          text: "Extracted security controls.",
        }),
      })
      const service = createDocumentsService({
        createChunkId: () => "docchunk_ai_1",
        createDocumentId: () => "doc_ai_1",
        createParseRunId: () => "docparse_ai_1",
        createSourceSpanId: () => "docspan_ai_1",
        createVersionId: () => "docver_ai_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => documentsRepository,
        now: () => documentsTestDate,
        storage,
      })
      const document = yield* service.createDocumentEffect({
        actor,
        organizationId: "org_1",
        sourceType: "upload",
        title: "Scanned Security Policy",
      })
      const version = yield* service.createUploadDocumentVersionEffect({
        actor,
        documentId: document.id,
        organizationId: document.organizationId,
        storageObjectId: "storage_object_1",
      })
      const parser = createAiExtractionDocumentParser({
        actor,
        ai,
        context: {
          requestId: "req_ai_parse_1",
        },
        modelProfile: "document-ocr",
        organizationId: document.organizationId,
        workspaceId: "workspace_1",
      })
      const parseRun = yield* service.startParseRunEffect({
        actor,
        context: {
          requestId: "req_ai_parse_1",
        },
        documentVersionId: version.id,
        organizationId: document.organizationId,
        parserType: parser.parserType,
      })
      const sourceText = "  Scanned PDF source text for OCR.  "
      const parseResult = yield* parser.parseEffect({
        contentText: sourceText,
      })
      const completed = yield* service.completeParseRunEffect({
        actor,
        chunks: parseResult.chunks,
        context: {
          requestId: "req_ai_parse_1",
        },
        organizationId: document.organizationId,
        parseRunId: parseRun.id,
      })
      const generations = aiRepository.listGenerations()
      const events = yield* audit.auditService.listAuditEventsEffect({
        limit: 20,
        organizationId: document.organizationId,
      })
      const actions = events.map((event) => event.action).sort()

      assert.strictEqual(parser.parserType, aiExtractionParserType)
      assert.strictEqual(completed.parseRun.status, "completed")
      assert.strictEqual(completed.parseRun.parserType, aiExtractionParserType)
      assert.strictEqual(completed.chunks[0]?.contentText, "Extracted security controls.")
      assert.deepStrictEqual(completed.sourceSpans[0], {
        createdAt: documentsTestDate,
        documentChunkId: "docchunk_ai_1",
        documentId: document.id,
        documentVersionId: version.id,
        endOffset: sourceText.length,
        id: "docspan_ai_1",
        organizationId: document.organizationId,
        pageNumber: null,
        spanKind: "text_offset",
        startOffset: 0,
      })
      assert.strictEqual(generations.length, 1)
      assert.strictEqual(generations[0]?.id, "aigen_document_parse_1")
      assert.strictEqual(generations[0]?.status, "completed")
      assert.strictEqual(generations[0]?.operationKind, "generate_text")
      assert.strictEqual(generations[0]?.modelProfile, "document-ocr")
      assert.strictEqual(generations[0]?.promptId, "documents.ai_extraction")
      assert.strictEqual(generations[0]?.promptVersion, "1")
      assert.strictEqual(generations[0]?.requestId, "req_ai_parse_1")
      assert.strictEqual(generations[0]?.workspaceId, "workspace_1")
      assert.strictEqual(generations[0]?.redactedInputJson?.parserType, aiExtractionParserType)
      assert.strictEqual(generations[0]?.redactedInputJson?.sourceTextLength, sourceText.length)
      assert.isFalse(JSON.stringify(generations[0]?.redactedInputJson).includes(sourceText.trim()))
      assert.deepStrictEqual(actions, [
        aiAuditActions.generationCompleted,
        aiAuditActions.generationStarted,
        documentAuditActions.created,
        documentAuditActions.parseCompleted,
        documentAuditActions.parseStarted,
        documentAuditActions.versionCreated,
      ])
    })
  )

  it.effect("marks document parse runs failed when AI extraction fails", () =>
    Effect.gen(function* () {
      const actor = {
        id: "api_key_1",
        type: "api_key",
      } satisfies AuditActor
      const audit = createAuditTestHarness({ now: () => documentsTestDate })
      const aiRepository = createMemoryAiGenerationRepository()
      const documentsRepository = createMemoryDocumentsRepository()
      const storage = createStorageValidationService([
        createStorageObjectRecord({
          contentType: "application/pdf",
          id: "storage_object_failure_1",
          objectKey: "orgs/org_1/documents/storage_object_failure_1/scanned-policy.pdf",
          organizationId: "org_1",
          originalFilename: "scanned-policy.pdf",
          ownerId: "org_1",
          ownerType: "organization",
          status: "available",
        }),
      ])
      const ai = createAiService({
        createGenerationId: () => "aigen_document_parse_failure_1",
        audit: audit.auditService,
        getRepository: () => aiRepository,
        persistenceMode: "direct",
        now: () => documentsTestDate,
        provider: createFakeAiProvider({
          text: () => {
            throw new Error("OCR provider unavailable.")
          },
        }),
      })
      const service = createDocumentsService({
        createDocumentId: () => "doc_ai_failure_1",
        createParseRunId: () => "docparse_ai_failure_1",
        createVersionId: () => "docver_ai_failure_1",
        persistenceMode: "direct",
        audit: audit.auditService,
        getRepository: () => documentsRepository,
        now: () => documentsTestDate,
        storage,
      })
      const document = yield* service.createDocumentEffect({
        actor,
        organizationId: "org_1",
        sourceType: "upload",
        title: "Scanned Security Policy",
      })
      const version = yield* service.createUploadDocumentVersionEffect({
        actor,
        documentId: document.id,
        organizationId: document.organizationId,
        storageObjectId: "storage_object_failure_1",
      })
      const parser = createAiExtractionDocumentParser({
        actor,
        ai,
        organizationId: document.organizationId,
      })
      const parseRun = yield* service.startParseRunEffect({
        actor,
        documentVersionId: version.id,
        organizationId: document.organizationId,
        parserType: parser.parserType,
      })
      const parserError = yield* Effect.flip(
        parser.parseEffect({
          contentText: "Scanned PDF source text for OCR.",
        })
      )
      const failed = yield* service.failParseRunEffect({
        actor,
        errorMessage: parserError.message,
        organizationId: document.organizationId,
        parseRunId: parseRun.id,
      })
      const generations = aiRepository.listGenerations()

      assert.instanceOf(parserError, DocumentsParserError)
      assert.strictEqual(failed.status, "failed")
      assert.strictEqual(failed.parserType, aiExtractionParserType)
      assert.strictEqual(generations[0]?.status, "failed")
      assert.strictEqual(generations[0]?.errorCode, "AiProviderError")
    })
  )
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
  T extends { readonly authorization?: DocumentsAccessAuthorizationInput },
>(
  input: T
): Omit<T, "authorization"> & {
  readonly authorization: DocumentsAccessAuthorizationInput
} {
  return {
    ...input,
    authorization:
      input.authorization ?? createDocumentAuthorization(null, documentPermissionGrants),
  }
}

const documentPermissionGrants: DocumentsAccessAuthorizationInput["permissionGrants"] = [
  { permissions: ["create"], resource: "document" },
  { permissions: ["read"], resource: "document_chunk" },
  { permissions: ["create", "parse"], resource: "document_version" },
]

function createDocumentAuthorization(
  organizationId: string | null,
  permissionGrants: DocumentsAccessAuthorizationInput["permissionGrants"]
): DocumentsAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: "key_documents_test",
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants,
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

function createStorageValidationService(
  records: readonly StorageObjectRecord[],
  options: {
    readonly contentByStorageObjectId?: ReadonlyMap<string, string>
  } = {}
): StorageService {
  const recordsById = new Map(records.map((record) => [record.id, record]))
  const getScopedRecordEffect = (input: Parameters<StorageService["getStorageObjectEffect"]>[0]) =>
    Effect.gen(function* () {
      const record = recordsById.get(input.storageObjectId)
      const owner = normalizeStorageObjectOwner(input.owner)

      if (
        !record ||
        record.organizationId !== owner.organizationId ||
        record.ownerId !== owner.ownerId ||
        record.ownerType !== owner.ownerType
      ) {
        return yield* Effect.fail(
          new StorageObjectNotFoundError({
            storageObjectId: input.storageObjectId,
          })
        )
      }

      return record
    })

  return {
    deleteStorageObjectEffect: () => Effect.die(new Error("Storage delete is not used in tests.")),
    getStorageObjectEffect: getScopedRecordEffect,
    listStorageObjectsEffect: (input) =>
      Effect.sync(() => {
        const owner = normalizeStorageObjectOwner(input.owner)

        return [...recordsById.values()].filter(
          (record) =>
            record.organizationId === owner.organizationId &&
            record.ownerId === owner.ownerId &&
            record.ownerType === owner.ownerType
        )
      }),
    markStorageObjectAvailableEffect: () =>
      Effect.die(new Error("Storage mark available is not used in tests.")),
    markStorageObjectDeletedEffect: () =>
      Effect.die(new Error("Storage mark deleted is not used in tests.")),
    markStorageObjectFailedEffect: () =>
      Effect.die(new Error("Storage mark failed is not used in tests.")),
    readStorageObjectTextEffect: (input) =>
      Effect.gen(function* () {
        const record = yield* getScopedRecordEffect(input)

        if (record.status !== "available") {
          return yield* Effect.fail(
            new StorageObjectInputError({
              field: "status",
              message: "Storage object must be available before reading bytes.",
            })
          )
        }

        const contentText = options.contentByStorageObjectId?.get(record.id)

        if (contentText === undefined) {
          return yield* Effect.fail(
            new StorageBlobNotFoundError({
              objectKey: record.objectKey,
            })
          )
        }

        return {
          contentText,
          storageObject: record,
        }
      }),
    reserveStorageObjectEffect: () =>
      Effect.die(new Error("Storage reservation is not used in tests.")),
    uploadReservedStorageObjectEffect: () =>
      Effect.die(new Error("Storage upload is not used in tests.")),
  }
}

function createStorageObjectRecord(input: {
  readonly byteSize?: number
  readonly checksumSha256?: string | null
  readonly contentType?: string
  readonly id: string
  readonly objectKey: string
  readonly organizationId: string | null
  readonly originalFilename?: string | null
  readonly ownerId: string
  readonly ownerType: StorageObjectRecord["ownerType"]
  readonly status: StorageObjectRecord["status"]
}): StorageObjectRecord {
  return {
    availableAt: input.status === "available" ? documentsTestDate : null,
    bucket: "default",
    byteSize: input.byteSize ?? 1024,
    checksumSha256: input.checksumSha256 ?? null,
    contentType: input.contentType ?? "application/octet-stream",
    createdAt: documentsTestDate,
    createdByUserId: null,
    deletedAt: input.status === "deleted" ? documentsTestDate : null,
    id: input.id,
    objectKey: input.objectKey,
    organizationId: input.organizationId,
    originalFilename: input.originalFilename ?? null,
    ownerId: input.ownerId,
    ownerType: input.ownerType,
    provider: "vercel_blob",
    purpose: "document",
    status: input.status,
    uploadAttemptedAt: null,
    uploadSettledAt: null,
    updatedAt: documentsTestDate,
    visibility: "organization",
  }
}

function createIdSequence(values: readonly string[]): () => string {
  const remaining = [...values]

  return () => {
    const value = remaining.shift()

    if (value === undefined || value.length === 0) {
      throw new Error("No ids remain in test id sequence.")
    }

    return value
  }
}
