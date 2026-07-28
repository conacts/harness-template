export const STORAGE_OBJECT_OWNER_TYPES = ["organization", "user", "system"] as const
export type StorageObjectOwnerType = (typeof STORAGE_OBJECT_OWNER_TYPES)[number]

export const STORAGE_OBJECT_PROVIDERS = ["vercel_blob", "s3", "local_fake"] as const
export type StorageObjectProvider = (typeof STORAGE_OBJECT_PROVIDERS)[number]

export const STORAGE_OBJECT_PURPOSES = [
  "upload",
  "document",
  "export",
  "eval_artifact",
  "ai_artifact",
] as const
export type StorageObjectPurpose = (typeof STORAGE_OBJECT_PURPOSES)[number]

export const STORAGE_OBJECT_STATUSES = [
  "pending",
  "available",
  "deleted",
  "quarantined",
  "failed",
] as const
export type StorageObjectStatus = (typeof STORAGE_OBJECT_STATUSES)[number]

export const STORAGE_OBJECT_VISIBILITIES = ["private", "organization", "public_signed"] as const
export type StorageObjectVisibility = (typeof STORAGE_OBJECT_VISIBILITIES)[number]

export type StorageObjectOwner =
  | {
      readonly organizationId: string
      readonly type: "organization"
    }
  | {
      readonly organizationId?: string | null
      readonly type: "user"
      readonly userId: string
    }
  | {
      readonly organizationId?: string | null
      readonly type: "system"
    }

export type NormalizedStorageObjectOwner = {
  readonly organizationId: string | null
  readonly ownerId: string
  readonly ownerType: StorageObjectOwnerType
}

export type CreateStorageObjectKeyInput = {
  readonly id: string
  readonly originalFilename?: string | null
  readonly owner: StorageObjectOwner
  readonly purpose: StorageObjectPurpose
}

const purposePathSegments = {
  ai_artifact: "ai-artifacts",
  document: "documents",
  eval_artifact: "eval-artifacts",
  export: "exports",
  upload: "uploads",
} satisfies Record<StorageObjectPurpose, string>

export function normalizeStorageObjectOwner(
  owner: StorageObjectOwner
): NormalizedStorageObjectOwner {
  switch (owner.type) {
    case "organization":
      return {
        organizationId: owner.organizationId,
        ownerId: owner.organizationId,
        ownerType: "organization",
      }
    case "user":
      return {
        organizationId: owner.organizationId ?? null,
        ownerId: owner.userId,
        ownerType: "user",
      }
    case "system":
      return {
        organizationId: owner.organizationId ?? null,
        ownerId: "system",
        ownerType: "system",
      }
  }
}

export function createStorageObjectKey(input: CreateStorageObjectKeyInput): string {
  const ownerPrefix = createStorageOwnerKeyPrefix(input.owner)
  const purpose = purposePathSegments[input.purpose]
  const filename =
    typeof input.originalFilename === "string" && input.originalFilename.length > 0
      ? sanitizeStorageFilename(input.originalFilename)
      : null

  if (filename === null || filename.length === 0) {
    return `${ownerPrefix}/${purpose}/${input.id}`
  }

  return `${ownerPrefix}/${purpose}/${input.id}/${filename}`
}

export function sanitizeStorageFilename(filename: string): string {
  const pathSegments = filename.split(/[\\/]/).filter(Boolean)
  const basename = pathSegments.at(-1) ?? "object"
  const sanitized = basename
    .trim()
    .replaceAll(/\s+/g, "-")
    .replaceAll(/[^a-zA-Z0-9._-]/g, "-")
    .replaceAll(/-+/g, "-")
    .replaceAll(/-\./g, ".")
    .replaceAll(/^[.-]+|[.-]+$/g, "")

  return sanitized || "object"
}

function createStorageOwnerKeyPrefix(owner: StorageObjectOwner): string {
  switch (owner.type) {
    case "organization":
      return `orgs/${owner.organizationId}`
    case "user":
      return `users/${owner.userId}`
    case "system":
      return `system/${owner.organizationId ?? "global"}`
  }
}
