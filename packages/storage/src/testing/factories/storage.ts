import {
  createStorageObjectKey,
  type StorageObjectOwner,
  type StorageObjectOwnerType,
  type StorageObjectPurpose,
} from "../../objects.js"
import type { CreateStorageObjectRecordInput, StorageObjectRecord } from "../../repository.js"
import { storageTestDate } from "../types.js"

const defaultStorageOrganizationId = "org_storage_test"
const defaultStorageObjectId = "obj_storage_test"
const defaultStorageFilename = "storage-test.txt"

export function buildCreateStorageObjectRecordInput(
  overrides: Partial<CreateStorageObjectRecordInput> = {}
): CreateStorageObjectRecordInput {
  const id = overrides.id ?? defaultStorageObjectId
  const ownerType = overrides.ownerType ?? "organization"
  const ownerId = overrides.ownerId ?? defaultStorageOrganizationId
  const organizationId =
    overrides.organizationId ??
    (ownerType === "organization" ? ownerId : defaultStorageOrganizationId)
  const purpose = overrides.purpose ?? "document"
  const contentType = overrides.contentType ?? "text/plain"

  return {
    byteSize: 18,
    contentType,
    id,
    objectKey:
      overrides.objectKey ??
      createStorageObjectKey({
        id,
        originalFilename: overrides.originalFilename ?? defaultStorageFilename,
        owner: createStorageObjectOwner({
          organizationId,
          ownerId,
          ownerType,
        }),
        purpose,
      }),
    organizationId,
    originalFilename: defaultStorageFilename,
    ownerId,
    ownerType,
    purpose,
    ...overrides,
  }
}

export function buildStorageObjectRecord(
  overrides: Partial<StorageObjectRecord> = {}
): StorageObjectRecord {
  const input = buildCreateStorageObjectRecordInput(
    overrides as Partial<CreateStorageObjectRecordInput>
  )

  return {
    availableAt: null,
    bucket: input.bucket ?? "default",
    byteSize: input.byteSize,
    checksumSha256: input.checksumSha256 ?? null,
    contentType: input.contentType,
    createdAt: storageTestDate,
    createdByUserId: input.createdByUserId ?? null,
    deletedAt: null,
    id: input.id,
    objectKey: input.objectKey,
    organizationId: input.organizationId ?? null,
    originalFilename: input.originalFilename ?? null,
    ownerId: input.ownerId,
    ownerType: input.ownerType,
    provider: input.provider ?? "local_fake",
    purpose: input.purpose,
    status: input.status ?? "pending",
    uploadAttemptedAt: null,
    uploadSettledAt: null,
    updatedAt: storageTestDate,
    visibility: input.visibility ?? "private",
    ...overrides,
  }
}

function createStorageObjectOwner(input: {
  readonly organizationId: string | null
  readonly ownerId: string
  readonly ownerType: StorageObjectOwnerType
}): StorageObjectOwner {
  switch (input.ownerType) {
    case "organization":
      return {
        organizationId: input.ownerId,
        type: "organization",
      }
    case "system":
      return {
        organizationId: input.organizationId,
        type: "system",
      }
    case "user":
      return {
        organizationId: input.organizationId,
        type: "user",
        userId: input.ownerId,
      }
  }
}

export type BuildStorageObjectPurpose = StorageObjectPurpose
