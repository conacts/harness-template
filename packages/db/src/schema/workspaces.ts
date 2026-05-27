import { sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import {
  check,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  pgTable,
} from "drizzle-orm/pg-core"

import { organization } from "./organizations.js"
import { columnInValues } from "./vocabulary.js"

export const workspaceOutboxEventStatusValues = ["pending", "retryable", "delivered"] as const
export const workspaceOutboxEventNameValues = ["workspace.created"] as const

export type WorkspaceOutboxEventStatus = (typeof workspaceOutboxEventStatusValues)[number]
export type WorkspaceOutboxEventName = (typeof workspaceOutboxEventNameValues)[number]
export type WorkspaceOutboxEventPayload = Readonly<Record<string, unknown>>

export const workspace = pgTable(
  "workspace",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("workspace_organization_id_idx").on(table.organizationId),
    uniqueIndex("workspace_organization_id_slug_unique").on(table.organizationId, table.slug),
  ]
)

export const workspaceOutboxEvent = pgTable(
  "workspace_outbox_event",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    eventName: text("event_name").$type<WorkspaceOutboxEventName>().notNull(),
    payloadJson: jsonb("payload_json").$type<WorkspaceOutboxEventPayload>().notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    status: text("status").$type<WorkspaceOutboxEventStatus>().notNull().default("pending"),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastErrorMessage: text("last_error_message"),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "workspace_outbox_event_name_check",
      columnInValues(table.eventName, workspaceOutboxEventNameValues)
    ),
    check(
      "workspace_outbox_event_status_check",
      columnInValues(table.status, workspaceOutboxEventStatusValues)
    ),
    check(
      "workspace_outbox_event_payload_json_check",
      sql`jsonb_typeof(${table.payloadJson}) = 'object'`
    ),
    check(
      "workspace_outbox_event_idempotency_key_check",
      sql`length(trim(${table.idempotencyKey})) > 0`
    ),
    check("workspace_outbox_event_attempt_count_check", sql`${table.attemptCount} >= 0`),
    check(
      "workspace_outbox_event_last_error_message_check",
      sql`${table.lastErrorMessage} is null or length(trim(${table.lastErrorMessage})) > 0`
    ),
    check(
      "workspace_outbox_event_delivery_state_check",
      sql`(${table.status} = 'delivered' and ${table.deliveredAt} is not null) or (${table.status} in ('pending', 'retryable') and ${table.deliveredAt} is null)`
    ),
    check(
      "workspace_outbox_event_retryable_error_check",
      sql`${table.status} <> 'retryable' or ${table.lastErrorMessage} is not null`
    ),
    index("workspace_outbox_event_ready_idx").on(
      table.status,
      table.nextAttemptAt,
      table.createdAt
    ),
    index("workspace_outbox_event_workspace_idx").on(table.organizationId, table.workspaceId),
    uniqueIndex("workspace_outbox_event_idempotency_key_unique").on(table.idempotencyKey),
  ]
)

export type Workspace = InferSelectModel<typeof workspace>
export type WorkspaceInsert = InferInsertModel<typeof workspace>
export type WorkspaceOutboxEvent = InferSelectModel<typeof workspaceOutboxEvent>
export type WorkspaceOutboxEventInsert = InferInsertModel<typeof workspaceOutboxEvent>
