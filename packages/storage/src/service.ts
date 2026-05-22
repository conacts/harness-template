import { Effect } from "effect"

import {
  StorageObjectInputError,
  StorageObjectNotFoundError,
  StorageObjectRepositoryError,
  type StorageBlobError,
  type StorageObjectError,
} from "./errors.js"
import {
  createStorageBlobService,
  type StorageBlobBody,
  type StorageBlobService,
  type StorageProviderAccess,
  type StorageProviderUploadResult,
} from "./blob.js"
import type { BlobReadWriteToken } from "./env.js"
import {
  createStorageObjectKey,
  normalizeStorageObjectOwner,
  type StorageObjectOwner,
  type StorageObjectProvider,
  type StorageObjectPurpose,
  type StorageObjectVisibility,
} from "./objects.js"
import type { StorageObjectRecord, StorageObjectRepository } from "./repository.js"
import { createDefaultStorageObjectRepositoryEffect } from "./repository.js"

export type StorageServiceEffect<T> = Effect.Effect<T, StorageBlobError | StorageObjectError>

export type ReserveStorageObjectInput = {
  readonly bucket?: string
  readonly byteSize: number
  readonly checksumSha256?: string | null
  readonly contentType: string
  readonly createdByUserId?: string | null
  readonly objectKey?: string
  readonly originalFilename?: string | null
  readonly owner: StorageObjectOwner
  readonly provider?: StorageObjectProvider
  readonly purpose: StorageObjectPurpose
  readonly visibility?: StorageObjectVisibility
}

export type UploadReservedStorageObjectInput = {
  readonly abortSignal?: AbortSignal
  readonly access?: StorageProviderAccess
  readonly body: StorageBlobBody
  readonly cacheControlMaxAge?: number
  readonly checksumSha256?: string | null
  readonly multipart?: boolean
  readonly owner: StorageObjectOwner
  readonly storageObjectId: string
  readonly token?: BlobReadWriteToken
}

export type UploadReservedStorageObjectResult = {
  readonly storageObject: StorageObjectRecord
  readonly upload: StorageProviderUploadResult
}

export type ReadStorageObjectTextInput = {
  readonly abortSignal?: AbortSignal
  readonly access?: StorageProviderAccess
  readonly owner: StorageObjectOwner
  readonly storageObjectId: string
  readonly token?: BlobReadWriteToken
  readonly useCache?: boolean
}

export type ReadStorageObjectTextResult = {
  readonly contentText: string
  readonly storageObject: StorageObjectRecord
}

