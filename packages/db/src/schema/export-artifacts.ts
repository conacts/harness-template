import { sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { bigint, check, index, jsonb, text, timestamp, pgTable } from "drizzle-orm/pg-core"

import { organization } from "./organizations.js"
import { storageObject } from "./storage-objects.js"
import { user } from "./users.js"
import { columnInValues } from "./vocabulary.js"
import { workspace } from "./workspaces.js"

export const exportArtifactFormatValues = ["json", "markdown"] as const
export const exportArtifactStatusValues = ["pending", "completed", "failed"] as const

export type ExportArtifactFormat = (typeof exportArtifactFormatValues)[number]
export type ExportArtifactStatus = (typeof exportArtifactStatusValues)[number]
export type ExportArtifactMetadata = Readonly<Record<string, unknown>>

export const exportArtifact = pgTable(
  "export_artifact",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    sourceResourceType: text("source_resource_type").notNull(),
    sourceResourceId: text("source_resource_id").notNull(),
    format: text("format").$type<ExportArtifactFormat>().notNull(),
    status: text("status").$type<ExportArtifactStatus>().notNull().default("pending"),
    title: text("title").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    storageObjectId: text("storage_object_id").references(() => storageObject.id, {
      onDelete: "set null",
    }),
    checksumSha256: text("checksum_sha256"),
    byteSize: bigint("byte_size", { mode: "number" }),
    metadataJson: jsonb("metadata_json").$type<ExportArtifactMetadata | null>(),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("export_artifact_format_check", columnInValues(table.format, exportArtifactFormatValues)),
    check("export_artifact_status_check", columnInValues(table.status, exportArtifactStatusValues)),
    check(
      "export_artifact_source_resource_type_check",
      sql`length(trim(${table.sourceResourceType})) > 0`
    ),
    check(
      "export_artifact_source_resource_id_check",
      sql`length(trim(${table.sourceResourceId})) > 0`
    ),
    check("export_artifact_title_check", sql`length(trim(${table.title})) > 0`),
    check("export_artifact_file_name_check", sql`length(trim(${table.fileName})) > 0`),
    check("export_artifact_mime_type_check", sql`length(trim(${table.mimeType})) > 0`),
    check(
      "export_artifact_checksum_sha256_check",
      sql`${table.checksumSha256} is null or length(trim(${table.checksumSha256})) > 0`
    ),
    check(
      "export_artifact_byte_size_check",
      sql`${table.byteSize} is null or ${table.byteSize} >= 0`
    ),
    check(
      "export_artifact_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    check(
      "export_artifact_error_code_check",
      sql`${table.errorCode} is null or length(trim(${table.errorCode})) > 0`
    ),
    check(
      "export_artifact_error_message_check",
      sql`${table.errorMessage} is null or length(trim(${table.errorMessage})) > 0`
    ),
    check(
      "export_artifact_status_timestamps_check",
      sql`(${table.status} = 'pending' and ${table.completedAt} is null and ${table.failedAt} is null) or (${table.status} = 'completed' and ${table.completedAt} is not null and ${table.failedAt} is null) or (${table.status} = 'failed' and ${table.failedAt} is not null and ${table.completedAt} is null)`
    ),
    check(
      "export_artifact_completed_storage_check",
      sql`${table.status} <> 'completed' or ${table.storageObjectId} is not null`
    ),
    check(
      "export_artifact_failed_error_check",
      sql`${table.status} <> 'failed' or ${table.errorMessage} is not null`
    ),
    index("export_artifact_organization_created_at_idx").on(table.organizationId, table.createdAt),
    index("export_artifact_organization_status_idx").on(table.organizationId, table.status),
    index("export_artifact_workspace_id_idx").on(table.workspaceId),
    index("export_artifact_created_by_user_id_idx").on(table.createdByUserId),
    index("export_artifact_storage_object_id_idx").on(table.storageObjectId),
    index("export_artifact_source_resource_idx").on(
      table.organizationId,
      table.sourceResourceType,
      table.sourceResourceId
    ),
  ]
)

export type ExportArtifact = InferSelectModel<typeof exportArtifact>
export type ExportArtifactInsert = InferInsertModel<typeof exportArtifact>
