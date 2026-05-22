import { sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import {
  check,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  type AnyPgColumn,
  pgTable,
} from "drizzle-orm/pg-core"

import { aiGeneration } from "./ai-generations.js"
import { document, documentChunk, documentSourceSpan } from "./documents.js"
import { organization } from "./organizations.js"
import { storageObject } from "./storage-objects.js"
import { user } from "./users.js"
import { workspace } from "./workspaces.js"

export type ConversationStatus = "active" | "archived"
export type ConversationVisibility = "private" | "organization"
export type ConversationOrigin = "user" | "agent" | "workflow" | "system"
export type ConversationActorType = "user" | "api_key" | "agent" | "system" | "workflow"
export type ConversationParticipantType = "user" | "assistant" | "agent" | "system"
export type ConversationMessageRole = "user" | "assistant" | "system" | "agent" | "tool"
export type ConversationMessageSource = "human" | "ai" | "agent" | "system" | "tool"
export type ConversationStreamStatus = "pending" | "streaming" | "completed" | "failed" | "canceled"
export type ConversationJsonObject = Readonly<Record<string, unknown>>
export type ConversationMessagePartsJson = readonly ConversationJsonObject[]

export const conversation = pgTable(
  "conversation",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    forkedFromConversationId: text("forked_from_conversation_id").references(
      (): AnyPgColumn => conversation.id,
      { onDelete: "set null" }
    ),
    title: text("title").notNull(),
    status: text("status").$type<ConversationStatus>().notNull().default("active"),
    visibility: text("visibility").$type<ConversationVisibility>().notNull().default("private"),
    origin: text("origin").$type<ConversationOrigin>().notNull().default("user"),
    createdByActorType: text("created_by_actor_type").$type<ConversationActorType>().notNull(),
    createdByActorId: text("created_by_actor_id"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("conversation_title_check", sql`length(trim(${table.title})) > 0`),
    check("conversation_status_check", sql`${table.status} in ('active', 'archived')`),
    check("conversation_visibility_check", sql`${table.visibility} in ('private', 'organization')`),
    check(
      "conversation_origin_check",
      sql`${table.origin} in ('user', 'agent', 'workflow', 'system')`
    ),
    check(
      "conversation_created_by_actor_type_check",
      sql`${table.createdByActorType} in ('user', 'api_key', 'agent', 'system', 'workflow')`
    ),
    check(
      "conversation_created_by_actor_id_check",
      sql`${table.createdByActorId} is null or length(trim(${table.createdByActorId})) > 0`
    ),
    check(
      "conversation_archived_at_check",
      sql`(${table.status} = 'archived' and ${table.archivedAt} is not null) or (${table.status} = 'active' and ${table.archivedAt} is null)`
    ),
    index("conversation_organization_created_at_idx").on(table.organizationId, table.createdAt),
    index("conversation_owner_user_created_at_idx").on(table.ownerUserId, table.createdAt),
    index("conversation_workspace_id_idx").on(table.workspaceId),
    index("conversation_visibility_idx").on(table.organizationId, table.visibility),
    index("conversation_forked_from_conversation_id_idx").on(table.forkedFromConversationId),
  ]
)

export const conversationParticipant = pgTable(
  "conversation_participant",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    participantType: text("participant_type").$type<ConversationParticipantType>().notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    agentProfileId: text("agent_profile_id"),
    displayName: text("display_name"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    leftAt: timestamp("left_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "conversation_participant_type_check",
      sql`${table.participantType} in ('user', 'assistant', 'agent', 'system')`
    ),
    check(
      "conversation_participant_agent_profile_id_check",
      sql`${table.agentProfileId} is null or length(trim(${table.agentProfileId})) > 0`
    ),
    check(
      "conversation_participant_identity_check",
      sql`(${table.participantType} = 'user' and ${table.userId} is not null and ${table.agentProfileId} is null) or (${table.participantType} = 'agent' and ${table.agentProfileId} is not null and ${table.userId} is null) or (${table.participantType} in ('assistant', 'system') and ${table.userId} is null and ${table.agentProfileId} is null)`
    ),
    check(
      "conversation_participant_display_name_check",
      sql`${table.displayName} is null or length(trim(${table.displayName})) > 0`
    ),
    check(
      "conversation_participant_left_at_check",
      sql`${table.leftAt} is null or ${table.leftAt} >= ${table.joinedAt}`
    ),
    index("conversation_participant_conversation_id_idx").on(table.conversationId),
    index("conversation_participant_organization_id_idx").on(table.organizationId),
    index("conversation_participant_workspace_id_idx").on(table.workspaceId),
    index("conversation_participant_user_id_idx").on(table.userId),
    index("conversation_participant_type_idx").on(table.conversationId, table.participantType),
  ]
)

export const conversationMessage = pgTable(
  "conversation_message",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    role: text("role").$type<ConversationMessageRole>().notNull(),
    source: text("source").$type<ConversationMessageSource>().notNull(),
    partsJson: jsonb("parts_json").$type<ConversationMessagePartsJson>().notNull(),
    metadataJson: jsonb("metadata_json").$type<ConversationJsonObject | null>(),
    aiGenerationId: text("ai_generation_id").references(() => aiGeneration.id, {
      onDelete: "set null",
    }),
    agentRunId: text("agent_run_id"),
    createdByActorType: text("created_by_actor_type").$type<ConversationActorType>().notNull(),
    createdByActorId: text("created_by_actor_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "conversation_message_role_check",
      sql`${table.role} in ('user', 'assistant', 'system', 'agent', 'tool')`
    ),
    check(
      "conversation_message_source_check",
      sql`${table.source} in ('human', 'ai', 'agent', 'system', 'tool')`
    ),
    check(
      "conversation_message_ai_generation_id_required_check",
      sql`${table.source} <> 'ai' or ${table.aiGenerationId} is not null`
    ),
    check(
      "conversation_message_agent_run_id_required_check",
      sql`${table.source} not in ('agent', 'tool') or ${table.agentRunId} is not null`
    ),
    check(
      "conversation_message_role_source_check",
      sql`(${table.source} = 'human' and ${table.role} = 'user') or (${table.source} = 'ai' and ${table.role} = 'assistant') or (${table.source} = 'agent' and ${table.role} in ('agent', 'assistant')) or (${table.source} = 'system' and ${table.role} = 'system') or (${table.source} = 'tool' and ${table.role} = 'tool')`
    ),
    check(
      "conversation_message_parts_json_check",
      sql`jsonb_typeof(${table.partsJson}) = 'array' and jsonb_array_length(${table.partsJson}) > 0`
    ),
    check(
      "conversation_message_agent_run_id_check",
      sql`${table.agentRunId} is null or length(trim(${table.agentRunId})) > 0`
    ),
    check(
      "conversation_message_created_by_actor_type_check",
      sql`${table.createdByActorType} in ('user', 'api_key', 'agent', 'system', 'workflow')`
    ),
    check(
      "conversation_message_created_by_actor_id_check",
      sql`${table.createdByActorId} is null or length(trim(${table.createdByActorId})) > 0`
    ),
    index("conversation_message_conversation_created_at_idx").on(
      table.conversationId,
      table.createdAt
    ),
    index("conversation_message_organization_created_at_idx").on(
      table.organizationId,
      table.createdAt
    ),
    index("conversation_message_workspace_id_idx").on(table.workspaceId),
    index("conversation_message_ai_generation_id_idx").on(table.aiGenerationId),
    index("conversation_message_agent_run_id_idx").on(table.agentRunId),
  ]
)