export type StorageService = {
  readonly deleteStorageObjectEffect: (input: {
    readonly abortSignal?: AbortSignal
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
    readonly token?: BlobReadWriteToken
  }) => StorageServiceEffect<StorageObjectRecord>
  readonly getStorageObjectEffect: (input: {
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) => StorageServiceEffect<StorageObjectRecord>
  readonly listStorageObjectsEffect: (input: {
    readonly owner: StorageObjectOwner
  }) => StorageServiceEffect<StorageObjectRecord[]>
  readonly markStorageObjectAvailableEffect: (input: {
    readonly checksumSha256?: string | null
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) => StorageServiceEffect<StorageObjectRecord>
  readonly markStorageObjectDeletedEffect: (input: {
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) => StorageServiceEffect<StorageObjectRecord>
  readonly markStorageObjectFailedEffect: (input: {
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) => StorageServiceEffect<StorageObjectRecord>
  readonly readStorageObjectTextEffect: (
    input: ReadStorageObjectTextInput
  ) => StorageServiceEffect<ReadStorageObjectTextResult>
  readonly reserveStorageObjectEffect: (
    input: ReserveStorageObjectInput
  ) => StorageServiceEffect<StorageObjectRecord>
  readonly uploadReservedStorageObjectEffect: (
    input: UploadReservedStorageObjectInput
  ) => StorageServiceEffect<UploadReservedStorageObjectResult>
}

export type CreateStorageServiceOptions = {
  readonly createId?: () => string
  readonly getBlobService?: () => Promise<StorageBlobService> | StorageBlobService
  readonly getRepository?: () => Promise<StorageObjectRepository> | StorageObjectRepository
  readonly now?: () => Date
}

export function createStorageService(options: CreateStorageServiceOptions = {}): StorageService {
  const createId = options.createId ?? createStorageObjectId
  const getBlobService = options.getBlobService
  const getRepository = options.getRepository
  const now = options.now ?? (() => new Date())
  const resolveBlobServiceEffect = Effect.fn("storage.service.resolveBlobService")(function* () {
    if (!getBlobService) {
      return createStorageBlobService()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getBlobService()),
      catch: (cause) =>
        new StorageObjectRepositoryError({
          cause,
          operation: "resolveStorageBlobService",
        }),
    })
  })
  const resolveRepositoryEffect = Effect.fn("storage.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultStorageObjectRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new StorageObjectRepositoryError({
          cause,
          operation: "resolveStorageObjectRepository",
        }),
    })
  })
  const reserveStorageObjectEffect = Effect.fn("storage.service.reserve")(function* (
    input: ReserveStorageObjectInput
  ) {
    yield* assertStorageObjectContentEffect(input)

    const repository = yield* resolveRepositoryEffect()
    const id = createId()
    const owner = normalizeStorageObjectOwner(input.owner)
    const objectKey =
      input.objectKey ??
      createStorageObjectKey({
        id,
        originalFilename: input.originalFilename,
        owner: input.owner,
        purpose: input.purpose,
      })

    return yield* repository.createStorageObjectEffect({
      bucket: input.bucket,
      byteSize: input.byteSize,
      checksumSha256: input.checksumSha256,
      contentType: input.contentType,
      createdByUserId: input.createdByUserId,
      id,
      objectKey,
      organizationId: owner.organizationId,
      originalFilename: input.originalFilename,
      ownerId: owner.ownerId,
      ownerType: owner.ownerType,
      provider: input.provider,
      purpose: input.purpose,
      status: "pending",
      visibility: input.visibility,
    })
  })
  const getStorageObjectEffect = Effect.fn("storage.service.get")(function* (input: {
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) {
    const repository = yield* resolveRepositoryEffect()
    const record = yield* repository.findStorageObjectByIdEffect(createStorageObjectScope(input))

    if (!record) {
      return yield* Effect.fail(
        new StorageObjectNotFoundError({
          storageObjectId: input.storageObjectId,
        })
      )
    }

    return record
  })
  const listStorageObjectsEffect = Effect.fn("storage.service.list")(function* (input: {
    readonly owner: StorageObjectOwner
  }) {
    const repository = yield* resolveRepositoryEffect()
    const owner = normalizeStorageObjectOwner(input.owner)

    return yield* repository.listStorageObjectsEffect({
      organizationId: owner.organizationId,
      ownerId: owner.ownerId,
      ownerType: owner.ownerType,
    })
  })
  const markStorageObjectAvailableEffect = Effect.fn("storage.service.markAvailable")(
    function* (input: {
      readonly checksumSha256?: string | null
      readonly owner: StorageObjectOwner
      readonly storageObjectId: string
    }) {
      const repository = yield* resolveRepositoryEffect()
      const existingRecord = yield* getStorageObjectEffect(input)

      yield* assertStorageObjectTransitionEffect({
        nextStatus: "available",
        storageObject: existingRecord,
      })

      const record = yield* repository.updateStorageObjectStatusEffect({
        ...createStorageObjectScope(input),
        availableAt: now(),
        checksumSha256: input.checksumSha256,
        deletedAt: null,
        status: "available",
      })

      if (!record) {
        return yield* Effect.fail(
          new StorageObjectNotFoundError({
            storageObjectId: input.storageObjectId,
          })
        )
      }

      return record
    }
  )
  const markStorageObjectFailedEffect = Effect.fn("storage.service.markFailed")(function* (input: {
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
  }) {
    const repository = yield* resolveRepositoryEffect()
    const existingRecord = yield* getStorageObjectEffect(input)

    yield* assertStorageObjectTransitionEffect({
      nextStatus: "failed",
      storageObject: existingRecord,
    })

    const record = yield* repository.updateStorageObjectStatusEffect({
      ...createStorageObjectScope(input),
      availableAt: null,
      deletedAt: null,
      status: "failed",
    })

    if (!record) {
      return yield* Effect.fail(
        new StorageObjectNotFoundError({
          storageObjectId: input.storageObjectId,
        })
      )
    }

    return record
  })
  const markStorageObjectDeletedEffect = Effect.fn("storage.service.markDeleted")(
    function* (input: { readonly owner: StorageObjectOwner; readonly storageObjectId: string }) {
      const repository = yield* resolveRepositoryEffect()
      const existingRecord = yield* getStorageObjectEffect(input)

      if (existingRecord.status === "deleted") {
        return existingRecord
      }

      yield* assertStorageObjectTransitionEffect({
        nextStatus: "deleted",
        storageObject: existingRecord,
      })

      const record = yield* repository.updateStorageObjectStatusEffect({
        ...createStorageObjectScope(input),
        availableAt: null,
        deletedAt: now(),
        status: "deleted",
      })

      if (!record) {
        return yield* Effect.fail(
          new StorageObjectNotFoundError({
            storageObjectId: input.storageObjectId,
          })
        )
      }

      return record
    }
  )
  const uploadReservedStorageObjectEffect = Effect.fn("storage.service.uploadReserved")(function* (
    input: UploadReservedStorageObjectInput
  ) {
    const blobService = yield* resolveBlobServiceEffect()
    const storageObject = yield* getStorageObjectEffect(input)

    yield* assertStorageObjectTransitionEffect({
      nextStatus: "available",
      storageObject,
    })

    const upload = yield* blobService
      .uploadStorageObjectBlobEffect({
        abortSignal: input.abortSignal,
        access: input.access,
        body: input.body,
        cacheControlMaxAge: input.cacheControlMaxAge,
        contentType: storageObject.contentType,
        maximumSizeInBytes: storageObject.byteSize,
        multipart: input.multipart,
        objectKey: storageObject.objectKey,
        token: input.token,
      })
      .pipe(
        Effect.tapError(() =>
          markStorageObjectFailedEffect({
            owner: input.owner,
            storageObjectId: input.storageObjectId,
          })
        )
      )

    const availableObject = yield* markStorageObjectAvailableEffect({
      checksumSha256: input.checksumSha256,
      owner: input.owner,
      storageObjectId: input.storageObjectId,
    })

    return {
      storageObject: availableObject,
      upload,
    } satisfies UploadReservedStorageObjectResult
  })
  const readStorageObjectTextEffect = Effect.fn("storage.service.readText")(function* (
    input: ReadStorageObjectTextInput
  ) {
    const blobService = yield* resolveBlobServiceEffect()
    const storageObject = yield* getStorageObjectEffect(input)

    if (storageObject.status !== "available") {
      return yield* Effect.fail(
        new StorageObjectInputError({
          field: "status",
          message: `Storage object ${storageObject.id} must be available before reading bytes.`,
        })
      )
    }

    const result = yield* blobService.readStorageObjectBlobTextEffect({
      abortSignal: input.abortSignal,
      access: input.access,
      objectKey: storageObject.objectKey,
      token: input.token,
      useCache: input.useCache,
    })

    return {
      contentText: result.contentText,
      storageObject,
    } satisfies ReadStorageObjectTextResult
  })
  const deleteStorageObjectEffect = Effect.fn("storage.service.delete")(function* (input: {
    readonly abortSignal?: AbortSignal
    readonly owner: StorageObjectOwner
    readonly storageObjectId: string
    readonly token?: BlobReadWriteToken
  }) {
    const blobService = yield* resolveBlobServiceEffect()
    const storageObject = yield* getStorageObjectEffect(input)

    if (storageObject.status !== "deleted") {
      yield* blobService.deleteStorageObjectBlobEffect({
        abortSignal: input.abortSignal,
        objectKey: storageObject.objectKey,
        token: input.token,
      })
    }

    return yield* markStorageObjectDeletedEffect(input)
  })

  return {
    deleteStorageObjectEffect,
    getStorageObjectEffect,
    listStorageObjectsEffect,
    markStorageObjectAvailableEffect,
    markStorageObjectDeletedEffect,
    markStorageObjectFailedEffect,
    readStorageObjectTextEffect,
    reserveStorageObjectEffect,
    uploadReservedStorageObjectEffect,
  }
}

