import { sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  pgTable,
} from "drizzle-orm/pg-core"

import { aiGeneration } from "./ai-generations.js"
import { chat, chatMessage, chatStream } from "./chats.js"
import { document } from "./documents.js"
import { organization } from "./organizations.js"
import { storageObject } from "./storage-objects.js"
import { user } from "./users.js"
import { columnInValues } from "./vocabulary.js"
import { workspace } from "./workspaces.js"

export const agentProfileStatusValues = ["active", "archived"] as const
export const agentRunStatusValues = [
  "pending",
  "running",
  "waiting_for_approval",
  "completed",
  "failed",
  "canceled",
] as const
export const agentRunOriginValues = ["chat", "workflow", "cron", "api", "system"] as const
export const agentActorTypeValues = ["user", "api_key", "agent", "system", "workflow"] as const
export const agentRunStepKindValues = [
  "model_call",
  "tool_call",
  "tool_result",
  "approval",
  "artifact",
  "message",
  "system",
] as const
export const agentRunStepStatusValues = [
  "pending",
  "running",
  "completed",
  "failed",
  "skipped",
] as const
export const agentToolInvocationStatusValues = [
  "pending",
  "waiting_for_approval",
  "running",
  "completed",
  "failed",
  "denied",
  "canceled",
] as const
export const agentApprovalRequestStatusValues = [
  "pending",
  "approved",
  "denied",
  "expired",
  "canceled",
] as const

export type AgentProfileStatus = (typeof agentProfileStatusValues)[number]
export type AgentRunStatus = (typeof agentRunStatusValues)[number]
export type AgentRunOrigin = (typeof agentRunOriginValues)[number]
export type AgentActorType = (typeof agentActorTypeValues)[number]
export type AgentRunStepKind = (typeof agentRunStepKindValues)[number]
export type AgentRunStepStatus = (typeof agentRunStepStatusValues)[number]
export type AgentToolInvocationStatus = (typeof agentToolInvocationStatusValues)[number]
export type AgentApprovalRequestStatus = (typeof agentApprovalRequestStatusValues)[number]
export type AgentJsonObject = Readonly<Record<string, unknown>>
export type AgentStringArrayJson = readonly string[]

export const agentProfile = pgTable(
  "agent_profile",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    defaultModelProfile: text("default_model_profile").notNull(),
    instructionsVersion: text("instructions_version"),
    status: text("status").$type<AgentProfileStatus>().notNull().default("active"),
    metadataJson: jsonb("metadata_json").$type<AgentJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("agent_profile_name_check", sql`length(trim(${table.name})) > 0`),
    check("agent_profile_slug_check", sql`length(trim(${table.slug})) > 0`),
    check(
      "agent_profile_default_model_profile_check",
      sql`length(trim(${table.defaultModelProfile})) > 0`
    ),
    check(
      "agent_profile_instructions_version_check",
      sql`${table.instructionsVersion} is null or length(trim(${table.instructionsVersion})) > 0`
    ),
    check("agent_profile_status_check", columnInValues(table.status, agentProfileStatusValues)),
    check(
      "agent_profile_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    index("agent_profile_organization_id_idx").on(table.organizationId),
    uniqueIndex("agent_profile_organization_slug_unique").on(table.organizationId, table.slug),
  ]
)

