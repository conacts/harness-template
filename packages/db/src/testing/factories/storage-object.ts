import type { StorageObjectInsert } from "../../schema/index.js"
import { nextFactoryId } from "./ids.js"

export type { StorageObjectInsert } from "../../schema/index.js"

export function buildStorageObject(
  input: Pick<StorageObjectInsert, "contentType" | "ownerId" | "ownerType" | "purpose"> &
    Partial<Omit<StorageObjectInsert, "contentType" | "ownerId" | "ownerType" | "purpose">>
): StorageObjectInsert {
  const { contentType, ownerId, ownerType, purpose, ...overrides } = input
  const id = overrides.id ?? nextFactoryId("obj")
  const objectKey =
    overrides.objectKey ??
    `${ownerKeyPrefix(ownerType, ownerId)}/${purposePathSegment(purpose)}/${id}`

  return {
    byteSize: 1024,
    contentType,
    id,
    objectKey,
    ownerId,
    ownerType,
    purpose,
    ...overrides,
  }
}

function ownerKeyPrefix(ownerType: string, ownerId: string): string {
  switch (ownerType) {
    case "organization":
      return `orgs/${ownerId}`
    case "system":
      return `system/${ownerId}`
    case "user":
      return `users/${ownerId}`
    default:
      return `${ownerType}s/${ownerId}`
  }
}

function purposePathSegment(purpose: string): string {
  switch (purpose) {
    case "ai_artifact":
      return "ai-artifacts"
    case "document":
      return "documents"
    case "eval_artifact":
      return "eval-artifacts"
    case "export":
      return "exports"
    case "upload":
      return "uploads"
    default:
      return purpose
  }
}
