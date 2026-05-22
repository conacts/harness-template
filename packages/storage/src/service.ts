import { Effect } from "effect"

import {
  StorageObjectInputError,
  StorageObjectNotFoundError,
  StorageObjectRepositoryError,
  type StorageObjectError,
} from "./errors.js"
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

export type StorageServiceEffect<T> = Effect.Effect<T, StorageObjectError>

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

export type StorageService = {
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
  readonly reserveStorageObjectEffect: (
    input: ReserveStorageObjectInput
  ) => StorageServiceEffect<StorageObjectRecord>
}

export type CreateStorageServiceOptions = {
  readonly createId?: () => string
  readonly getRepository?: () => Promise<StorageObjectRepository> | StorageObjectRepository
  readonly now?: () => Date
}

export function createStorageService(options: CreateStorageServiceOptions = {}): StorageService {
  const createId = options.createId ?? createStorageObjectId
  const getRepository = options.getRepository
  const now = options.now ?? (() => new Date())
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
  const markStorageObjectDeletedEffect = Effect.fn("storage.service.markDeleted")(
    function* (input: { readonly owner: StorageObjectOwner; readonly storageObjectId: string }) {
      const repository = yield* resolveRepositoryEffect()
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

  return {
    getStorageObjectEffect,
    listStorageObjectsEffect,
    markStorageObjectAvailableEffect,
    markStorageObjectDeletedEffect,
    reserveStorageObjectEffect,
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