export const agentRun = pgTable(
  "agent_run",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    agentProfileId: text("agent_profile_id").references(() => agentProfile.id, {
      onDelete: "set null",
    }),
    chatId: text("chat_id").references(() => chat.id, {
      onDelete: "set null",
    }),
    triggerMessageId: text("trigger_message_id").references(() => chatMessage.id, {
      onDelete: "set null",
    }),
    chatStreamId: text("chat_stream_id").references(() => chatStream.id, {
      onDelete: "set null",
    }),
    objective: text("objective").notNull(),
    status: text("status").$type<AgentRunStatus>().notNull().default("pending"),
    origin: text("origin").$type<AgentRunOrigin>().notNull(),
    initiatingActorType: text("initiating_actor_type").$type<AgentActorType>().notNull(),
    initiatingActorId: text("initiating_actor_id"),
    modelProfile: text("model_profile").notNull(),
    workflowRunId: text("workflow_run_id"),
    requestId: text("request_id"),
    correlationId: text("correlation_id"),
    idempotencyKey: text("idempotency_key"),
    allowedToolIdsJson: jsonb("allowed_tool_ids_json").$type<AgentStringArrayJson>().notNull(),
    budgetJson: jsonb("budget_json").$type<AgentJsonObject | null>(),
    policyJson: jsonb("policy_json").$type<AgentJsonObject | null>(),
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
    check("agent_run_objective_check", sql`length(trim(${table.objective})) > 0`),
    check("agent_run_status_check", columnInValues(table.status, agentRunStatusValues)),
    check("agent_run_origin_check", columnInValues(table.origin, agentRunOriginValues)),
    check(
      "agent_run_initiating_actor_type_check",
      columnInValues(table.initiatingActorType, agentActorTypeValues)
    ),
    check(
      "agent_run_initiating_actor_id_check",
      sql`${table.initiatingActorId} is null or length(trim(${table.initiatingActorId})) > 0`
    ),
    check("agent_run_model_profile_check", sql`length(trim(${table.modelProfile})) > 0`),
    check(
      "agent_run_workflow_run_id_check",
      sql`${table.workflowRunId} is null or length(trim(${table.workflowRunId})) > 0`
    ),
    check(
      "agent_run_request_id_check",
      sql`${table.requestId} is null or length(trim(${table.requestId})) > 0`
    ),
    check(
      "agent_run_correlation_id_check",
      sql`${table.correlationId} is null or length(trim(${table.correlationId})) > 0`
    ),
    check(
      "agent_run_idempotency_key_check",
      sql`${table.idempotencyKey} is null or length(trim(${table.idempotencyKey})) > 0`
    ),
    check(
      "agent_run_allowed_tool_ids_json_check",
      sql`jsonb_typeof(${table.allowedToolIdsJson}) = 'array'`
    ),
    check(
      "agent_run_budget_json_check",
      sql`${table.budgetJson} is null or jsonb_typeof(${table.budgetJson}) = 'object'`
    ),
    check(
      "agent_run_policy_json_check",
      sql`${table.policyJson} is null or jsonb_typeof(${table.policyJson}) = 'object'`
    ),
    check(
      "agent_run_error_code_check",
      sql`${table.errorCode} is null or length(trim(${table.errorCode})) > 0`
    ),
    check(
      "agent_run_error_message_check",
      sql`${table.errorMessage} is null or length(trim(${table.errorMessage})) > 0`
    ),
    check(
      "agent_run_status_timestamps_check",
      sql`(${table.status} = 'pending' and ${table.startedAt} is null and ${table.completedAt} is null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} in ('running', 'waiting_for_approval') and ${table.startedAt} is not null and ${table.completedAt} is null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'completed' and ${table.startedAt} is not null and ${table.completedAt} is not null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'failed' and ${table.startedAt} is not null and ${table.failedAt} is not null and ${table.completedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'canceled' and ${table.startedAt} is not null and ${table.canceledAt} is not null and ${table.completedAt} is null and ${table.failedAt} is null)`
    ),
    check(
      "agent_run_failed_error_check",
      sql`${table.status} <> 'failed' or ${table.errorMessage} is not null`
    ),
    index("agent_run_organization_created_at_idx").on(table.organizationId, table.createdAt),
    index("agent_run_organization_status_idx").on(table.organizationId, table.status),
    index("agent_run_workspace_id_idx").on(table.workspaceId),
    index("agent_run_agent_profile_id_idx").on(table.agentProfileId),
    index("agent_run_chat_id_idx").on(table.chatId),
    index("agent_run_trigger_message_id_idx").on(table.triggerMessageId),
    index("agent_run_chat_stream_id_idx").on(table.chatStreamId),
    index("agent_run_workflow_run_id_idx").on(table.organizationId, table.workflowRunId),
    index("agent_run_correlation_id_idx").on(table.organizationId, table.correlationId),
    index("agent_run_idempotency_key_idx").on(table.organizationId, table.idempotencyKey),
  ]
)

