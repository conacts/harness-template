import { sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { check, index, jsonb, text, timestamp, pgTable } from "drizzle-orm/pg-core"

import { organization } from "./organizations.js"

export const auditEvent = pgTable(
  "audit_event",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    workflowRunId: text("workflow_run_id"),
    requestId: text("request_id"),
    correlationId: text("correlation_id"),
    idempotencyKey: text("idempotency_key"),
    outcome: text("outcome").notNull(),
    message: text("message"),
    metadataJson: jsonb("metadata_json").$type<Readonly<Record<string, unknown>> | null>(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "audit_event_actor_type_check",
      sql`${table.actorType} in ('user', 'api_key', 'system', 'workflow', 'connector', 'ai')`
    ),
    check(
      "audit_event_outcome_check",
      sql`${table.outcome} in ('success', 'failure', 'denied', 'skipped')`
    ),
    check("audit_event_action_check", sql`length(trim(${table.action})) > 0`),
    check("audit_event_resource_type_check", sql`length(trim(${table.resourceType})) > 0`),
    check("audit_event_resource_id_check", sql`length(trim(${table.resourceId})) > 0`),
    check(
      "audit_event_actor_id_check",
      sql`${table.actorId} is null or length(trim(${table.actorId})) > 0`
    ),
    check(
      "audit_event_target_pair_check",
      sql`(${table.targetType} is null and ${table.targetId} is null) or (${table.targetType} is not null and ${table.targetId} is not null and length(trim(${table.targetType})) > 0 and length(trim(${table.targetId})) > 0)`
    ),
    check(
      "audit_event_workflow_run_id_check",
      sql`${table.workflowRunId} is null or length(trim(${table.workflowRunId})) > 0`
    ),
    check(
      "audit_event_request_id_check",
      sql`${table.requestId} is null or length(trim(${table.requestId})) > 0`
    ),
    check(
      "audit_event_correlation_id_check",
      sql`${table.correlationId} is null or length(trim(${table.correlationId})) > 0`
    ),
    check(
      "audit_event_idempotency_key_check",
      sql`${table.idempotencyKey} is null or length(trim(${table.idempotencyKey})) > 0`
    ),
    index("audit_event_organization_occurred_at_idx").on(table.organizationId, table.occurredAt),
    index("audit_event_action_idx").on(table.organizationId, table.action, table.occurredAt),
    index("audit_event_resource_idx").on(
      table.organizationId,
      table.resourceType,
      table.resourceId
    ),
    index("audit_event_workflow_run_id_idx").on(table.organizationId, table.workflowRunId),
    index("audit_event_correlation_id_idx").on(table.organizationId, table.correlationId),
    index("audit_event_idempotency_key_idx").on(table.organizationId, table.idempotencyKey),
  ]
)

export type AuditEvent = InferSelectModel<typeof auditEvent>
export type AuditEventInsert = InferInsertModel<typeof auditEvent>
