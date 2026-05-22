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
import { columnInValues } from "./vocabulary.js"
import { workspace } from "./workspaces.js"

export const chatStatusValues = ["active", "archived"] as const
export const chatVisibilityValues = ["private", "organization"] as const
export const chatOriginValues = ["user", "agent", "workflow", "system"] as const
export const chatActorTypeValues = ["user", "api_key", "agent", "system", "workflow"] as const
export const chatParticipantTypeValues = ["user", "assistant", "agent", "system"] as const
export const chatMessageRoleValues = ["user", "assistant", "system", "agent", "tool"] as const
export const chatMessageSourceValues = ["human", "ai", "agent", "system", "tool"] as const
export const chatStreamStatusValues = [
  "pending",
  "streaming",
  "completed",
  "failed",
  "canceled",
] as const

export type ChatStatus = (typeof chatStatusValues)[number]
export type ChatVisibility = (typeof chatVisibilityValues)[number]
export type ChatOrigin = (typeof chatOriginValues)[number]
export type ChatActorType = (typeof chatActorTypeValues)[number]
export type ChatParticipantType = (typeof chatParticipantTypeValues)[number]
export type ChatMessageRole = (typeof chatMessageRoleValues)[number]
export type ChatMessageSource = (typeof chatMessageSourceValues)[number]
export type ChatStreamStatus = (typeof chatStreamStatusValues)[number]
export type ChatJsonObject = Readonly<Record<string, unknown>>
export type ChatMessagePartsJson = readonly ChatJsonObject[]