export const agentPermissionSnapshot = pgTable(
  "agent_permission_snapshot",
  {
    id: text("id").primaryKey(),
    agentRunId: text("agent_run_id")
      .notNull()
      .references(() => agentRun.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    actorType: text("actor_type").$type<AgentActorType>().notNull(),
    actorId: text("actor_id"),
    permissionsJson: jsonb("permissions_json").$type<AgentStringArrayJson>().notNull(),
    allowedToolIdsJson: jsonb("allowed_tool_ids_json").$type<AgentStringArrayJson>().notNull(),
    approvalPolicyJson: jsonb("approval_policy_json").$type<AgentJsonObject | null>(),
    budgetJson: jsonb("budget_json").$type<AgentJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "agent_permission_snapshot_actor_type_check",
      columnInValues(table.actorType, agentActorTypeValues)
    ),
    check(
      "agent_permission_snapshot_actor_id_check",
      sql`${table.actorId} is null or length(trim(${table.actorId})) > 0`
    ),
    check(
      "agent_permission_snapshot_permissions_json_check",
      sql`jsonb_typeof(${table.permissionsJson}) = 'array'`
    ),
    check(
      "agent_permission_snapshot_allowed_tool_ids_json_check",
      sql`jsonb_typeof(${table.allowedToolIdsJson}) = 'array'`
    ),
    check(
      "agent_permission_snapshot_approval_policy_json_check",
      sql`${table.approvalPolicyJson} is null or jsonb_typeof(${table.approvalPolicyJson}) = 'object'`
    ),
    check(
      "agent_permission_snapshot_budget_json_check",
      sql`${table.budgetJson} is null or jsonb_typeof(${table.budgetJson}) = 'object'`
    ),
    index("agent_permission_snapshot_agent_run_id_idx").on(table.agentRunId),
    index("agent_permission_snapshot_organization_id_idx").on(table.organizationId),
    index("agent_permission_snapshot_workspace_id_idx").on(table.workspaceId),
  ]
)

