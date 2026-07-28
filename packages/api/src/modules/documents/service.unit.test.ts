import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import { createDocumentsService, DocumentsNotFoundError } from "@repo/documents"
import { createMemoryDocumentsRepository, documentsTestDate } from "@repo/documents/testing"
import {
  createStorageObjectKey,
  normalizeStorageObjectOwner,
  StorageObjectInputError,
  StorageObjectNotFoundError,
  type ReadStorageObjectTextResult,
  type ReserveStorageObjectInput,
  type StorageObjectOwner,
  type StorageObjectRecord,
  type StorageService,
  type UploadReservedStorageObjectInput,
  type UploadReservedStorageObjectResult,
} from "@repo/storage"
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
    document: ["create"],
    document_chunk: ["read"],
    document_version: ["create", "parse"],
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
        persistenceMode: "direct",
        createChunkId: createIdSequence(["docchunk_1", "docchunk_2"]),
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createSourceSpanId: createIdSequence(["docspan_1", "docspan_2"]),
        createVersionId: () => "docver_1",
        audit,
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

  it.effect("exposes the uploaded text document lifecycle path", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const auditRepository = createMemoryAuditEventRepository()
      const audit = createAuditService({
        createId: createIdSequence(["audit_1", "audit_2", "audit_3", "audit_4"]),
        getRepository: () => auditRepository,
        now: () => documentsTestDate,
      })
      const storage = createMemoryStorageService({
        createId: createIdSequence(["obj_1"]),
      })
      const documents = createDocumentsService({
        persistenceMode: "direct",
        createChunkId: createIdSequence(["docchunk_1", "docchunk_2"]),
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createSourceSpanId: createIdSequence(["docspan_1", "docspan_2"]),
        createVersionId: () => "docver_1",
        audit,
        getRepository: () => repository,
        now: () => documentsTestDate,
        storage,
      })
      const service = createDocumentsApiService({
        documents,
        storage,
      })
      const document = yield* service.createDocumentEffect(validActor, {
        organizationId: "org_123",
        title: "Security Policy",
      })
      const created = yield* service.createUploadedTextVersionEffect(validActor, {
        documentId: document.id,
        values: {
          contentText: "Alpha beta\n\nGamma delta",
          contentType: "text/markdown",
          organizationId: document.organizationId,
          originalFilename: "policy.md",
        },
      })
      const parsed = yield* service.parseUploadedTextVersionEffect(validActor, {
        documentVersionId: created.version.id,
        values: {
          maxChunkCharacters: 100,
          organizationId: document.organizationId,
        },
      })
      const listed = yield* service.listChunksEffect(validActor, {
        documentVersionId: created.version.id,
        query: {
          organizationId: document.organizationId,
        },
      })
      const events = yield* audit.listAuditEventsEffect({
        limit: 10,
        organizationId: document.organizationId,
      })

      assert.strictEqual(created.storageObject.id, "obj_1")
      assert.strictEqual(created.storageObject.status, "available")
      assert.strictEqual(created.storageObject.contentType, "text/markdown")
      assert.strictEqual(created.version.sourceType, "upload")
      assert.strictEqual(created.version.storageObjectId, created.storageObject.id)
      assert.strictEqual(created.version.byteSize, 23)
      assert.strictEqual(parsed.parseRun.status, "completed")
      assert.deepStrictEqual(
        parsed.chunks.map((chunk) => chunk.contentText),
        ["Alpha beta", "Gamma delta"]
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

  it.effect("finalizes an available text upload as a document version", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const audit = createAuditService({
        getRepository: () => createMemoryAuditEventRepository(),
        now: () => documentsTestDate,
      })
      const storage = createMemoryStorageService({
        createId: createIdSequence(["obj_1"]),
      })
      const documents = createDocumentsService({
        persistenceMode: "direct",
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        audit,
        getRepository: () => repository,
        now: () => documentsTestDate,
        storage,
      })
      const service = createDocumentsApiService({
        documents,
        storage,
      })
      const document = yield* service.createDocumentEffect(validActor, {
        organizationId: "org_123",
        title: "Security Policy",
      })
      const reserved = yield* service.reserveTextUploadEffect(validActor, {
        documentId: document.id,
        values: {
          byteSize: 10,
          contentType: "text/csv",
          organizationId: document.organizationId,
          originalFilename: "policy.csv",
        },
      })
      yield* storage.uploadReservedStorageObjectEffect({
        body: "Alpha beta",
        owner: createOrganizationStorageOwner(document.organizationId),
        storageObjectId: reserved.storageObject.id,
      })
      const finalized = yield* service.finalizeUploadedTextVersionEffect(validActor, {
        documentId: document.id,
        values: {
          organizationId: document.organizationId,
          storageObjectId: reserved.storageObject.id,
        },
      })

      assert.strictEqual(finalized.storageObject.status, "available")
      assert.strictEqual(finalized.storageObject.contentType, "text/csv")
      assert.strictEqual(finalized.version.id, "docver_1")
      assert.strictEqual(finalized.version.sourceType, "upload")
      assert.strictEqual(finalized.version.storageObjectId, reserved.storageObject.id)
    })
  )

  it.effect("returns a not-found error for missing finalized storage objects", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const audit = createAuditService({
        getRepository: () => createMemoryAuditEventRepository(),
        now: () => documentsTestDate,
      })
      const documents = createDocumentsService({
        persistenceMode: "direct",
        createDocumentId: () => "doc_1",
        audit,
        getRepository: () => repository,
      })
      const service = createDocumentsApiService({
        documents,
        storage: createMemoryStorageService(),
      })
      const document = yield* service.createDocumentEffect(validActor, {
        organizationId: "org_123",
        title: "Security Policy",
      })
      const error = yield* Effect.flip(
        service.finalizeUploadedTextVersionEffect(validActor, {
          documentId: document.id,
          values: {
            organizationId: document.organizationId,
            storageObjectId: "obj_missing",
          },
        })
      )

      assert.strictEqual(error._tag, "DocumentStorageObjectNotFoundError")
    })
  )

  it.effect("rejects finalizing non-text storage objects through the text upload route", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const audit = createAuditService({
        getRepository: () => createMemoryAuditEventRepository(),
        now: () => documentsTestDate,
      })
      const storage = createMemoryStorageService({
        createId: createIdSequence(["obj_pdf"]),
      })
      const documents = createDocumentsService({
        persistenceMode: "direct",
        createDocumentId: () => "doc_1",
        audit,
        getRepository: () => repository,
        storage,
      })
      const service = createDocumentsApiService({
        documents,
        storage,
      })
      const document = yield* service.createDocumentEffect(validActor, {
        organizationId: "org_123",
        title: "Security Policy",
      })
      const reserved = yield* storage.reserveStorageObjectEffect({
        byteSize: 10,
        contentType: "application/pdf",
        originalFilename: "policy.pdf",
        owner: createOrganizationStorageOwner(document.organizationId),
        purpose: "document",
        visibility: "organization",
      })
      yield* storage.uploadReservedStorageObjectEffect({
        body: "fake pdf",
        owner: createOrganizationStorageOwner(document.organizationId),
        storageObjectId: reserved.id,
      })
      const error = yield* Effect.flip(
        service.finalizeUploadedTextVersionEffect(validActor, {
          documentId: document.id,
          values: {
            organizationId: document.organizationId,
            storageObjectId: reserved.id,
          },
        })
      )

      assert.strictEqual(error._tag, "DocumentsInputError")
      if (error._tag !== "DocumentsInputError") {
        throw error
      }

      assert.strictEqual(error.field, "storageObjectId")
    })
  )

  it.effect("rejects uploaded text work outside the actor organization", () =>
    Effect.gen(function* () {
      const documents = createDocumentsService({
        persistenceMode: "direct",
        getRepository: () => createMemoryDocumentsRepository(),
      })
      const service = createDocumentsApiService({
        documents,
        storage: createMemoryStorageService(),
      })
      const error = yield* Effect.flip(
        service.reserveTextUploadEffect(validActor, {
          documentId: "doc_1",
          values: {
            byteSize: 10,
            organizationId: "org_other",
          },
        })
      )

      assert.strictEqual(error._tag, "DocumentOrganizationForbiddenError")
    })
  )

  it.effect("denies organization-only API keys without document action permissions", () =>
    Effect.gen(function* () {
      const repository = createMemoryDocumentsRepository()
      const audit = createAuditService({
        getRepository: () => createMemoryAuditEventRepository(),
        now: () => documentsTestDate,
      })
      const documents = createDocumentsService({
        persistenceMode: "direct",
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createVersionId: () => "docver_1",
        audit,
        getRepository: () => repository,
        now: () => documentsTestDate,
      })
      const service = createDocumentsApiService({
        documents,
        storage: createMemoryStorageService(),
      })
      const organizationOnlyActor = {
        ...validActor,
        permissions: {
          organization: ["read", "write"],
        },
      } satisfies ApiActorContext
      const createError = yield* Effect.flip(
        service.createDocumentEffect(organizationOnlyActor, {
          organizationId: "org_123",
          title: "Security Policy",
        })
      )
      const document = yield* service.createDocumentEffect(validActor, {
        organizationId: "org_123",
        title: "Security Policy",
      })
      const reserveError = yield* Effect.flip(
        service.reserveTextUploadEffect(organizationOnlyActor, {
          documentId: document.id,
          values: {
            byteSize: 10,
            organizationId: document.organizationId,
          },
        })
      )
      const versionError = yield* Effect.flip(
        service.createTextVersionEffect(organizationOnlyActor, {
          documentId: document.id,
          values: {
            contentText: "Alpha beta",
            organizationId: document.organizationId,
          },
        })
      )
      const version = yield* service.createTextVersionEffect(validActor, {
        documentId: document.id,
        values: {
          contentText: "Alpha beta",
          organizationId: document.organizationId,
        },
      })
      const parseError = yield* Effect.flip(
        service.parseTextVersionEffect(organizationOnlyActor, {
          documentVersionId: version.id,
          values: {
            contentText: "Alpha beta",
            organizationId: document.organizationId,
          },
        })
      )
      const chunkError = yield* Effect.flip(
        service.listChunksEffect(organizationOnlyActor, {
          documentVersionId: version.id,
          query: {
            organizationId: document.organizationId,
          },
        })
      )
      const documentsAfterDenial = yield* repository.listDocumentsEffect({
        limit: 10,
        organizationId: "org_123",
      })
      const versionsAfterDenial = yield* repository.listDocumentVersionsEffect({
        documentId: document.id,
        organizationId: document.organizationId,
      })

      assert.strictEqual(createError._tag, "AccessDeniedError")
      assert.strictEqual(reserveError._tag, "AccessDeniedError")
      assert.strictEqual(versionError._tag, "AccessDeniedError")
      assert.strictEqual(parseError._tag, "AccessDeniedError")
      assert.strictEqual(chunkError._tag, "AccessDeniedError")
      assert.deepStrictEqual(
        documentsAfterDenial.map((record) => record.id),
        ["doc_1"]
      )
      assert.deepStrictEqual(
        versionsAfterDenial.map((record) => record.id),
        ["docver_1"]
      )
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
        persistenceMode: "direct",
        createDocumentId: () => "doc_1",
        createVersionId: () => "docver_1",
        audit,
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
        persistenceMode: "direct",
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
        persistenceMode: "direct",
        createDocumentId: () => "doc_1",
        createParseRunId: () => "docparse_1",
        createVersionId: () => "docver_1",
        audit,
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

    if (value === undefined || value.length === 0) {
      throw new Error("No ids remain in test id sequence.")
    }

    return value
  }
}

function createMemoryStorageService(
  options: {
    readonly createId?: () => string
    readonly now?: () => Date
  } = {}
): StorageService {
  const recordsById = new Map<string, StorageObjectRecord>()
  const contentById = new Map<string, string>()
  const createId = options.createId ?? createFallbackStorageObjectId
  const now = options.now ?? (() => documentsTestDate)

  const getStorageObjectEffect: StorageService["getStorageObjectEffect"] = (input) =>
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

  const updateRecordStatusEffect = (input: {
    readonly checksumSha256?: string | null
    readonly owner: StorageObjectOwner
    readonly status: StorageObjectRecord["status"]
    readonly storageObjectId: string
  }) =>
    Effect.gen(function* () {
      const record = yield* getStorageObjectEffect(input)
      const updated = {
        ...record,
        availableAt: input.status === "available" ? now() : null,
        checksumSha256: input.checksumSha256 ?? record.checksumSha256,
        deletedAt: input.status === "deleted" ? now() : null,
        status: input.status,
        updatedAt: now(),
      } satisfies StorageObjectRecord

      recordsById.set(updated.id, updated)

      return updated
    })

  return {
    deleteStorageObjectEffect: (input) =>
      updateRecordStatusEffect({
        owner: input.owner,
        status: "deleted",
        storageObjectId: input.storageObjectId,
      }),
    getStorageObjectEffect,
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
    markStorageObjectAvailableEffect: (input) =>
      updateRecordStatusEffect({
        checksumSha256: input.checksumSha256,
        owner: input.owner,
        status: "available",
        storageObjectId: input.storageObjectId,
      }),
    markStorageObjectDeletedEffect: (input) =>
      updateRecordStatusEffect({
        owner: input.owner,
        status: "deleted",
        storageObjectId: input.storageObjectId,
      }),
    markStorageObjectFailedEffect: (input) =>
      updateRecordStatusEffect({
        owner: input.owner,
        status: "failed",
        storageObjectId: input.storageObjectId,
      }),
    readStorageObjectTextEffect: (input) =>
      Effect.gen(function* () {
        const record = yield* getStorageObjectEffect(input)

        if (record.status !== "available") {
          return yield* Effect.fail(
            new StorageObjectInputError({
              field: "status",
              message: "Storage object must be available before reading bytes.",
            })
          )
        }

        const contentText = contentById.get(record.id)

        if (contentText === undefined) {
          return yield* Effect.fail(
            new StorageObjectInputError({
              field: "storageObjectId",
              message: "Storage object test content is missing.",
            })
          )
        }

        return {
          contentText,
          storageObject: record,
        } satisfies ReadStorageObjectTextResult
      }),
    reserveStorageObjectEffect: (input: ReserveStorageObjectInput) =>
      Effect.sync(() => {
        const id = createId()
        const owner = normalizeStorageObjectOwner(input.owner)
        const record = {
          availableAt: null,
          bucket: input.bucket ?? "default",
          byteSize: input.byteSize,
          checksumSha256: input.checksumSha256 ?? null,
          contentType: input.contentType,
          createdAt: now(),
          createdByUserId: input.createdByUserId ?? null,
          deletedAt: null,
          id,
          objectKey:
            input.objectKey ??
            createStorageObjectKey({
              id,
              originalFilename: input.originalFilename,
              owner: input.owner,
              purpose: input.purpose,
            }),
          organizationId: owner.organizationId,
          originalFilename: input.originalFilename ?? null,
          ownerId: owner.ownerId,
          ownerType: owner.ownerType,
          provider: input.provider ?? "vercel_blob",
          purpose: input.purpose,
          status: "pending",
          uploadAttemptedAt: null,
          uploadSettledAt: null,
          updatedAt: now(),
          visibility: input.visibility ?? "private",
        } satisfies StorageObjectRecord

        recordsById.set(record.id, record)

        return record
      }),
    uploadReservedStorageObjectEffect: (input: UploadReservedStorageObjectInput) =>
      Effect.gen(function* () {
        if (typeof input.body !== "string") {
          return yield* Effect.fail(
            new StorageObjectInputError({
              field: "body",
              message: "The API document tests only support text upload bodies.",
            })
          )
        }

        const record = yield* getStorageObjectEffect(input)

        if (record.status !== "pending") {
          return yield* Effect.fail(
            new StorageObjectInputError({
              field: "status",
              message: "Storage object must be pending before upload.",
            })
          )
        }

        contentById.set(record.id, input.body)

        const storageObject = yield* updateRecordStatusEffect({
          checksumSha256: input.checksumSha256,
          owner: input.owner,
          status: "available",
          storageObjectId: input.storageObjectId,
        })

        return {
          storageObject,
          upload: createStorageUploadResult(storageObject),
        } satisfies UploadReservedStorageObjectResult
      }),
  }
}

function createFallbackStorageObjectId(): string {
  return "obj_test"
}

function createOrganizationStorageOwner(organizationId: string): StorageObjectOwner {
  return {
    organizationId,
    type: "organization",
  }
}

function createStorageUploadResult(
  storageObject: StorageObjectRecord
): UploadReservedStorageObjectResult["upload"] {
  const url = `https://blob.example/${storageObject.objectKey}`

  return {
    contentDisposition: "inline",
    contentType: storageObject.contentType,
    downloadUrl: url,
    etag: `etag-${storageObject.id}`,
    pathname: storageObject.objectKey,
    url,
  }
}
