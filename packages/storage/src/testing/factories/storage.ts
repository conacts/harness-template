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
  const ownerType = readStorageObjectOwnerType(overrides.ownerType)
  const purpose = readStorageObjectPurpose(overrides.purpose)
  const input = buildCreateStorageObjectRecordInput({
    ...(overrides.id === undefined ? {} : { id: overrides.id }),
    ...(overrides.objectKey === undefined ? {} : { objectKey: overrides.objectKey }),
    ...(overrides.organizationId === undefined ? {} : { organizationId: overrides.organizationId }),
    ...(overrides.originalFilename === undefined
      ? {}
      : { originalFilename: overrides.originalFilename }),
    ...(overrides.ownerId === undefined ? {} : { ownerId: overrides.ownerId }),
    ...(ownerType === undefined ? {} : { ownerType }),
    ...(purpose === undefined ? {} : { purpose }),
  })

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

function readStorageObjectOwnerType(value: string | undefined): StorageObjectOwnerType | undefined {
  switch (value) {
    case undefined:
    case "organization":
    case "system":
    case "user":
      return value
    default:
      throw new Error(`Unsupported storage object owner type: ${value}`)
  }
}

function readStorageObjectPurpose(value: string | undefined): StorageObjectPurpose | undefined {
  switch (value) {
    case undefined:
    case "ai_artifact":
    case "document":
    case "eval_artifact":
    case "export":
    case "upload":
      return value
    default:
      throw new Error(`Unsupported storage object purpose: ${value}`)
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
