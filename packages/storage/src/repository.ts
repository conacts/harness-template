import { and, desc, eq, isNull, type InferSelectModel } from "drizzle-orm"
import { Effect } from "effect"

import type { db as databaseClient } from "@repo/db/client"
import { storageObject } from "@repo/db/schema"

import { StorageObjectRepositoryError } from "./errors.js"
import type {
  StorageObjectOwnerType,
  StorageObjectProvider,
  StorageObjectPurpose,
  StorageObjectStatus,
  StorageObjectVisibility,
} from "./objects.js"

export type StorageObjectRecord = InferSelectModel<typeof storageObject>
type StorageDatabase = typeof databaseClient

export type CreateStorageObjectRecordInput = {
  readonly bucket?: string
  readonly byteSize: number
  readonly checksumSha256?: string | null
  readonly contentType: string
  readonly createdByUserId?: string | null
  readonly id: string
  readonly objectKey: string
  readonly organizationId?: string | null
  readonly originalFilename?: string | null
  readonly ownerId: string
  readonly ownerType: StorageObjectOwnerType
  readonly provider?: StorageObjectProvider
  readonly purpose: StorageObjectPurpose
  readonly status?: StorageObjectStatus
  readonly visibility?: StorageObjectVisibility
}

export type ListStorageObjectsInput = {
  readonly organizationId: string | null
  readonly ownerId: string
  readonly ownerType: StorageObjectOwnerType
}

export type StorageObjectScopeInput = {
  readonly organizationId: string | null
  readonly ownerId: string
  readonly ownerType: StorageObjectOwnerType
  readonly storageObjectId: string
}

export type UpdateStorageObjectStatusInput = StorageObjectScopeInput & {
  readonly availableAt?: Date | null
  readonly checksumSha256?: string | null
  readonly deletedAt?: Date | null
  readonly expectedStatus?: StorageObjectRecord["status"]
  readonly expectedUploadAttemptedAt?: Date | null
  readonly expectedUploadSettledAt?: Date | null
  readonly status: StorageObjectStatus
  readonly uploadAttemptedAt?: Date | null
  readonly uploadSettledAt?: Date | null
}

export type StorageObjectRepository = {
  readonly createStorageObjectEffect: (
    input: CreateStorageObjectRecordInput
  ) => Effect.Effect<StorageObjectRecord, StorageObjectRepositoryError>
  readonly findStorageObjectByIdEffect: (
    input: StorageObjectScopeInput
  ) => Effect.Effect<StorageObjectRecord | null, StorageObjectRepositoryError>
  readonly listStorageObjectsEffect: (
    input: ListStorageObjectsInput
  ) => Effect.Effect<StorageObjectRecord[], StorageObjectRepositoryError>
  readonly updateStorageObjectStatusEffect: (
    input: UpdateStorageObjectStatusInput
  ) => Effect.Effect<StorageObjectRecord | null, StorageObjectRepositoryError>
}

export function createDrizzleStorageObjectRepository(
  database: StorageDatabase
): StorageObjectRepository {
  const createStorageObjectEffect = Effect.fn("storage.repository.create")(function* (
    input: CreateStorageObjectRecordInput
  ) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database.insert(storageObject).values(input).returning()

        return expectSingleStorageObject(rows, "Storage object insert did not return a row.")
      },
      catch: (cause) =>
        new StorageObjectRepositoryError({
          cause,
          operation: "createStorageObject",
        }),
    })
  })
  const findStorageObjectByIdEffect = Effect.fn("storage.repository.findById")(function* (
    input: StorageObjectScopeInput
  ) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database
          .select()
          .from(storageObject)
          .where(storageObjectScopeWhere(input))
          .limit(1)

        return rows[0] ?? null
      },
      catch: (cause) =>
        new StorageObjectRepositoryError({
          cause,
          operation: "findStorageObjectById",
        }),
    })
  })
  const listStorageObjectsEffect = Effect.fn("storage.repository.list")(function* (
    input: ListStorageObjectsInput
  ) {
    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(storageObject)
          .where(
            and(
              input.organizationId === null
                ? isNull(storageObject.organizationId)
                : eq(storageObject.organizationId, input.organizationId),
              eq(storageObject.ownerType, input.ownerType),
              eq(storageObject.ownerId, input.ownerId)
            )
          )
          .orderBy(desc(storageObject.createdAt)),
      catch: (cause) =>
        new StorageObjectRepositoryError({
          cause,
          operation: "listStorageObjects",
        }),
    })
  })
  const updateStorageObjectStatusEffect = Effect.fn("storage.repository.updateStatus")(function* (
    input: UpdateStorageObjectStatusInput
  ) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database
          .update(storageObject)
          .set({
            availableAt: input.availableAt,
            checksumSha256: input.checksumSha256,
            deletedAt: input.deletedAt,
            status: input.status,
            uploadAttemptedAt: input.uploadAttemptedAt,
            uploadSettledAt: input.uploadSettledAt,
          })
          .where(storageObjectUpdateWhere(input))
          .returning()

        return rows[0] ?? null
      },
      catch: (cause) =>
        new StorageObjectRepositoryError({
          cause,
          operation: "updateStorageObjectStatus",
        }),
    })
  })

  return {
    createStorageObjectEffect,
    findStorageObjectByIdEffect,
    listStorageObjectsEffect,
    updateStorageObjectStatusEffect,
  }
}

export const createDefaultStorageObjectRepositoryEffect = Effect.fn(
  "storage.repository.createDefault"
)(function* () {
  const { db } = yield* Effect.tryPromise({
    try: () => import("@repo/db/client"),
    catch: (cause) =>
      new StorageObjectRepositoryError({
        cause,
        operation: "createDefaultStorageObjectRepository",
      }),
  })

  return createDrizzleStorageObjectRepository(db)
})

function expectSingleStorageObject(
  rows: StorageObjectRecord[],
  errorMessage: string
): StorageObjectRecord {
  const row = rows[0]

  if (!row) {
    throw new Error(errorMessage)
  }

  return row
}

function storageObjectScopeWhere(input: StorageObjectScopeInput) {
  return and(
    eq(storageObject.id, input.storageObjectId),
    input.organizationId === null
      ? isNull(storageObject.organizationId)
      : eq(storageObject.organizationId, input.organizationId),
    eq(storageObject.ownerType, input.ownerType),
    eq(storageObject.ownerId, input.ownerId)
  )
}

function storageObjectUpdateWhere(input: UpdateStorageObjectStatusInput) {
  const conditions = [storageObjectScopeWhere(input)]

  if (input.expectedStatus) {
    conditions.push(eq(storageObject.status, input.expectedStatus))
  }

  if (input.expectedUploadAttemptedAt === null) {
    conditions.push(isNull(storageObject.uploadAttemptedAt))
  } else if (input.expectedUploadAttemptedAt) {
    conditions.push(eq(storageObject.uploadAttemptedAt, input.expectedUploadAttemptedAt))
  }

  if (input.expectedUploadSettledAt === null) {
    conditions.push(isNull(storageObject.uploadSettledAt))
  } else if (input.expectedUploadSettledAt) {
    conditions.push(eq(storageObject.uploadSettledAt, input.expectedUploadSettledAt))
  }

  return and(...conditions)
}