export const conversationMessageAttachment = pgTable(
  "conversation_message_attachment",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    conversationMessageId: text("conversation_message_id")
      .notNull()
      .references(() => conversationMessage.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    storageObjectId: text("storage_object_id").references(() => storageObject.id, {
      onDelete: "set null",
    }),
    label: text("label"),
    metadataJson: jsonb("metadata_json").$type<ConversationJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "conversation_message_attachment_resource_type_check",
      sql`length(trim(${table.resourceType})) > 0`
    ),
    check(
      "conversation_message_attachment_resource_id_check",
      sql`length(trim(${table.resourceId})) > 0`
    ),
    check(
      "conversation_message_attachment_label_check",
      sql`${table.label} is null or length(trim(${table.label})) > 0`
    ),
    index("conversation_message_attachment_conversation_id_idx").on(table.conversationId),
    index("conversation_message_attachment_message_id_idx").on(table.conversationMessageId),
    index("conversation_message_attachment_organization_id_idx").on(table.organizationId),
    index("conversation_message_attachment_workspace_id_idx").on(table.workspaceId),
    index("conversation_message_attachment_storage_object_id_idx").on(table.storageObjectId),
    index("conversation_message_attachment_resource_idx").on(table.resourceType, table.resourceId),
  ]
)

export const conversationMessageCitation = pgTable(
  "conversation_message_citation",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    conversationMessageId: text("conversation_message_id")
      .notNull()
      .references(() => conversationMessage.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    partIndex: integer("part_index"),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    documentId: text("document_id").references(() => document.id, {
      onDelete: "set null",
    }),
    documentChunkId: text("document_chunk_id").references(() => documentChunk.id, {
      onDelete: "set null",
    }),
    documentSourceSpanId: text("document_source_span_id").references(() => documentSourceSpan.id, {
      onDelete: "set null",
    }),
    quoteHash: text("quote_hash"),
    metadataJson: jsonb("metadata_json").$type<ConversationJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "conversation_message_citation_part_index_check",
      sql`${table.partIndex} is null or ${table.partIndex} >= 0`
    ),
    check(
      "conversation_message_citation_resource_type_check",
      sql`length(trim(${table.resourceType})) > 0`
    ),
    check(
      "conversation_message_citation_resource_id_check",
      sql`length(trim(${table.resourceId})) > 0`
    ),
    check(
      "conversation_message_citation_quote_hash_check",
      sql`${table.quoteHash} is null or length(trim(${table.quoteHash})) > 0`
    ),
    index("conversation_message_citation_conversation_id_idx").on(table.conversationId),
    index("conversation_message_citation_message_id_idx").on(table.conversationMessageId),
    index("conversation_message_citation_organization_id_idx").on(table.organizationId),
    index("conversation_message_citation_workspace_id_idx").on(table.workspaceId),
    index("conversation_message_citation_resource_idx").on(table.resourceType, table.resourceId),
    index("conversation_message_citation_document_id_idx").on(table.documentId),
    index("conversation_message_citation_document_chunk_id_idx").on(table.documentChunkId),
    index("conversation_message_citation_document_source_span_id_idx").on(
      table.documentSourceSpanId
    ),
  ]
)

