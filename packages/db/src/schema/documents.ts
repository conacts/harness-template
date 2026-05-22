import { sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import {
  bigint,
  check,
  index,
  integer,
  text,
  timestamp,
  uniqueIndex,
  pgTable,
} from "drizzle-orm/pg-core"

import { organization } from "./organizations.js"
import { storageObject } from "./storage-objects.js"
import { user } from "./users.js"
import { columnInValues } from "./vocabulary.js"

export const documentSourceTypeValues = [
  "upload",
  "pasted_text",
  "fixture",
  "connector",
  "generated",
] as const
export const documentStatusValues = ["active", "archived", "deleted"] as const
export const documentVersionStatusValues = ["pending", "available", "failed", "deleted"] as const
export const documentParseRunStatusValues = ["pending", "running", "completed", "failed"] as const
export const documentSourceSpanKindValues = [
  "text_offset",
  "page",
  "row",
  "cell",
  "bounding_box",
] as const

type DocumentSourceType = (typeof documentSourceTypeValues)[number]
type DocumentStatus = (typeof documentStatusValues)[number]
type DocumentVersionStatus = (typeof documentVersionStatusValues)[number]
type DocumentParseRunStatus = (typeof documentParseRunStatusValues)[number]
type DocumentSourceSpanKind = (typeof documentSourceSpanKindValues)[number]

export const document = pgTable(
  "document",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    sourceType: text("source_type").$type<DocumentSourceType>().notNull(),
    status: text("status").$type<DocumentStatus>().notNull().default("active"),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("document_source_type_check", columnInValues(table.sourceType, documentSourceTypeValues)),
    check("document_status_check", columnInValues(table.status, documentStatusValues)),
    check("document_title_check", sql`length(trim(${table.title})) > 0`),
    check(
      "document_description_check",
      sql`${table.description} is null or length(trim(${table.description})) > 0`
    ),
    index("document_organization_id_idx").on(table.organizationId),
    index("document_created_by_user_id_idx").on(table.createdByUserId),
    index("document_status_idx").on(table.organizationId, table.status),
  ]
)

export const documentVersion = pgTable(
  "document_version",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    sourceType: text("source_type").$type<DocumentSourceType>().notNull(),
    status: text("status").$type<DocumentVersionStatus>().notNull().default("available"),
    storageObjectId: text("storage_object_id").references(() => storageObject.id, {
      onDelete: "set null",
    }),
    contentType: text("content_type").notNull(),
    originalFilename: text("original_filename"),
    byteSize: bigint("byte_size", { mode: "number" }).notNull().default(0),
    checksumSha256: text("checksum_sha256"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("document_version_number_check", sql`${table.versionNumber} > 0`),
    check(
      "document_version_source_type_check",
      columnInValues(table.sourceType, documentSourceTypeValues)
    ),
    check(
      "document_version_status_check",
      columnInValues(table.status, documentVersionStatusValues)
    ),
    check("document_version_content_type_check", sql`length(trim(${table.contentType})) > 0`),
    check("document_version_byte_size_check", sql`${table.byteSize} >= 0`),
    check(
      "document_version_original_filename_check",
      sql`${table.originalFilename} is null or length(trim(${table.originalFilename})) > 0`
    ),
    index("document_version_document_id_idx").on(table.documentId),
    index("document_version_organization_id_idx").on(table.organizationId),
    index("document_version_storage_object_id_idx").on(table.storageObjectId),
    uniqueIndex("document_version_document_id_number_unique").on(
      table.documentId,
      table.versionNumber
    ),
  ]
)

