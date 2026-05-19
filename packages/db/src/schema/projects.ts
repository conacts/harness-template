import { type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { index, text, timestamp, uniqueIndex, pgTable } from "drizzle-orm/pg-core"

import { organization } from "./organizations.js"

export const project = pgTable(
  "project",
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
    index("project_organization_id_idx").on(table.organizationId),
    uniqueIndex("project_organization_id_slug_unique").on(table.organizationId, table.slug),
  ]
)

export type Project = InferSelectModel<typeof project>
export type ProjectInsert = InferInsertModel<typeof project>