export const chat = pgTable(
  "chat",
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
    forkedFromChatId: text("forked_from_chat_id").references((): AnyPgColumn => chat.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    status: text("status").$type<ChatStatus>().notNull().default("active"),
    visibility: text("visibility").$type<ChatVisibility>().notNull().default("private"),
    origin: text("origin").$type<ChatOrigin>().notNull().default("user"),
    createdByActorType: text("created_by_actor_type").$type<ChatActorType>().notNull(),
    createdByActorId: text("created_by_actor_id"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chat_title_check", sql`length(trim(${table.title})) > 0`),
    check("chat_status_check", columnInValues(table.status, chatStatusValues)),
    check("chat_visibility_check", columnInValues(table.visibility, chatVisibilityValues)),
    check("chat_origin_check", columnInValues(table.origin, chatOriginValues)),
    check(
      "chat_created_by_actor_type_check",
      columnInValues(table.createdByActorType, chatActorTypeValues)
    ),
    check(
      "chat_created_by_actor_id_check",
      sql`${table.createdByActorId} is null or length(trim(${table.createdByActorId})) > 0`
    ),
    check(
      "chat_archived_at_check",
      sql`(${table.status} = 'archived' and ${table.archivedAt} is not null) or (${table.status} = 'active' and ${table.archivedAt} is null)`
    ),
    index("chat_organization_created_at_idx").on(table.organizationId, table.createdAt),
    index("chat_owner_user_created_at_idx").on(table.ownerUserId, table.createdAt),
    index("chat_workspace_id_idx").on(table.workspaceId),
    index("chat_visibility_idx").on(table.organizationId, table.visibility),
    index("chat_forked_from_chat_id_idx").on(table.forkedFromChatId),
  ]
)

export const chatParticipant = pgTable(
  "chat_participant",
  {
    id: text("id").primaryKey(),
    chatId: text("chat_id")
      .notNull()
      .references(() => chat.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    participantType: text("participant_type").$type<ChatParticipantType>().notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    agentProfileId: text("agent_profile_id"),
    displayName: text("display_name"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    leftAt: timestamp("left_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "chat_participant_type_check",
      columnInValues(table.participantType, chatParticipantTypeValues)
    ),
    check(
      "chat_participant_agent_profile_id_check",
      sql`${table.agentProfileId} is null or length(trim(${table.agentProfileId})) > 0`
    ),
    check(
      "chat_participant_identity_check",
      sql`(${table.participantType} = 'user' and ${table.userId} is not null and ${table.agentProfileId} is null) or (${table.participantType} = 'agent' and ${table.agentProfileId} is not null and ${table.userId} is null) or (${table.participantType} in ('assistant', 'system') and ${table.userId} is null and ${table.agentProfileId} is null)`
    ),
    check(
      "chat_participant_display_name_check",
      sql`${table.displayName} is null or length(trim(${table.displayName})) > 0`
    ),
    check(
      "chat_participant_left_at_check",
      sql`${table.leftAt} is null or ${table.leftAt} >= ${table.joinedAt}`
    ),
    index("chat_participant_chat_id_idx").on(table.chatId),
    index("chat_participant_organization_id_idx").on(table.organizationId),
    index("chat_participant_workspace_id_idx").on(table.workspaceId),
    index("chat_participant_user_id_idx").on(table.userId),
    index("chat_participant_type_idx").on(table.chatId, table.participantType),
  ]
)

export const chatMessage = pgTable(
  "chat_message",
  {
    id: text("id").primaryKey(),
    chatId: text("chat_id")
      .notNull()
      .references(() => chat.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    role: text("role").$type<ChatMessageRole>().notNull(),
    source: text("source").$type<ChatMessageSource>().notNull(),
    partsJson: jsonb("parts_json").$type<ChatMessagePartsJson>().notNull(),
    metadataJson: jsonb("metadata_json").$type<ChatJsonObject | null>(),
    aiGenerationId: text("ai_generation_id").references(() => aiGeneration.id, {
      onDelete: "set null",
    }),
    agentRunId: text("agent_run_id"),
    createdByActorType: text("created_by_actor_type").$type<ChatActorType>().notNull(),
    createdByActorId: text("created_by_actor_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chat_message_role_check", columnInValues(table.role, chatMessageRoleValues)),
    check("chat_message_source_check", columnInValues(table.source, chatMessageSourceValues)),
    check(
      "chat_message_ai_generation_id_required_check",
      sql`${table.source} <> 'ai' or ${table.aiGenerationId} is not null`
    ),
    check(
      "chat_message_agent_run_id_required_check",
      sql`${table.source} not in ('agent', 'tool') or ${table.agentRunId} is not null`
    ),
    check(
      "chat_message_role_source_check",
      sql`(${table.source} = 'human' and ${table.role} = 'user') or (${table.source} = 'ai' and ${table.role} = 'assistant') or (${table.source} = 'agent' and ${table.role} in ('agent', 'assistant')) or (${table.source} = 'system' and ${table.role} = 'system') or (${table.source} = 'tool' and ${table.role} = 'tool')`
    ),
    check(
      "chat_message_parts_json_check",
      sql`jsonb_typeof(${table.partsJson}) = 'array' and jsonb_array_length(${table.partsJson}) > 0`
    ),
    check(
      "chat_message_agent_run_id_check",
      sql`${table.agentRunId} is null or length(trim(${table.agentRunId})) > 0`
    ),
    check(
      "chat_message_created_by_actor_type_check",
      columnInValues(table.createdByActorType, chatActorTypeValues)
    ),
    check(
      "chat_message_created_by_actor_id_check",
      sql`${table.createdByActorId} is null or length(trim(${table.createdByActorId})) > 0`
    ),
    index("chat_message_chat_created_at_idx").on(table.chatId, table.createdAt),
    index("chat_message_organization_created_at_idx").on(table.organizationId, table.createdAt),
    index("chat_message_workspace_id_idx").on(table.workspaceId),
    index("chat_message_ai_generation_id_idx").on(table.aiGenerationId),
    index("chat_message_agent_run_id_idx").on(table.agentRunId),
  ]
)

export const chatMessageAttachment = pgTable(
  "chat_message_attachment",
  {
    id: text("id").primaryKey(),
    chatId: text("chat_id")
      .notNull()
      .references(() => chat.id, { onDelete: "cascade" }),
    chatMessageId: text("chat_message_id")
      .notNull()
      .references(() => chatMessage.id, { onDelete: "cascade" }),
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
    metadataJson: jsonb("metadata_json").$type<ChatJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "chat_message_attachment_resource_type_check",
      sql`length(trim(${table.resourceType})) > 0`
    ),
    check("chat_message_attachment_resource_id_check", sql`length(trim(${table.resourceId})) > 0`),
    check(
      "chat_message_attachment_label_check",
      sql`${table.label} is null or length(trim(${table.label})) > 0`
    ),
    index("chat_message_attachment_chat_id_idx").on(table.chatId),
    index("chat_message_attachment_message_id_idx").on(table.chatMessageId),
    index("chat_message_attachment_organization_id_idx").on(table.organizationId),
    index("chat_message_attachment_workspace_id_idx").on(table.workspaceId),
    index("chat_message_attachment_storage_object_id_idx").on(table.storageObjectId),
    index("chat_message_attachment_resource_idx").on(table.resourceType, table.resourceId),
  ]
)

export const chatMessageCitation = pgTable(
  "chat_message_citation",
  {
    id: text("id").primaryKey(),
    chatId: text("chat_id")
      .notNull()
      .references(() => chat.id, { onDelete: "cascade" }),
    chatMessageId: text("chat_message_id")
      .notNull()
      .references(() => chatMessage.id, { onDelete: "cascade" }),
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
    metadataJson: jsonb("metadata_json").$type<ChatJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "chat_message_citation_part_index_check",
      sql`${table.partIndex} is null or ${table.partIndex} >= 0`
    ),
    check(
      "chat_message_citation_resource_type_check",
      sql`length(trim(${table.resourceType})) > 0`
    ),
    check("chat_message_citation_resource_id_check", sql`length(trim(${table.resourceId})) > 0`),
    check(
      "chat_message_citation_quote_hash_check",
      sql`${table.quoteHash} is null or length(trim(${table.quoteHash})) > 0`
    ),
    index("chat_message_citation_chat_id_idx").on(table.chatId),
    index("chat_message_citation_message_id_idx").on(table.chatMessageId),
    index("chat_message_citation_organization_id_idx").on(table.organizationId),
    index("chat_message_citation_workspace_id_idx").on(table.workspaceId),
    index("chat_message_citation_resource_idx").on(table.resourceType, table.resourceId),
    index("chat_message_citation_document_id_idx").on(table.documentId),
    index("chat_message_citation_document_chunk_id_idx").on(table.documentChunkId),
    index("chat_message_citation_document_source_span_id_idx").on(table.documentSourceSpanId),
  ]
)

export const chatStream = pgTable(
  "chat_stream",
  {
    id: text("id").primaryKey(),
    chatId: text("chat_id")
      .notNull()
      .references(() => chat.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    status: text("status").$type<ChatStreamStatus>().notNull().default("pending"),
    responseMessageId: text("response_message_id").references(() => chatMessage.id, {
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
    check("chat_stream_status_check", columnInValues(table.status, chatStreamStatusValues)),
    check(
      "chat_stream_agent_run_id_check",
      sql`${table.agentRunId} is null or length(trim(${table.agentRunId})) > 0`
    ),
    check(
      "chat_stream_error_code_check",
      sql`${table.errorCode} is null or length(trim(${table.errorCode})) > 0`
    ),
    check(
      "chat_stream_error_message_check",
      sql`${table.errorMessage} is null or length(trim(${table.errorMessage})) > 0`
    ),
    check(
      "chat_stream_status_timestamps_check",
      sql`(${table.status} = 'pending' and ${table.startedAt} is null and ${table.completedAt} is null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'streaming' and ${table.startedAt} is not null and ${table.completedAt} is null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'completed' and ${table.completedAt} is not null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'failed' and ${table.failedAt} is not null and ${table.completedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'canceled' and ${table.canceledAt} is not null and ${table.completedAt} is null and ${table.failedAt} is null)`
    ),
    check(
      "chat_stream_failed_error_check",
      sql`${table.status} <> 'failed' or ${table.errorMessage} is not null`
    ),
    index("chat_stream_chat_status_idx").on(table.chatId, table.status),
    index("chat_stream_organization_status_idx").on(table.organizationId, table.status),
    index("chat_stream_workspace_id_idx").on(table.workspaceId),
    index("chat_stream_response_message_id_idx").on(table.responseMessageId),
    index("chat_stream_ai_generation_id_idx").on(table.aiGenerationId),
    index("chat_stream_agent_run_id_idx").on(table.agentRunId),
  ]
)

export type Chat = InferSelectModel<typeof chat>
export type ChatInsert = InferInsertModel<typeof chat>
export type ChatParticipant = InferSelectModel<typeof chatParticipant>
export type ChatParticipantInsert = InferInsertModel<typeof chatParticipant>
export type ChatMessage = InferSelectModel<typeof chatMessage>
export type ChatMessageInsert = InferInsertModel<typeof chatMessage>
export type ChatMessageAttachment = InferSelectModel<typeof chatMessageAttachment>
export type ChatMessageAttachmentInsert = InferInsertModel<typeof chatMessageAttachment>
export type ChatMessageCitation = InferSelectModel<typeof chatMessageCitation>
export type ChatMessageCitationInsert = InferInsertModel<typeof chatMessageCitation>
export type ChatStream = InferSelectModel<typeof chatStream>
export type ChatStreamInsert = InferInsertModel<typeof chatStream>
