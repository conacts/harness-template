import { type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { bigint, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core"

export const rateLimit = pgTable(
  "rate_limit",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  },
  (table) => [uniqueIndex("rate_limit_key_unique").on(table.key)]
)

export type RateLimit = InferSelectModel<typeof rateLimit>
export type RateLimitInsert = InferInsertModel<typeof rateLimit>
