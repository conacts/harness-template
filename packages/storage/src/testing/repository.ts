import { Effect } from "effect"

import { StorageObjectRepositoryError } from "../errors.js"
import type {
  CreateStorageObjectRecordInput,
  ListStorageObjectsInput,
  StorageObjectRecord,
  StorageObjectRepository,
  StorageObjectScopeInput,
  UpdateStorageObjectStatusInput,
} from "../repository.js"
import { storageTestDate } from "./types.js"

export type CreateMemoryStorageObjectRepositoryOptions = {
  readonly now?: () => Date
  readonly records?: readonly StorageObjectRecord[]
}

export function createMemoryStorageObjectRepository(
  options: CreateMemoryStorageObjectRepositoryOptions = {}
): StorageObjectRepository {
  const now = options.now ?? (() => new Date(storageTestDate.getTime()))
  const records = new Map<string, StorageObjectRecord>(
    (options.records ?? []).map((record) => [record.id, cloneStorageObjectRecord(record)])
  )

  return {
    createStorageObjectEffect: (input) =>
      Effect.gen(function* () {
        if (hasStorageObjectCreateConflict(records, input)) {
          return yield* Effect.fail(
            new StorageObjectRepositoryError({
              cause: new Error("Conflicting storage object record."),
              operation: "createStorageObject",
            })
          )
        }

        const record = createStorageObjectRecord(input, now())

        records.set(record.id, cloneStorageObjectRecord(record))

        return cloneStorageObjectRecord(record)
      }),
    findStorageObjectByIdEffect: (input) =>
      Effect.sync(() => {
        const record = records.get(input.storageObjectId)

        return record && storageObjectMatchesScope(record, input)
          ? cloneStorageObjectRecord(record)
          : null
      }),
    listStorageObjectsEffect: (input) =>
      Effect.sync(() =>
        [...records.values()]
          .filter((record) => storageObjectMatchesOwner(record, input))
          .sort(sortStorageObjectsDescending)
          .map(cloneStorageObjectRecord)
      ),
    updateStorageObjectStatusEffect: (input) =>
      Effect.sync(() => {
        const record = records.get(input.storageObjectId)

        if (!record || !storageObjectMatchesScope(record, input)) {
          return null
        }

        if (input.expectedStatus !== undefined && record.status !== input.expectedStatus) {
          return null
        }

        if (
          input.expectedUploadAttemptedAt !== undefined &&
          !storageObjectDatesMatch(record.uploadAttemptedAt, input.expectedUploadAttemptedAt)
        ) {
          return null
        }

        if (
          input.expectedUploadSettledAt !== undefined &&
          !storageObjectDatesMatch(record.uploadSettledAt, input.expectedUploadSettledAt)
        ) {
          return null
        }

        const updated = updateStorageObjectRecord(record, input, now())

        records.set(record.id, cloneStorageObjectRecord(updated))

        return cloneStorageObjectRecord(updated)
      }),
  }
}

function hasStorageObjectCreateConflict(
  records: ReadonlyMap<string, StorageObjectRecord>,
  input: CreateStorageObjectRecordInput
): boolean {
  const bucket = input.bucket ?? "default"
  const provider = input.provider ?? "vercel_blob"

  if (records.has(input.id)) {
    return true
  }

  return [...records.values()].some(
    (record) =>
      record.bucket === bucket &&
      record.objectKey === input.objectKey &&
      record.provider === provider
  )
}

function createStorageObjectRecord(
  input: CreateStorageObjectRecordInput,
  now: Date
): StorageObjectRecord {
  return {
    availableAt: null,
    bucket: input.bucket ?? "default",
    byteSize: input.byteSize,
    checksumSha256: input.checksumSha256 ?? null,
    contentType: input.contentType,
    createdAt: cloneDate(now),
    createdByUserId: input.createdByUserId ?? null,
    deletedAt: null,
    id: input.id,
    objectKey: input.objectKey,
    organizationId: input.organizationId ?? null,
    originalFilename: input.originalFilename ?? null,
    ownerId: input.ownerId,
    ownerType: input.ownerType,
    provider: input.provider ?? "vercel_blob",
    purpose: input.purpose,
    status: input.status ?? "pending",
    uploadAttemptedAt: null,
    uploadSettledAt: null,
    updatedAt: cloneDate(now),
    visibility: input.visibility ?? "private",
  }
}

function updateStorageObjectRecord(
  record: StorageObjectRecord,
  input: UpdateStorageObjectStatusInput,
  now: Date
): StorageObjectRecord {
  return {
    ...record,
    availableAt:
      input.availableAt === undefined ? record.availableAt : cloneNullableDate(input.availableAt),
    checksumSha256:
      input.checksumSha256 === undefined ? record.checksumSha256 : input.checksumSha256,
    deletedAt:
      input.deletedAt === undefined ? record.deletedAt : cloneNullableDate(input.deletedAt),
    status: input.status,
    updatedAt: cloneDate(now),
    uploadAttemptedAt:
      input.uploadAttemptedAt === undefined
        ? record.uploadAttemptedAt
        : cloneNullableDate(input.uploadAttemptedAt),
    uploadSettledAt:
      input.uploadSettledAt === undefined
        ? record.uploadSettledAt
        : cloneNullableDate(input.uploadSettledAt),
  }
}

function storageObjectMatchesScope(
  record: StorageObjectRecord,
  input: StorageObjectScopeInput
): boolean {
  return record.id === input.storageObjectId && storageObjectMatchesOwner(record, input)
}

function storageObjectMatchesOwner(
  record: StorageObjectRecord,
  input: ListStorageObjectsInput
): boolean {
  return (
    record.organizationId === input.organizationId &&
    record.ownerId === input.ownerId &&
    record.ownerType === input.ownerType
  )
}

function storageObjectDatesMatch(left: Date | null, right: Date | null): boolean {
  if (left === null || right === null) {
    return left === right
  }

  return left.getTime() === right.getTime()
}

function sortStorageObjectsDescending(
  left: StorageObjectRecord,
  right: StorageObjectRecord
): number {
  return right.createdAt.getTime() - left.createdAt.getTime()
}

function cloneStorageObjectRecord(record: StorageObjectRecord): StorageObjectRecord {
  return {
    ...record,
    availableAt: cloneNullableDate(record.availableAt),
    createdAt: cloneDate(record.createdAt),
    deletedAt: cloneNullableDate(record.deletedAt),
    updatedAt: cloneDate(record.updatedAt),
    uploadAttemptedAt: cloneNullableDate(record.uploadAttemptedAt),
    uploadSettledAt: cloneNullableDate(record.uploadSettledAt),
  }
}

function cloneDate(date: Date): Date {
  return new Date(date.getTime())
}

function cloneNullableDate(date: Date | null): Date | null {
  return date === null ? null : cloneDate(date)
}
