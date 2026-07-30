import { Effect } from "effect"

import {
  StorageObjectInputError,
  type StorageObjectRecord,
  type StorageService,
} from "@repo/storage/core"

import { exportsTestDate } from "./types.js"

export type CreateFakeExportStorageServiceOptions = {
  readonly failDelete?: boolean
  readonly failUpload?: boolean
}

export function createFakeExportStorageService(
  options: CreateFakeExportStorageServiceOptions = {}
): StorageService {
  const records = new Map<string, StorageObjectRecord>()
  const now = exportsTestDate

  return {
    deleteStorageObjectEffect: (input) =>
      (options.failDelete ?? false)
        ? Effect.fail(
            new StorageObjectInputError({
              field: "storageObjectId",
              message: "Fake storage delete failed.",
            })
          )
        : Effect.sync(() => {
            const existing = records.get(input.storageObjectId)
            const deleted = {
              ...(existing ?? createStorageObjectRecord()),
              deletedAt: now,
              status: "deleted",
              updatedAt: now,
            } satisfies StorageObjectRecord

            records.set(deleted.id, deleted)

            return deleted
          }),
    getStorageObjectEffect: (input) =>
      Effect.sync(() => records.get(input.storageObjectId) ?? createStorageObjectRecord()),
    listStorageObjectsEffect: () => Effect.sync(() => [...records.values()]),
    markStorageObjectAvailableEffect: (input) =>
      Effect.sync(() => {
        const existing = records.get(input.storageObjectId) ?? createStorageObjectRecord()
        const available = {
          ...existing,
          availableAt: now,
          checksumSha256: input.checksumSha256 ?? existing.checksumSha256,
          status: "available",
          updatedAt: now,
        } satisfies StorageObjectRecord

        records.set(available.id, available)

        return available
      }),
    markStorageObjectDeletedEffect: (input) =>
      Effect.sync(() => {
        const existing = records.get(input.storageObjectId) ?? createStorageObjectRecord()
        const deleted = {
          ...existing,
          deletedAt: now,
          status: "deleted",
          updatedAt: now,
        } satisfies StorageObjectRecord

        records.set(deleted.id, deleted)

        return deleted
      }),
    markStorageObjectFailedEffect: (input) =>
      Effect.sync(() => {
        const existing = records.get(input.storageObjectId) ?? createStorageObjectRecord()
        const failed = {
          ...existing,
          status: "failed",
          updatedAt: now,
        } satisfies StorageObjectRecord

        records.set(failed.id, failed)

        return failed
      }),
    readStorageObjectTextEffect: (input) =>
      Effect.succeed({
        contentText: "",
        storageObject: records.get(input.storageObjectId) ?? createStorageObjectRecord(),
      }),
    reserveStorageObjectEffect: (input) =>
      Effect.sync(() => {
        const record = createStorageObjectRecord({
          byteSize: input.byteSize,
          checksumSha256: input.checksumSha256 ?? null,
          contentType: input.contentType,
          createdByUserId: input.createdByUserId ?? null,
          originalFilename: input.originalFilename ?? null,
          organizationId: input.owner.type === "organization" ? input.owner.organizationId : null,
          status: "pending",
        })

        records.set(record.id, record)

        return record
      }),
    uploadReservedStorageObjectEffect: (input) =>
      (options.failUpload ?? false)
        ? Effect.fail(
            new StorageObjectInputError({
              field: "body",
              message: "Fake storage upload failed.",
            })
          )
        : Effect.sync(() => {
            const existing = records.get(input.storageObjectId) ?? createStorageObjectRecord()
            const available = {
              ...existing,
              availableAt: now,
              checksumSha256: input.checksumSha256 ?? existing.checksumSha256,
              status: "available",
              updatedAt: now,
            } satisfies StorageObjectRecord

            records.set(available.id, available)

            return {
              storageObject: available,
              upload: {
                contentDisposition: 'attachment; filename="evidence-packet.md"',
                contentType: available.contentType,
                downloadUrl: "https://example.com/download",
                etag: "etag_export_1",
                pathname: available.objectKey,
                url: "https://example.com/object",
              },
            }
          }),
  }
}

function createStorageObjectRecord(
  overrides: Partial<StorageObjectRecord> = {}
): StorageObjectRecord {
  const now = exportsTestDate

  return {
    availableAt: null,
    bucket: "default",
    byteSize: 40,
    checksumSha256: null,
    contentType: "text/markdown",
    createdAt: now,
    createdByUserId: null,
    deletedAt: null,
    id: "obj_export_1",
    objectKey: "orgs/org_1/exports/obj_export_1/evidence-packet.md",
    organizationId: "org_1",
    originalFilename: "evidence-packet.md",
    ownerId: "org_1",
    ownerType: "organization",
    provider: "local_fake",
    purpose: "export",
    status: "pending",
    uploadAttemptedAt: null,
    uploadSettledAt: null,
    updatedAt: now,
    visibility: "private",
    ...overrides,
  }
}
