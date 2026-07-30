import {
  StorageObjectNotFoundError,
  type StorageError,
  type StorageObjectRecord,
} from "@repo/storage/core"
import { Effect } from "effect"

import { DocumentsInputError, DocumentsStorageObjectError } from "../errors.js"
import type { DocumentsServiceDependencies } from "./dependencies.js"

export const getAvailableOrganizationStorageObjectEffect = Effect.fn(
  "documents.service.getAvailableOrganizationStorageObject"
)(function* (
  dependencies: DocumentsServiceDependencies,
  input: {
    readonly operation: string
    readonly organizationId: string
    readonly storageObjectId: string
  }
) {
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
        mapStorageObjectError({
          error,
          operation: input.operation,
          storageObjectId: input.storageObjectId,
        })
      )
    )

  yield* assertStorageObjectAvailableEffect(storageObject)

  return storageObject
})

export const readOrganizationStorageObjectTextEffect = Effect.fn(
  "documents.service.readOrganizationStorageObjectText"
)(function* (
  dependencies: DocumentsServiceDependencies,
  input: {
    readonly operation: string
    readonly organizationId: string
    readonly storageObjectId: string
  }
) {
  return yield* dependencies.storageService
    .readStorageObjectTextEffect({
      owner: {
        organizationId: input.organizationId,
        type: "organization",
      },
      storageObjectId: input.storageObjectId,
    })
    .pipe(
      Effect.mapError((error: StorageError) =>
        mapStorageObjectError({
          error,
          operation: input.operation,
          storageObjectId: input.storageObjectId,
        })
      )
    )
})

const assertStorageObjectAvailableEffect = Effect.fn(
  "documents.service.assertStorageObjectAvailable"
)(function* (storageObject: StorageObjectRecord) {
  if (storageObject.status !== "available") {
    return yield* Effect.fail(
      new DocumentsInputError({
        field: "storageObjectId",
        message: "Storage-backed document versions require an available storage object.",
      })
    )
  }
})

function mapStorageObjectError(input: {
  readonly error: StorageError
  readonly operation: string
  readonly storageObjectId: string
}) {
  if (input.error instanceof StorageObjectNotFoundError) {
    return new DocumentsInputError({
      field: "storageObjectId",
      message:
        "Storage-backed document versions require a storage object owned by the document organization.",
    })
  }

  return new DocumentsStorageObjectError({
    cause: input.error,
    operation: input.operation,
    storageObjectId: input.storageObjectId,
  })
}