export const agentToolInvocation = pgTable(
  "agent_tool_invocation",
  {
    id: text("id").primaryKey(),
    agentRunId: text("agent_run_id")
      .notNull()
      .references(() => agentRun.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    toolId: text("tool_id").notNull(),
    toolName: text("tool_name").notNull(),
    toolCallId: text("tool_call_id"),
    status: text("status").$type<AgentToolInvocationStatus>().notNull().default("pending"),
    approvalRequired: boolean("approval_required").notNull().default(false),
    inputHash: text("input_hash"),
    outputHash: text("output_hash"),
    redactedInputJson: jsonb("redacted_input_json").$type<AgentJsonObject | null>(),
    redactedOutputJson: jsonb("redacted_output_json").$type<AgentJsonObject | null>(),
    aiGenerationId: text("ai_generation_id").references(() => aiGeneration.id, {
      onDelete: "set null",
    }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    deniedAt: timestamp("denied_at", { withTimezone: true }),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("agent_tool_invocation_tool_id_check", sql`length(trim(${table.toolId})) > 0`),
    check("agent_tool_invocation_tool_name_check", sql`length(trim(${table.toolName})) > 0`),
    check(
      "agent_tool_invocation_tool_call_id_check",
      sql`${table.toolCallId} is null or length(trim(${table.toolCallId})) > 0`
    ),
    check(
      "agent_tool_invocation_status_check",
      columnInValues(table.status, agentToolInvocationStatusValues)
    ),
    check(
      "agent_tool_invocation_input_hash_check",
      sql`${table.inputHash} is null or length(trim(${table.inputHash})) > 0`
    ),
    check(
      "agent_tool_invocation_output_hash_check",
      sql`${table.outputHash} is null or length(trim(${table.outputHash})) > 0`
    ),
    check(
      "agent_tool_invocation_redacted_input_json_check",
      sql`${table.redactedInputJson} is null or jsonb_typeof(${table.redactedInputJson}) = 'object'`
    ),
    check(
      "agent_tool_invocation_redacted_output_json_check",
      sql`${table.redactedOutputJson} is null or jsonb_typeof(${table.redactedOutputJson}) = 'object'`
    ),
    check(
      "agent_tool_invocation_error_code_check",
      sql`${table.errorCode} is null or length(trim(${table.errorCode})) > 0`
    ),
    check(
      "agent_tool_invocation_error_message_check",
      sql`${table.errorMessage} is null or length(trim(${table.errorMessage})) > 0`
    ),
    check(
      "agent_tool_invocation_status_timestamps_check",
      sql`(${table.status} in ('pending', 'waiting_for_approval') and ${table.startedAt} is null and ${table.completedAt} is null and ${table.failedAt} is null and ${table.deniedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'running' and ${table.startedAt} is not null and ${table.completedAt} is null and ${table.failedAt} is null and ${table.deniedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'completed' and ${table.startedAt} is not null and ${table.completedAt} is not null and ${table.failedAt} is null and ${table.deniedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'failed' and ${table.startedAt} is not null and ${table.failedAt} is not null and ${table.completedAt} is null and ${table.deniedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'denied' and ${table.deniedAt} is not null and ${table.completedAt} is null and ${table.failedAt} is null and ${table.canceledAt} is null) or (${table.status} = 'canceled' and ${table.canceledAt} is not null and ${table.completedAt} is null and ${table.failedAt} is null and ${table.deniedAt} is null)`
    ),
    check(
      "agent_tool_invocation_waiting_approval_required_check",
      sql`${table.status} <> 'waiting_for_approval' or ${table.approvalRequired} = true`
    ),
    check(
      "agent_tool_invocation_failed_error_check",
      sql`${table.status} <> 'failed' or ${table.errorMessage} is not null`
    ),
    uniqueIndex("agent_tool_invocation_run_tool_call_unique").on(
      table.agentRunId,
      table.toolCallId
    ),
    index("agent_tool_invocation_agent_run_id_idx").on(table.agentRunId),
    index("agent_tool_invocation_organization_status_idx").on(table.organizationId, table.status),
    index("agent_tool_invocation_workspace_id_idx").on(table.workspaceId),
    index("agent_tool_invocation_tool_id_idx").on(table.organizationId, table.toolId),
    index("agent_tool_invocation_ai_generation_id_idx").on(table.aiGenerationId),
  ]
)

export const agentApprovalRequest = pgTable(
  "agent_approval_request",
  {
    id: text("id").primaryKey(),
    agentRunId: text("agent_run_id")
      .notNull()
      .references(() => agentRun.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    toolInvocationId: text("tool_invocation_id").references(() => agentToolInvocation.id, {
      onDelete: "set null",
    }),
    status: text("status").$type<AgentApprovalRequestStatus>().notNull().default("pending"),
    reason: text("reason").notNull(),
    requestedByActorType: text("requested_by_actor_type").$type<AgentActorType>().notNull(),
    requestedByActorId: text("requested_by_actor_id"),
    resolvedByUserId: text("resolved_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    metadataJson: jsonb("metadata_json").$type<AgentJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "agent_approval_request_status_check",
      columnInValues(table.status, agentApprovalRequestStatusValues)
    ),
    check("agent_approval_request_reason_check", sql`length(trim(${table.reason})) > 0`),
    check(
      "agent_approval_request_requested_by_actor_type_check",
      columnInValues(table.requestedByActorType, agentActorTypeValues)
    ),
    check(
      "agent_approval_request_requested_by_actor_id_check",
      sql`${table.requestedByActorId} is null or length(trim(${table.requestedByActorId})) > 0`
    ),
    check(
      "agent_approval_request_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    check(
      "agent_approval_request_resolution_check",
      sql`(${table.status} = 'pending' and ${table.resolvedAt} is null and ${table.resolvedByUserId} is null) or (${table.status} <> 'pending' and ${table.resolvedAt} is not null)`
    ),
    index("agent_approval_request_agent_run_id_idx").on(table.agentRunId),
    index("agent_approval_request_organization_status_idx").on(table.organizationId, table.status),
    index("agent_approval_request_workspace_id_idx").on(table.workspaceId),
    index("agent_approval_request_tool_invocation_id_idx").on(table.toolInvocationId),
    index("agent_approval_request_resolved_by_user_id_idx").on(table.resolvedByUserId),
  ]
)

export const agentRunStep = pgTable(
  "agent_run_step",
  {
    id: text("id").primaryKey(),
    agentRunId: text("agent_run_id")
      .notNull()
      .references(() => agentRun.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    sequence: integer("sequence").notNull(),
    kind: text("kind").$type<AgentRunStepKind>().notNull(),
    status: text("status").$type<AgentRunStepStatus>().notNull().default("pending"),
    title: text("title").notNull(),
    summary: text("summary"),
    aiGenerationId: text("ai_generation_id").references(() => aiGeneration.id, {
      onDelete: "set null",
    }),
    toolInvocationId: text("tool_invocation_id").references(() => agentToolInvocation.id, {
      onDelete: "set null",
    }),
    approvalRequestId: text("approval_request_id").references(() => agentApprovalRequest.id, {
      onDelete: "set null",
    }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    metadataJson: jsonb("metadata_json").$type<AgentJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("agent_run_step_sequence_check", sql`${table.sequence} >= 0`),
    check("agent_run_step_kind_check", columnInValues(table.kind, agentRunStepKindValues)),
    check("agent_run_step_status_check", columnInValues(table.status, agentRunStepStatusValues)),
    check("agent_run_step_title_check", sql`length(trim(${table.title})) > 0`),
    check(
      "agent_run_step_summary_check",
      sql`${table.summary} is null or length(trim(${table.summary})) > 0`
    ),
    check(
      "agent_run_step_error_code_check",
      sql`${table.errorCode} is null or length(trim(${table.errorCode})) > 0`
    ),
    check(
      "agent_run_step_error_message_check",
      sql`${table.errorMessage} is null or length(trim(${table.errorMessage})) > 0`
    ),
    check(
      "agent_run_step_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    check(
      "agent_run_step_status_timestamps_check",
      sql`(${table.status} in ('pending', 'skipped') and ${table.startedAt} is null and ${table.completedAt} is null and ${table.failedAt} is null) or (${table.status} = 'running' and ${table.startedAt} is not null and ${table.completedAt} is null and ${table.failedAt} is null) or (${table.status} = 'completed' and ${table.startedAt} is not null and ${table.completedAt} is not null and ${table.failedAt} is null) or (${table.status} = 'failed' and ${table.startedAt} is not null and ${table.failedAt} is not null and ${table.completedAt} is null)`
    ),
    check(
      "agent_run_step_failed_error_check",
      sql`${table.status} <> 'failed' or ${table.errorMessage} is not null`
    ),
    uniqueIndex("agent_run_step_run_sequence_unique").on(table.agentRunId, table.sequence),
    index("agent_run_step_agent_run_id_idx").on(table.agentRunId),
    index("agent_run_step_organization_id_idx").on(table.organizationId),
    index("agent_run_step_workspace_id_idx").on(table.workspaceId),
    index("agent_run_step_ai_generation_id_idx").on(table.aiGenerationId),
    index("agent_run_step_tool_invocation_id_idx").on(table.toolInvocationId),
    index("agent_run_step_approval_request_id_idx").on(table.approvalRequestId),
  ]
)

export const agentArtifact = pgTable(
  "agent_artifact",
  {
    id: text("id").primaryKey(),
    agentRunId: text("agent_run_id")
      .notNull()
      .references(() => agentRun.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id").references(() => workspace.id, {
      onDelete: "set null",
    }),
    artifactType: text("artifact_type").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    storageObjectId: text("storage_object_id").references(() => storageObject.id, {
      onDelete: "set null",
    }),
    documentId: text("document_id").references(() => document.id, {
      onDelete: "set null",
    }),
    chatMessageId: text("chat_message_id").references(() => chatMessage.id, {
      onDelete: "set null",
    }),
    label: text("label"),
    metadataJson: jsonb("metadata_json").$type<AgentJsonObject | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("agent_artifact_artifact_type_check", sql`length(trim(${table.artifactType})) > 0`),
    check("agent_artifact_resource_type_check", sql`length(trim(${table.resourceType})) > 0`),
    check("agent_artifact_resource_id_check", sql`length(trim(${table.resourceId})) > 0`),
    check(
      "agent_artifact_label_check",
      sql`${table.label} is null or length(trim(${table.label})) > 0`
    ),
    check(
      "agent_artifact_metadata_json_check",
      sql`${table.metadataJson} is null or jsonb_typeof(${table.metadataJson}) = 'object'`
    ),
    index("agent_artifact_agent_run_id_idx").on(table.agentRunId),
    index("agent_artifact_organization_id_idx").on(table.organizationId),
    index("agent_artifact_workspace_id_idx").on(table.workspaceId),
    index("agent_artifact_resource_idx").on(table.resourceType, table.resourceId),
    index("agent_artifact_storage_object_id_idx").on(table.storageObjectId),
    index("agent_artifact_document_id_idx").on(table.documentId),
    index("agent_artifact_chat_message_id_idx").on(table.chatMessageId),
  ]
)

export type AgentProfile = InferSelectModel<typeof agentProfile>
export type AgentProfileInsert = InferInsertModel<typeof agentProfile>
export type AgentRun = InferSelectModel<typeof agentRun>
export type AgentRunInsert = InferInsertModel<typeof agentRun>
export type AgentPermissionSnapshot = InferSelectModel<typeof agentPermissionSnapshot>
export type AgentPermissionSnapshotInsert = InferInsertModel<typeof agentPermissionSnapshot>
export type AgentRunStep = InferSelectModel<typeof agentRunStep>
export type AgentRunStepInsert = InferInsertModel<typeof agentRunStep>
export type AgentToolInvocation = InferSelectModel<typeof agentToolInvocation>
export type AgentToolInvocationInsert = InferInsertModel<typeof agentToolInvocation>
export type AgentApprovalRequest = InferSelectModel<typeof agentApprovalRequest>
export type AgentApprovalRequestInsert = InferInsertModel<typeof agentApprovalRequest>
export type AgentArtifact = InferSelectModel<typeof agentArtifact>
export type AgentArtifactInsert = InferInsertModel<typeof agentArtifact>
