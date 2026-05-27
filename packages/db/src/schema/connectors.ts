import { sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import {
  bigint,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  pgTable,
} from "drizzle-orm/pg-core"

import { organization } from "./organizations.js"
import { user } from "./users.js"
import { columnInValues } from "./vocabulary.js"

export const connectorProviderIdValues = ["mock", "google_drive"] as const
export const connectorCredentialRefTypeValues = [
  "better_auth_account",
  "credential_vault",
  "test_fixture",
] as const
export const connectorConnectionStatusValues = [
  "pending",
  "active",
  "unhealthy",
  "disabled",
  "deleted",
] as const
export const connectorConnectionHealthStatusValues = ["unknown", "healthy", "unhealthy"] as const
export const connectorSyncJobStatusValues = ["running", "completed", "failed", "canceled"] as const
export const connectorSyncModeValues = ["incremental", "full"] as const
export const connectorExternalResourceStatusValues = ["active", "deleted", "unavailable"] as const
export const connectorExternalArtifactStatusValues = ["available", "failed", "deleted"] as const
export const connectorExternalArtifactKindValues = ["source", "export", "metadata"] as const

export type ConnectorProviderId = (typeof connectorProviderIdValues)[number]
export type ConnectorCredentialRefType = (typeof connectorCredentialRefTypeValues)[number]
export type ConnectorConnectionStatus = (typeof connectorConnectionStatusValues)[number]
export type ConnectorConnectionHealthStatus = (typeof connectorConnectionHealthStatusValues)[number]
export type ConnectorSyncJobStatus = (typeof connectorSyncJobStatusValues)[number]
export type ConnectorSyncMode = (typeof connectorSyncModeValues)[number]
export type ConnectorExternalResourceStatus = (typeof connectorExternalResourceStatusValues)[number]
export type ConnectorExternalArtifactStatus = (typeof connectorExternalArtifactStatusValues)[number]
export type ConnectorExternalArtifactKind = (typeof connectorExternalArtifactKindValues)[number]
export type ConnectorJsonObject = Readonly<Record<string, unknown>>

export const connectorConnection = pgTable(
  "connector_connection",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    providerId: text("provider_id").$type<ConnectorProviderId>().notNull(),
    displayName: text("display_name").notNull(),
    status: text("status").$type<ConnectorConnectionStatus>().notNull().default("pending"),
    credentialRefType: text("credential_ref_type").$type<ConnectorCredentialRefType>().notNull(),
    credentialRefId: text("credential_ref_id").notNull(),
    externalAccountId: text("external_account_id"),
    healthStatus: text("health_status")
      .$type<ConnectorConnectionHealthStatus>()
      .notNull()
      .default("unknown"),
    healthMessage: text("health_message"),
    lastHealthCheckedAt: timestamp("last_health_checked_at", { withTimezone: true }),
    metadataJson: jsonb("metadata_json").$type<ConnectorJsonObject | null>(),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "connector_connection_provider_id_check",
      columnInValues(table.providerId, connectorProviderIdValues)
    ),
    check(
      "connector_connection_status_check",
      columnInValues(table.status, connectorConnectionStatusValues)
    ),
    check(
      "connector_connection_credential_ref_type_check",
      columnInValues(table.credentialRefType, connectorCredentialRefTypeValues)
    ),
    check(
      "connector_connection_health_status_check",
      columnInValues(table.healthStatus, connectorConnectionHealthStatusValues)
    ),
    check("connector_connection_display_name_check", sql`length(trim(${table.displayName})) > 0`),
    check(
      "connector_connection_credential_ref_id_check",
      sql`length(trim(${table.credentialRefId})) > 0`
    ),
    check(
      "connector_connection_external_account_id_check",
      sql`${table.externalAccountId} is null or length(trim(${table.externalAccountId})) > 0`
    ),
    check(
      "connector_connection_health_message_check",
      sql`${table.healthMessage} is null or length(trim(${table.healthMessage})) > 0`
    ),
    check(
      "connector_connection_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    index("connector_connection_organization_created_at_idx").on(
      table.organizationId,
      table.createdAt
    ),
    index("connector_connection_provider_status_idx").on(
      table.organizationId,
      table.providerId,
      table.status
    ),
    index("connector_connection_created_by_user_id_idx").on(table.createdByUserId),
    uniqueIndex("connector_connection_organization_id_unique").on(table.id, table.organizationId),
    uniqueIndex("connector_connection_credential_ref_unique").on(
      table.organizationId,
      table.providerId,
      table.credentialRefType,
      table.credentialRefId
    ),
  ]
)

