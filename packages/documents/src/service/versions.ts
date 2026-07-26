import { Effect } from "effect"

import { recordDocumentVersionCreatedAuditEffect } from "../audit/index.js"
import type { DocumentsServiceDependencies } from "./dependencies.js"
import { getDocumentRecordEffect, getDocumentVersionRecordEffect } from "./lookups.js"
import { getAvailableOrganizationStorageObjectEffect } from "./storage.js"
import { requireDocumentAccessEffect } from "./access.js"
import type {
  CreateStorageBackedDocumentVersionInput,
  CreateDocumentVersionInput,
  CreateUploadDocumentVersionInput,
  DocumentsService,
  GetDocumentVersionInput,
  StorageBackedDocumentVersionSourceType,
} from "./types.js"
import { normalizeCreateDocumentVersionInputEffect } from "./validation.js"

export function createDocumentVersionOperations(
  dependencies: DocumentsServiceDependencies
): Pick<
  DocumentsService,
  | "createDocumentVersionEffect"
  | "createStorageBackedDocumentVersionEffect"
  | "createUploadDocumentVersionEffect"
  | "getDocumentVersionEffect"
> {
  const createDocumentVersionEffect = Effect.fn("documents.service.createVersion")(function* (
    input: CreateDocumentVersionInput
  ) {
    yield* requireDocumentAccessEffect({
      actionId: "documents.version.create",
      authorization: input.authorization,
      organizationId: input.organizationId,
      resourceType: "document_version",
    })

    const resolvedRepository = yield* dependencies.resolveRepositoryEffect()
    const document = yield* getDocumentRecordEffect(resolvedRepository, {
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

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const version = yield* repository.createNextDocumentVersionEffect(recordInput)

        yield* recordDocumentVersionCreatedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          version,
        })

        return version
      })
    )
  })

  const createStorageBackedDocumentVersionEffect = Effect.fn(
    "documents.service.createStorageBackedVersion"
  )(function* (input: CreateStorageBackedDocumentVersionInput) {
    yield* requireDocumentAccessEffect({
      actionId: input.actionId ?? getDefaultStorageBackedActionId(input.sourceType),
      authorization: input.authorization,
      organizationId: input.organizationId,
      resourceType: "document_version",
    })

    const resolvedRepository = yield* dependencies.resolveRepositoryEffect()
    const document = yield* getDocumentRecordEffect(resolvedRepository, {
      documentId: input.documentId,
      organizationId: input.organizationId,
    })
    const storageObject = yield* getAvailableOrganizationStorageObjectEffect(dependencies, {
      operation: "createStorageBackedDocumentVersion",
      organizationId: input.organizationId,
      storageObjectId: input.storageObjectId,
    })
    const recordInput = yield* normalizeCreateDocumentVersionInputEffect({
      allowStorageBackedSourceTypes: [input.sourceType],
      createVersionId: dependencies.createVersionId,
      input: {
        ...input,
        byteSize: storageObject.byteSize,
        checksumSha256: storageObject.checksumSha256,
        contentType: storageObject.contentType,
        documentId: document.id,
        organizationId: document.organizationId,
        originalFilename: storageObject.originalFilename,
        sourceType: input.sourceType,
        storageObjectId: storageObject.id,
      },
      now: dependencies.now,
    })

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const version = yield* repository.createNextDocumentVersionEffect(recordInput)

        yield* recordDocumentVersionCreatedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          version,
        })

        return version
      })
    )
  })

  const createUploadDocumentVersionEffect = Effect.fn("documents.service.createUploadVersion")(
    (input: CreateUploadDocumentVersionInput) =>
      createStorageBackedDocumentVersionEffect({
        ...input,
        actionId: input.actionId ?? "documents.version.upload.text.create",
        sourceType: "upload",
      })
  )

  const getDocumentVersionEffect = Effect.fn("documents.service.getVersion")(function* (
    input: GetDocumentVersionInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* getDocumentVersionRecordEffect(repository, input)
  })

  return {
    createDocumentVersionEffect,
    createStorageBackedDocumentVersionEffect,
    createUploadDocumentVersionEffect,
    getDocumentVersionEffect,
  }
}

function getDefaultStorageBackedActionId(
  sourceType: StorageBackedDocumentVersionSourceType
): NonNullable<CreateStorageBackedDocumentVersionInput["actionId"]> {
  if (sourceType === "connector") {
    return "documents.version.create"
  }

  return "documents.version.upload.text.create"
}
