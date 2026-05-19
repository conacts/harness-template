import { type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { boolean, index, integer, text, timestamp, uniqueIndex, pgTable } from "drizzle-orm/pg-core"

export const apikey = pgTable(
  "apikey",
  {
    id: text("id").primaryKey(),
    configId: text("config_id").notNull().default("default"),
    name: text("name"),
    start: text("start"),
    prefix: text("prefix"),
    key: text("key").notNull(),
    referenceId: text("reference_id").notNull(),
    refillInterval: integer("refill_interval"),
    refillAmount: integer("refill_amount"),
    lastRefillAt: timestamp("last_refill_at", { withTimezone: true }),
    enabled: boolean("enabled").default(true),
    rateLimitEnabled: boolean("rate_limit_enabled").default(true),
    rateLimitTimeWindow: integer("rate_limit_time_window"),
    rateLimitMax: integer("rate_limit_max"),
    requestCount: integer("request_count"),
    remaining: integer("remaining"),
    lastRequest: timestamp("last_request", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    permissions: text("permissions"),
    metadata: text("metadata"),
  },
  (table) => [
    uniqueIndex("apikey_key_unique").on(table.key),
    index("apikey_reference_id_idx").on(table.referenceId),
    index("apikey_config_id_idx").on(table.configId),
    index("apikey_enabled_idx").on(table.enabled),
    index("apikey_expires_at_idx").on(table.expiresAt),
    index("apikey_last_request_idx").on(table.lastRequest),
    index("apikey_config_reference_created_idx").on(
      table.configId,
      table.referenceId,
      table.createdAt
    ),
  ]
)

export type ApiKey = InferSelectModel<typeof apikey>
export type ApiKeyInsert = InferInsertModel<typeof apikey>