export const connectorSyncJob = pgTable(
  "connector_sync_job",
  {
    id: text("id").primaryKey(),
    connectionId: text("connection_id")
      .notNull()
      .references(() => connectorConnection.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    providerId: text("provider_id").$type<ConnectorProviderId>().notNull(),
    mode: text("mode").$type<ConnectorSyncMode>().notNull(),
    status: text("status").$type<ConnectorSyncJobStatus>().notNull().default("running"),
    cursorKey: text("cursor_key"),
    resourceCount: integer("resource_count").notNull().default(0),
    artifactCount: integer("artifact_count").notNull().default(0),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    metadataJson: jsonb("metadata_json").$type<ConnectorJsonObject | null>(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "connector_sync_job_provider_id_check",
      columnInValues(table.providerId, connectorProviderIdValues)
    ),
    check("connector_sync_job_mode_check", columnInValues(table.mode, connectorSyncModeValues)),
    check(
      "connector_sync_job_status_check",
      columnInValues(table.status, connectorSyncJobStatusValues)
    ),
    check(
      "connector_sync_job_cursor_key_check",
      sql`${table.cursorKey} is null or length(trim(${table.cursorKey})) > 0`
    ),
    check("connector_sync_job_resource_count_check", sql`${table.resourceCount} >= 0`),
    check("connector_sync_job_artifact_count_check", sql`${table.artifactCount} >= 0`),
    check(
      "connector_sync_job_error_code_check",
      sql`${table.errorCode} is null or length(trim(${table.errorCode})) > 0`
    ),
    check(
      "connector_sync_job_error_message_check",
      sql`${table.errorMessage} is null or length(trim(${table.errorMessage})) > 0`
    ),
    check(
      "connector_sync_job_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    check(
      "connector_sync_job_status_timestamps_check",
      sql`(${table.status} = 'running' and ${table.completedAt} is null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'completed' and ${table.completedAt} is not null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'failed' and ${table.failedAt} is not null and ${table.completedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'canceled' and ${table.canceledAt} is not null and ${table.completedAt} is null and ${table.failedAt} is null)`
    ),
    check(
      "connector_sync_job_failed_error_check",
      sql`${table.status} <> 'failed' or ${table.errorMessage} is not null`
    ),
    index("connector_sync_job_connection_status_idx").on(table.connectionId, table.status),
    index("connector_sync_job_organization_status_idx").on(
      table.organizationId,
      table.status,
      table.createdAt
    ),
    index("connector_sync_job_provider_idx").on(table.organizationId, table.providerId),
    foreignKey({
      columns: [table.connectionId, table.organizationId],
      foreignColumns: [connectorConnection.id, connectorConnection.organizationId],
      name: "connector_sync_job_connection_organization_fk",
    }).onDelete("cascade"),
    uniqueIndex("connector_sync_job_organization_id_unique").on(table.id, table.organizationId),
  ]
)

export const connectorSyncCursor = pgTable(
  "connector_sync_cursor",
  {
    id: text("id").primaryKey(),
    connectionId: text("connection_id")
      .notNull()
      .references(() => connectorConnection.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    providerId: text("provider_id").$type<ConnectorProviderId>().notNull(),
    cursorKey: text("cursor_key").notNull(),
    cursorValueJson: jsonb("cursor_value_json").$type<ConnectorJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "connector_sync_cursor_provider_id_check",
      columnInValues(table.providerId, connectorProviderIdValues)
    ),
    check("connector_sync_cursor_key_check", sql`length(trim(${table.cursorKey})) > 0`),
    check(
      "connector_sync_cursor_value_json_check",
      sql`${table.cursorValueJson} is null or jsonb_typeof(${table.cursorValueJson}) = 'object'`
    ),
    index("connector_sync_cursor_organization_idx").on(table.organizationId, table.providerId),
    uniqueIndex("connector_sync_cursor_connection_key_unique").on(
      table.connectionId,
      table.cursorKey
    ),
  ]
)

export const connectorExternalResource = pgTable(
  "connector_external_resource",
  {
    id: text("id").primaryKey(),
    connectionId: text("connection_id")
      .notNull()
      .references(() => connectorConnection.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    providerId: text("provider_id").$type<ConnectorProviderId>().notNull(),
    providerResourceId: text("provider_resource_id").notNull(),
    resourceType: text("resource_type").notNull(),
    displayName: text("display_name").notNull(),
    mimeType: text("mime_type"),
    parentProviderResourceId: text("parent_provider_resource_id"),
    webUrl: text("web_url"),
    checksumSha256: text("checksum_sha256"),
    providerVersion: text("provider_version"),
    byteSize: bigint("byte_size", { mode: "number" }),
    status: text("status").$type<ConnectorExternalResourceStatus>().notNull().default("active"),
    providerModifiedAt: timestamp("provider_modified_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    metadataJson: jsonb("metadata_json").$type<ConnectorJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "connector_external_resource_provider_id_check",
      columnInValues(table.providerId, connectorProviderIdValues)
    ),
    check(
      "connector_external_resource_status_check",
      columnInValues(table.status, connectorExternalResourceStatusValues)
    ),
    check(
      "connector_external_resource_provider_resource_id_check",
      sql`length(trim(${table.providerResourceId})) > 0`
    ),
    check(
      "connector_external_resource_resource_type_check",
      sql`length(trim(${table.resourceType})) > 0`
    ),
    check(
      "connector_external_resource_display_name_check",
      sql`length(trim(${table.displayName})) > 0`
    ),
    check(
      "connector_external_resource_mime_type_check",
      sql`${table.mimeType} is null or length(trim(${table.mimeType})) > 0`
    ),
    check(
      "connector_external_resource_parent_provider_resource_id_check",
      sql`${table.parentProviderResourceId} is null or length(trim(${table.parentProviderResourceId})) > 0`
    ),
    check(
      "connector_external_resource_web_url_check",
      sql`${table.webUrl} is null or length(trim(${table.webUrl})) > 0`
    ),
    check(
      "connector_external_resource_checksum_sha256_check",
      sql`${table.checksumSha256} is null or length(trim(${table.checksumSha256})) > 0`
    ),
    check(
      "connector_external_resource_provider_version_check",
      sql`${table.providerVersion} is null or length(trim(${table.providerVersion})) > 0`
    ),
    check(
      "connector_external_resource_byte_size_check",
      sql`${table.byteSize} is null or ${table.byteSize} >= 0`
    ),
    check(
      "connector_external_resource_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    index("connector_external_resource_organization_status_idx").on(
      table.organizationId,
      table.status,
      table.updatedAt
    ),
    index("connector_external_resource_connection_status_idx").on(table.connectionId, table.status),
    index("connector_external_resource_provider_idx").on(
      table.organizationId,
      table.providerId,
      table.providerResourceId
    ),
    uniqueIndex("connector_external_resource_connection_provider_unique").on(
      table.connectionId,
      table.providerResourceId
    ),
    uniqueIndex("connector_external_resource_organization_id_unique").on(
      table.id,
      table.organizationId
    ),
  ]
)

export const connectorExternalArtifact = pgTable(
  "connector_external_artifact",
  {
    id: text("id").primaryKey(),
    externalResourceId: text("external_resource_id")
      .notNull()
      .references(() => connectorExternalResource.id, { onDelete: "cascade" }),
    connectionId: text("connection_id")
      .notNull()
      .references(() => connectorConnection.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    providerId: text("provider_id").$type<ConnectorProviderId>().notNull(),
    syncJobId: text("sync_job_id").references(() => connectorSyncJob.id, {
      onDelete: "set null",
    }),
    kind: text("kind").$type<ConnectorExternalArtifactKind>().notNull(),
    status: text("status").$type<ConnectorExternalArtifactStatus>().notNull().default("available"),
    contentType: text("content_type").notNull(),
    originalFilename: text("original_filename"),
    byteSize: bigint("byte_size", { mode: "number" }).notNull().default(0),
    checksumSha256: text("checksum_sha256"),
    providerVersion: text("provider_version"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    metadataJson: jsonb("metadata_json").$type<ConnectorJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "connector_external_artifact_provider_id_check",
      columnInValues(table.providerId, connectorProviderIdValues)
    ),
    check(
      "connector_external_artifact_kind_check",
      columnInValues(table.kind, connectorExternalArtifactKindValues)
    ),
    check(
      "connector_external_artifact_status_check",
      columnInValues(table.status, connectorExternalArtifactStatusValues)
    ),
    check(
      "connector_external_artifact_content_type_check",
      sql`length(trim(${table.contentType})) > 0`
    ),
    check(
      "connector_external_artifact_original_filename_check",
      sql`${table.originalFilename} is null or length(trim(${table.originalFilename})) > 0`
    ),
    check("connector_external_artifact_byte_size_check", sql`${table.byteSize} >= 0`),
    check(
      "connector_external_artifact_checksum_sha256_check",
      sql`${table.checksumSha256} is null or length(trim(${table.checksumSha256})) > 0`
    ),
    check(
      "connector_external_artifact_provider_version_check",
      sql`${table.providerVersion} is null or length(trim(${table.providerVersion})) > 0`
    ),
    check(
      "connector_external_artifact_error_code_check",
      sql`${table.errorCode} is null or length(trim(${table.errorCode})) > 0`
    ),
    check(
      "connector_external_artifact_error_message_check",
      sql`${table.errorMessage} is null or length(trim(${table.errorMessage})) > 0`
    ),
    check(
      "connector_external_artifact_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    check(
      "connector_external_artifact_failed_error_check",
      sql`${table.status} <> 'failed' or ${table.errorMessage} is not null`
    ),
    index("connector_external_artifact_resource_idx").on(table.externalResourceId),
    index("connector_external_artifact_connection_idx").on(table.connectionId, table.createdAt),
    index("connector_external_artifact_organization_status_idx").on(
      table.organizationId,
      table.status,
      table.createdAt
    ),
    index("connector_external_artifact_sync_job_idx").on(table.syncJobId),
    index("connector_external_artifact_provider_idx").on(table.organizationId, table.providerId),
  ]
)

export type ConnectorConnection = InferSelectModel<typeof connectorConnection>
export type ConnectorConnectionInsert = InferInsertModel<typeof connectorConnection>
export type ConnectorSyncJob = InferSelectModel<typeof connectorSyncJob>
export type ConnectorSyncJobInsert = InferInsertModel<typeof connectorSyncJob>
export type ConnectorSyncCursor = InferSelectModel<typeof connectorSyncCursor>
export type ConnectorSyncCursorInsert = InferInsertModel<typeof connectorSyncCursor>
export type ConnectorExternalResource = InferSelectModel<typeof connectorExternalResource>
export type ConnectorExternalResourceInsert = InferInsertModel<typeof connectorExternalResource>
export type ConnectorExternalArtifact = InferSelectModel<typeof connectorExternalArtifact>
export type ConnectorExternalArtifactInsert = InferInsertModel<typeof connectorExternalArtifact>