export const documentParseRun = pgTable(
  "document_parse_run",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    documentVersionId: text("document_version_id")
      .notNull()
      .references(() => documentVersion.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    parserType: text("parser_type").notNull(),
    status: text("status").$type<DocumentParseRunStatus>().notNull().default("pending"),
    chunkCount: integer("chunk_count").notNull().default(0),
    errorMessage: text("error_message"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("document_parse_run_parser_type_check", sql`length(trim(${table.parserType})) > 0`),
    check(
      "document_parse_run_status_check",
      columnInValues(table.status, documentParseRunStatusValues)
    ),
    check("document_parse_run_chunk_count_check", sql`${table.chunkCount} >= 0`),
    check(
      "document_parse_run_error_message_check",
      sql`${table.errorMessage} is null or length(trim(${table.errorMessage})) > 0`
    ),
    index("document_parse_run_document_id_idx").on(table.documentId),
    index("document_parse_run_document_version_id_idx").on(table.documentVersionId),
    index("document_parse_run_organization_id_idx").on(table.organizationId),
    index("document_parse_run_status_idx").on(table.organizationId, table.status),
  ]
)

export const documentChunk = pgTable(
  "document_chunk",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    documentVersionId: text("document_version_id")
      .notNull()
      .references(() => documentVersion.id, { onDelete: "cascade" }),
    documentParseRunId: text("document_parse_run_id")
      .notNull()
      .references(() => documentParseRun.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    contentText: text("content_text").notNull(),
    contentHash: text("content_hash"),
    tokenCount: integer("token_count"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("document_chunk_index_check", sql`${table.chunkIndex} >= 0`),
    check("document_chunk_content_text_check", sql`length(trim(${table.contentText})) > 0`),
    check(
      "document_chunk_content_hash_check",
      sql`${table.contentHash} is null or length(trim(${table.contentHash})) > 0`
    ),
    check(
      "document_chunk_token_count_check",
      sql`${table.tokenCount} is null or ${table.tokenCount} >= 0`
    ),
    index("document_chunk_document_id_idx").on(table.documentId),
    index("document_chunk_document_version_id_idx").on(table.documentVersionId),
    index("document_chunk_document_parse_run_id_idx").on(table.documentParseRunId),
    index("document_chunk_organization_id_idx").on(table.organizationId),
    uniqueIndex("document_chunk_parse_run_index_unique").on(
      table.documentParseRunId,
      table.chunkIndex
    ),
  ]
)

export const documentSourceSpan = pgTable(
  "document_source_span",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    documentVersionId: text("document_version_id")
      .notNull()
      .references(() => documentVersion.id, { onDelete: "cascade" }),
    documentChunkId: text("document_chunk_id")
      .notNull()
      .references(() => documentChunk.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    spanKind: text("span_kind").$type<DocumentSourceSpanKind>().notNull(),
    startOffset: integer("start_offset"),
    endOffset: integer("end_offset"),
    pageNumber: integer("page_number"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "document_source_span_kind_check",
      columnInValues(table.spanKind, documentSourceSpanKindValues)
    ),
    check(
      "document_source_span_offsets_check",
      sql`(${table.startOffset} is null and ${table.endOffset} is null) or (${table.startOffset} is not null and ${table.endOffset} is not null and ${table.startOffset} >= 0 and ${table.endOffset} > ${table.startOffset})`
    ),
    check(
      "document_source_span_page_number_check",
      sql`${table.pageNumber} is null or ${table.pageNumber} > 0`
    ),
    index("document_source_span_document_id_idx").on(table.documentId),
    index("document_source_span_document_version_id_idx").on(table.documentVersionId),
    index("document_source_span_document_chunk_id_idx").on(table.documentChunkId),
    index("document_source_span_organization_id_idx").on(table.organizationId),
  ]
)

export type Document = InferSelectModel<typeof document>
export type DocumentInsert = InferInsertModel<typeof document>
export type DocumentVersion = InferSelectModel<typeof documentVersion>
export type DocumentVersionInsert = InferInsertModel<typeof documentVersion>
export type DocumentParseRun = InferSelectModel<typeof documentParseRun>
export type DocumentParseRunInsert = InferInsertModel<typeof documentParseRun>
export type DocumentChunk = InferSelectModel<typeof documentChunk>
export type DocumentChunkInsert = InferInsertModel<typeof documentChunk>
export type DocumentSourceSpan = InferSelectModel<typeof documentSourceSpan>
export type DocumentSourceSpanInsert = InferInsertModel<typeof documentSourceSpan>
