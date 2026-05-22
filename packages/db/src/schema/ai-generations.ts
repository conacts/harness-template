import { sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { check, index, integer, jsonb, text, timestamp, pgTable } from "drizzle-orm/pg-core"

import { organization } from "./organizations.js"
import { user } from "./users.js"
import { columnInValues } from "./vocabulary.js"
import { workspace } from "./workspaces.js"

export const aiGenerationOperationKindValues = ["generate_text", "generate_object"] as const
export const aiGenerationModeValues = ["fake", "recorded", "live"] as const
export const aiGenerationStatusValues = ["pending", "completed", "failed"] as const

export type AiGenerationOperationKind = (typeof aiGenerationOperationKindValues)[number]
export type AiGenerationMode = (typeof aiGenerationModeValues)[number]
export type AiGenerationStatus = (typeof aiGenerationStatusValues)[number]
export type AiGenerationMetadata = Readonly<Record<string, unknown>>

export const aiGeneration = pgTable(
  "ai_generations",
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
    operationKind: text("operation_kind").$type<AiGenerationOperationKind>().notNull(),
    status: text("status").$type<AiGenerationStatus>().notNull().default("pending"),
    mode: text("mode").$type<AiGenerationMode>().notNull().default("fake"),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    modelProfile: text("model_profile").notNull(),
    promptId: text("prompt_id"),
    promptVersion: text("prompt_version"),
    workflowRunId: text("workflow_run_id"),
    requestId: text("request_id"),
    correlationId: text("correlation_id"),
    idempotencyKey: text("idempotency_key"),
    inputHash: text("input_hash"),
    outputHash: text("output_hash"),
    redactedInputJson: jsonb("redacted_input_json").$type<AiGenerationMetadata | null>(),
    redactedOutputJson: jsonb("redacted_output_json").$type<AiGenerationMetadata | null>(),
    providerMetadataJson: jsonb("provider_metadata_json").$type<AiGenerationMetadata | null>(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    totalTokens: integer("total_tokens"),
    latencyMs: integer("latency_ms"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "ai_generations_operation_kind_check",
      columnInValues(table.operationKind, aiGenerationOperationKindValues)
    ),
    check("ai_generations_status_check", columnInValues(table.status, aiGenerationStatusValues)),
    check("ai_generations_mode_check", columnInValues(table.mode, aiGenerationModeValues)),
    check("ai_generations_provider_check", sql`length(trim(${table.provider})) > 0`),
    check("ai_generations_model_check", sql`length(trim(${table.model})) > 0`),
    check("ai_generations_model_profile_check", sql`length(trim(${table.modelProfile})) > 0`),
    check(
      "ai_generations_prompt_id_check",
      sql`${table.promptId} is null or length(trim(${table.promptId})) > 0`
    ),
    check(
      "ai_generations_prompt_version_check",
      sql`${table.promptVersion} is null or length(trim(${table.promptVersion})) > 0`
    ),
    check(
      "ai_generations_workflow_run_id_check",
      sql`${table.workflowRunId} is null or length(trim(${table.workflowRunId})) > 0`
    ),
    check(
      "ai_generations_request_id_check",
      sql`${table.requestId} is null or length(trim(${table.requestId})) > 0`
    ),
    check(
      "ai_generations_correlation_id_check",
      sql`${table.correlationId} is null or length(trim(${table.correlationId})) > 0`
    ),
    check(
      "ai_generations_idempotency_key_check",
      sql`${table.idempotencyKey} is null or length(trim(${table.idempotencyKey})) > 0`
    ),
    check(
      "ai_generations_input_hash_check",
      sql`${table.inputHash} is null or length(trim(${table.inputHash})) > 0`
    ),
    check(
      "ai_generations_output_hash_check",
      sql`${table.outputHash} is null or length(trim(${table.outputHash})) > 0`
    ),
    check(
      "ai_generations_input_tokens_check",
      sql`${table.inputTokens} is null or ${table.inputTokens} >= 0`
    ),
    check(
      "ai_generations_output_tokens_check",
      sql`${table.outputTokens} is null or ${table.outputTokens} >= 0`
    ),
    check(
      "ai_generations_total_tokens_check",
      sql`${table.totalTokens} is null or ${table.totalTokens} >= 0`
    ),
    check(
      "ai_generations_latency_ms_check",
      sql`${table.latencyMs} is null or ${table.latencyMs} >= 0`
    ),
    check(
      "ai_generations_error_code_check",
      sql`${table.errorCode} is null or length(trim(${table.errorCode})) > 0`
    ),
    check(
      "ai_generations_error_message_check",
      sql`${table.errorMessage} is null or length(trim(${table.errorMessage})) > 0`
    ),
    check(
      "ai_generations_status_timestamps_check",
      sql`(${table.status} = 'pending' and ${table.completedAt} is null and ${table.failedAt} is null) or (${table.status} = 'completed' and ${table.completedAt} is not null and ${table.failedAt} is null) or (${table.status} = 'failed' and ${table.failedAt} is not null and ${table.completedAt} is null)`
    ),
    check(
      "ai_generations_failed_error_check",
      sql`${table.status} <> 'failed' or ${table.errorMessage} is not null`
    ),
    index("ai_generations_organization_created_at_idx").on(table.organizationId, table.createdAt),
    index("ai_generations_organization_status_idx").on(table.organizationId, table.status),
    index("ai_generations_workspace_id_idx").on(table.workspaceId),
    index("ai_generations_created_by_user_id_idx").on(table.createdByUserId),
    index("ai_generations_workflow_run_id_idx").on(table.organizationId, table.workflowRunId),
    index("ai_generations_correlation_id_idx").on(table.organizationId, table.correlationId),
    index("ai_generations_idempotency_key_idx").on(table.organizationId, table.idempotencyKey),
  ]
)

export type AiGeneration = InferSelectModel<typeof aiGeneration>
export type AiGenerationInsert = InferInsertModel<typeof aiGeneration>
