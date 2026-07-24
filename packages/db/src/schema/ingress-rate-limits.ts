import { type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { bigint, integer, pgTable, text } from "drizzle-orm/pg-core"

export const ingressRateLimit = pgTable("ingress_rate_limit", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStartedAt: bigint("window_started_at", { mode: "number" }).notNull(),
})

export type IngressRateLimit = InferSelectModel<typeof ingressRateLimit>
export type IngressRateLimitInsert = InferInsertModel<typeof ingressRateLimit>
