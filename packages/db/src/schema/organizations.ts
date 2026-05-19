import { type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { text, timestamp, pgTable } from "drizzle-orm/pg-core"

export const organization = pgTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  logo: text("logo"),
  metadata: text("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export type Organization = InferSelectModel<typeof organization>
export type OrganizationInsert = InferInsertModel<typeof organization>