export function createStorageObjectId(): string {
  return `obj_${crypto.randomUUID()}`
}

const assertStorageObjectContentEffect = Effect.fn("storage.service.assertContent")(function* (
  input: ReserveStorageObjectInput
) {
  if (!input.contentType.trim()) {
    return yield* Effect.fail(
      new StorageObjectInputError({
        field: "contentType",
        message: "Storage objects require a non-empty content type.",
      })
    )
  }

  if (!Number.isSafeInteger(input.byteSize) || input.byteSize < 0) {
    return yield* Effect.fail(
      new StorageObjectInputError({
        field: "byteSize",
        message: "Storage objects require a non-negative safe integer byte size.",
      })
    )
  }
})

const allowedStorageObjectStatusTransitions = {
  available: ["pending"],
  deleted: ["available", "failed", "pending", "quarantined"],
  failed: ["pending"],
} satisfies Record<"available" | "deleted" | "failed", readonly StorageObjectRecord["status"][]>

const assertStorageObjectTransitionEffect = Effect.fn("storage.service.assertTransition")(
  function* (input: {
    readonly nextStatus: keyof typeof allowedStorageObjectStatusTransitions
    readonly storageObject: StorageObjectRecord
  }) {
    if (
      !allowedStorageObjectStatusTransitions[input.nextStatus].includes(input.storageObject.status)
    ) {
      return yield* Effect.fail(
        new StorageObjectInputError({
          field: "status",
          message: `Cannot mark storage object ${input.storageObject.id} ${input.nextStatus} from ${input.storageObject.status}.`,
        })
      )
    }
  }
)

function createStorageObjectScope(input: {
  readonly owner: StorageObjectOwner
  readonly storageObjectId: string
}) {
  const owner = normalizeStorageObjectOwner(input.owner)

  return {
    organizationId: owner.organizationId,
    ownerId: owner.ownerId,
    ownerType: owner.ownerType,
    storageObjectId: input.storageObjectId,
  }
}
