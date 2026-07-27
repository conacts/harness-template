import { sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { bigint, check, index, text, timestamp, uniqueIndex, pgTable } from "drizzle-orm/pg-core"

import { organization } from "./organizations.js"
import { user } from "./users.js"
import { columnInValues } from "./vocabulary.js"

export const storageObjectOwnerTypeValues = ["organization", "user", "system"] as const
export const storageObjectProviderValues = ["vercel_blob", "s3", "local_fake"] as const
export const storageObjectStatusValues = [
  "pending",
  "available",
  "deleted",
  "quarantined",
  "failed",
] as const
export const storageObjectVisibilityValues = ["private", "organization", "public_signed"] as const
export const storageObjectPurposeValues = [
  "upload",
  "document",
  "export",
  "eval_artifact",
  "ai_artifact",
] as const

export const storageObject = pgTable(
  "storage_object",
  {
    id: text("id").primaryKey(),
    ownerType: text("owner_type").notNull(),
    ownerId: text("owner_id").notNull(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "set null",
    }),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    provider: text("provider").notNull().default("vercel_blob"),
    bucket: text("bucket").notNull().default("default"),
    objectKey: text("object_key").notNull(),
    originalFilename: text("original_filename"),
    contentType: text("content_type").notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    checksumSha256: text("checksum_sha256"),
    status: text("status")
      .$type<(typeof storageObjectStatusValues)[number]>()
      .notNull()
      .default("pending"),
    visibility: text("visibility").notNull().default("private"),
    purpose: text("purpose").notNull(),
    uploadAttemptedAt: timestamp("upload_attempted_at", { withTimezone: true }),
    uploadSettledAt: timestamp("upload_settled_at", { withTimezone: true }),
    availableAt: timestamp("available_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "storage_object_owner_type_check",
      columnInValues(table.ownerType, storageObjectOwnerTypeValues)
    ),
    check(
      "storage_object_provider_check",
      columnInValues(table.provider, storageObjectProviderValues)
    ),
    check("storage_object_status_check", columnInValues(table.status, storageObjectStatusValues)),
    check(
      "storage_object_visibility_check",
      columnInValues(table.visibility, storageObjectVisibilityValues)
    ),
    check(
      "storage_object_purpose_check",
      columnInValues(table.purpose, storageObjectPurposeValues)
    ),
    check("storage_object_byte_size_check", sql`${table.byteSize} >= 0`),
    check("storage_object_content_type_check", sql`length(trim(${table.contentType})) > 0`),
    check("storage_object_object_key_check", sql`length(trim(${table.objectKey})) > 0`),
    check(
      "storage_object_organization_owner_check",
      sql`${table.ownerType} <> 'organization' or (${table.organizationId} is not null and ${table.organizationId} = ${table.ownerId})`
    ),
    index("storage_object_owner_idx").on(table.ownerType, table.ownerId),
    index("storage_object_organization_id_idx").on(table.organizationId),
    index("storage_object_created_by_user_id_idx").on(table.createdByUserId),
    index("storage_object_status_idx").on(table.status),
    index("storage_object_purpose_idx").on(table.purpose),
    uniqueIndex("storage_object_provider_bucket_key_unique").on(
      table.provider,
      table.bucket,
      table.objectKey
    ),
  ]
)

export type StorageObject = InferSelectModel<typeof storageObject>
export type StorageObjectInsert = InferInsertModel<typeof storageObject>