export const conversationStream = pgTable(
  "conversation_stream",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    status: text("status").$type<ConversationStreamStatus>().notNull().default("pending"),
    responseMessageId: text("response_message_id").references(() => conversationMessage.id, {
      onDelete: "set null",
    }),
    aiGenerationId: text("ai_generation_id").references(() => aiGeneration.id, {
      onDelete: "set null",
    }),
    agentRunId: text("agent_run_id"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "conversation_stream_status_check",
      sql`${table.status} in ('pending', 'streaming', 'completed', 'failed', 'canceled')`
    ),
    check(
      "conversation_stream_agent_run_id_check",
      sql`${table.agentRunId} is null or length(trim(${table.agentRunId})) > 0`
    ),
    check(
      "conversation_stream_error_code_check",
      sql`${table.errorCode} is null or length(trim(${table.errorCode})) > 0`
    ),
    check(
      "conversation_stream_error_message_check",
      sql`${table.errorMessage} is null or length(trim(${table.errorMessage})) > 0`
    ),
    check(
      "conversation_stream_status_timestamps_check",
      sql`(${table.status} = 'pending' and ${table.startedAt} is null and ${table.completedAt} is null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'streaming' and ${table.startedAt} is not null and ${table.completedAt} is null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'completed' and ${table.completedAt} is not null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'failed' and ${table.failedAt} is not null and ${table.completedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'canceled' and ${table.canceledAt} is not null and ${table.completedAt} is null and ${table.failedAt} is null)`
    ),
    check(
      "conversation_stream_failed_error_check",
      sql`${table.status} <> 'failed' or ${table.errorMessage} is not null`
    ),
    index("conversation_stream_conversation_status_idx").on(table.conversationId, table.status),
    index("conversation_stream_organization_status_idx").on(table.organizationId, table.status),
    index("conversation_stream_workspace_id_idx").on(table.workspaceId),
    index("conversation_stream_response_message_id_idx").on(table.responseMessageId),
    index("conversation_stream_ai_generation_id_idx").on(table.aiGenerationId),
    index("conversation_stream_agent_run_id_idx").on(table.agentRunId),
  ]
)

export type Conversation = InferSelectModel<typeof conversation>
export type ConversationInsert = InferInsertModel<typeof conversation>
export type ConversationParticipant = InferSelectModel<typeof conversationParticipant>
export type ConversationParticipantInsert = InferInsertModel<typeof conversationParticipant>
export type ConversationMessage = InferSelectModel<typeof conversationMessage>
export type ConversationMessageInsert = InferInsertModel<typeof conversationMessage>
export type ConversationMessageAttachment = InferSelectModel<typeof conversationMessageAttachment>
export type ConversationMessageAttachmentInsert = InferInsertModel<
  typeof conversationMessageAttachment
>
export type ConversationMessageCitation = InferSelectModel<typeof conversationMessageCitation>
export type ConversationMessageCitationInsert = InferInsertModel<typeof conversationMessageCitation>
export type ConversationStream = InferSelectModel<typeof conversationStream>
export type ConversationStreamInsert = InferInsertModel<typeof conversationStream>
