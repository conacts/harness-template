import { Effect } from "effect"

import {
  StorageObjectNotFoundError,
  type StorageError,
  type StorageObjectRecord,
} from "@repo/storage"

import { recordDocumentVersionCreatedAuditEffect } from "../audit/index.js"
import { DocumentsInputError, DocumentsStorageObjectError } from "../errors.js"
import type { DocumentsServiceDependencies } from "./dependencies.js"
import { getDocumentRecordEffect, getDocumentVersionRecordEffect } from "./lookups.js"
import type {
  CreateDocumentVersionInput,
  CreateUploadDocumentVersionInput,
  DocumentsService,
  GetDocumentVersionInput,
} from "./types.js"
import { normalizeCreateDocumentVersionInputEffect } from "./validation.js"

export function createDocumentVersionOperations(
  dependencies: DocumentsServiceDependencies
): Pick<
  DocumentsService,
  "createDocumentVersionEffect" | "createUploadDocumentVersionEffect" | "getDocumentVersionEffect"
> {
  const createDocumentVersionEffect = Effect.fn("documents.service.createVersion")(function* (
    input: CreateDocumentVersionInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const document = yield* getDocumentRecordEffect(repository, {
      documentId: input.documentId,
      organizationId: input.organizationId,
    })
    const recordInput = yield* normalizeCreateDocumentVersionInputEffect({
      createVersionId: dependencies.createVersionId,
      input: {
        ...input,
        documentId: document.id,
        organizationId: document.organizationId,
      },
      now: dependencies.now,
    })
    const version = yield* repository.createNextDocumentVersionEffect(recordInput)

    yield* recordDocumentVersionCreatedAuditEffect(dependencies.auditService, {
      actor: input.actor,
      context: input.context,
      version,
    })

    return version
  })

  const createUploadDocumentVersionEffect = Effect.fn("documents.service.createUploadVersion")(
    function* (input: CreateUploadDocumentVersionInput) {
      const repository = yield* dependencies.resolveRepositoryEffect()
      const document = yield* getDocumentRecordEffect(repository, {
        documentId: input.documentId,
        organizationId: input.organizationId,
      })
      const storageObject = yield* getUploadStorageObjectEffect(dependencies, input)
      const recordInput = yield* normalizeCreateDocumentVersionInputEffect({
        allowUploadSourceType: true,
        createVersionId: dependencies.createVersionId,
        input: {
          ...input,
          byteSize: storageObject.byteSize,
          checksumSha256: storageObject.checksumSha256,
          contentType: storageObject.contentType,
          documentId: document.id,
          organizationId: document.organizationId,
          originalFilename: storageObject.originalFilename,
          sourceType: "upload",
          storageObjectId: storageObject.id,
        },
        now: dependencies.now,
      })
      const version = yield* repository.createNextDocumentVersionEffect(recordInput)

      yield* recordDocumentVersionCreatedAuditEffect(dependencies.auditService, {
        actor: input.actor,
        context: input.context,
        version,
      })

      return version
    }
  )

  const getDocumentVersionEffect = Effect.fn("documents.service.getVersion")(function* (
    input: GetDocumentVersionInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* getDocumentVersionRecordEffect(repository, input)
  })

  return {
    createDocumentVersionEffect,
    createUploadDocumentVersionEffect,
    getDocumentVersionEffect,
  }
}

const getUploadStorageObjectEffect = Effect.fn("documents.service.getUploadStorageObject")(
  function* (dependencies: DocumentsServiceDependencies, input: CreateUploadDocumentVersionInput) {
    const storageObject = yield* dependencies.storageService
      .getStorageObjectEffect({
        owner: {
          organizationId: input.organizationId,
          type: "organization",
        },
        storageObjectId: input.storageObjectId,
      })
      .pipe(
        Effect.mapError((error: StorageError) =>
          mapStorageObjectError(input.storageObjectId, error)
        )
      )

    yield* assertUploadStorageObjectAvailableEffect(storageObject)

    return storageObject
  }
)

const assertUploadStorageObjectAvailableEffect = Effect.fn(
  "documents.service.assertUploadStorageObjectAvailable"
)(function* (storageObject: StorageObjectRecord) {
  if (storageObject.status !== "available") {
    return yield* Effect.fail(
      new DocumentsInputError({
        field: "storageObjectId",
        message: "Upload-backed document versions require an available storage object.",
      })
    )
  }
})

function mapStorageObjectError(storageObjectId: string, error: StorageError) {
  if (error instanceof StorageObjectNotFoundError) {
    return new DocumentsInputError({
      field: "storageObjectId",
      message:
        "Upload-backed document versions require a storage object owned by the document organization.",
    })
  }

  return new DocumentsStorageObjectError({
    cause: error,
    operation: "getUploadStorageObject",
    storageObjectId,
  })
}
