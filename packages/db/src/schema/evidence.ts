import { sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { check, index, integer, text, timestamp, uniqueIndex, pgTable } from "drizzle-orm/pg-core"

import { aiGeneration } from "./ai-generations.js"
import { document, documentChunk, documentSourceSpan, documentVersion } from "./documents.js"
import { organization } from "./organizations.js"
import { user } from "./users.js"
import { columnInValues } from "./vocabulary.js"
import { workspace } from "./workspaces.js"

export const evidenceClaimSupportStatusValues = [
  "unassessed",
  "supported",
  "partially_supported",
  "unsupported",
  "contradicted",
] as const
export const evidenceCitationRelationValues = ["supports", "contradicts", "related"] as const

export type EvidenceClaimSupportStatus = (typeof evidenceClaimSupportStatusValues)[number]
export type EvidenceCitationRelation = (typeof evidenceCitationRelationValues)[number]

export const evidenceClaim = pgTable(
  "evidence_claim",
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
    sourceResourceType: text("source_resource_type"),
    sourceResourceId: text("source_resource_id"),
    aiGenerationId: text("ai_generation_id").references(() => aiGeneration.id, {
      onDelete: "set null",
    }),
    claimKey: text("claim_key"),
    claimText: text("claim_text").notNull(),
    supportStatus: text("support_status")
      .$type<EvidenceClaimSupportStatus>()
      .notNull()
      .default("unassessed"),
    confidenceScore: integer("confidence_score"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("evidence_claim_text_check", sql`length(trim(${table.claimText})) > 0`),
    check(
      "evidence_claim_support_status_check",
      columnInValues(table.supportStatus, evidenceClaimSupportStatusValues)
    ),
    check(
      "evidence_claim_confidence_score_check",
      sql`${table.confidenceScore} is null or (${table.confidenceScore} >= 0 and ${table.confidenceScore} <= 100)`
    ),
    check(
      "evidence_claim_source_resource_pair_check",
      sql`(${table.sourceResourceType} is null and ${table.sourceResourceId} is null) or (${table.sourceResourceType} is not null and ${table.sourceResourceId} is not null)`
    ),
    check(
      "evidence_claim_source_resource_type_check",
      sql`${table.sourceResourceType} is null or length(trim(${table.sourceResourceType})) > 0`
    ),
    check(
      "evidence_claim_source_resource_id_check",
      sql`${table.sourceResourceId} is null or length(trim(${table.sourceResourceId})) > 0`
    ),
    check(
      "evidence_claim_key_check",
      sql`${table.claimKey} is null or length(trim(${table.claimKey})) > 0`
    ),
    index("evidence_claim_organization_created_at_idx").on(table.organizationId, table.createdAt),
    index("evidence_claim_organization_support_status_idx").on(
      table.organizationId,
      table.supportStatus
    ),
    index("evidence_claim_workspace_id_idx").on(table.workspaceId),
    index("evidence_claim_created_by_user_id_idx").on(table.createdByUserId),
    index("evidence_claim_ai_generation_id_idx").on(table.aiGenerationId),
    index("evidence_claim_source_resource_idx").on(
      table.organizationId,
      table.sourceResourceType,
      table.sourceResourceId
    ),
    uniqueIndex("evidence_claim_source_key_unique").on(
      table.organizationId,
      table.sourceResourceType,
      table.sourceResourceId,
      table.claimKey
    ),
  ]
)

export const evidenceCitation = pgTable(
  "evidence_citation",
  {
    id: text("id").primaryKey(),
    evidenceClaimId: text("evidence_claim_id")
      .notNull()
      .references(() => evidenceClaim.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    documentId: text("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    documentVersionId: text("document_version_id")
      .notNull()
      .references(() => documentVersion.id, { onDelete: "cascade" }),
    documentChunkId: text("document_chunk_id")
      .notNull()
      .references(() => documentChunk.id, { onDelete: "cascade" }),
    documentSourceSpanId: text("document_source_span_id").references(() => documentSourceSpan.id, {
      onDelete: "set null",
    }),
    aiGenerationId: text("ai_generation_id").references(() => aiGeneration.id, {
      onDelete: "set null",
    }),
    relation: text("relation").$type<EvidenceCitationRelation>().notNull(),
    quoteText: text("quote_text"),
    quoteHash: text("quote_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "evidence_citation_relation_check",
      columnInValues(table.relation, evidenceCitationRelationValues)
    ),
    check(
      "evidence_citation_quote_text_check",
      sql`${table.quoteText} is null or length(trim(${table.quoteText})) > 0`
    ),
    check(
      "evidence_citation_quote_hash_check",
      sql`${table.quoteHash} is null or length(trim(${table.quoteHash})) > 0`
    ),
    check(
      "evidence_citation_quote_hash_required_check",
      sql`${table.quoteText} is null or ${table.quoteHash} is not null`
    ),
    index("evidence_citation_claim_id_idx").on(table.evidenceClaimId),
    index("evidence_citation_organization_created_at_idx").on(
      table.organizationId,
      table.createdAt
    ),
    index("evidence_citation_workspace_id_idx").on(table.workspaceId),
    index("evidence_citation_document_id_idx").on(table.documentId),
    index("evidence_citation_document_version_id_idx").on(table.documentVersionId),
    index("evidence_citation_document_chunk_id_idx").on(table.documentChunkId),
    index("evidence_citation_document_source_span_id_idx").on(table.documentSourceSpanId),
    index("evidence_citation_ai_generation_id_idx").on(table.aiGenerationId),
    index("evidence_citation_relation_idx").on(table.organizationId, table.relation),
    uniqueIndex("evidence_citation_claim_chunk_relation_null_span_unique")
      .on(table.evidenceClaimId, table.documentChunkId, table.relation)
      .where(sql`${table.documentSourceSpanId} is null`),
    uniqueIndex("evidence_citation_claim_chunk_span_relation_unique")
      .on(table.evidenceClaimId, table.documentChunkId, table.documentSourceSpanId, table.relation)
      .where(sql`${table.documentSourceSpanId} is not null`),
  ]
)

export type EvidenceClaim = InferSelectModel<typeof evidenceClaim>
export type EvidenceClaimInsert = InferInsertModel<typeof evidenceClaim>
export type EvidenceCitation = InferSelectModel<typeof evidenceCitation>
export type EvidenceCitationInsert = InferInsertModel<typeof evidenceCitation>
