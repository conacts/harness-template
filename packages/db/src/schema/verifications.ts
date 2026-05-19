import { type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { index, text, timestamp, pgTable } from "drizzle-orm/pg-core"

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)]
)

export type Verification = InferSelectModel<typeof verification>
export type VerificationInsert = InferInsertModel<typeof verification>
