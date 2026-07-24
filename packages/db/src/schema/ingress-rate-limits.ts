import { type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { bigint, index, integer, pgTable, text } from "drizzle-orm/pg-core"

export const ingressRateLimit = pgTable(
  "ingress_rate_limit",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull(),
    windowStartedAt: bigint("window_started_at", { mode: "number" }).notNull(),
    windowExpiresAt: bigint("window_expires_at", { mode: "number" }).notNull(),
  },
  (table) => [index("ingress_rate_limit_window_expires_at_idx").on(table.windowExpiresAt)]
)

export type IngressRateLimit = InferSelectModel<typeof ingressRateLimit>
export type IngressRateLimitInsert = InferInsertModel<typeof ingressRateLimit>
