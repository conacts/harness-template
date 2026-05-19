import { type InferInsertModel, type InferSelectModel } from "drizzle-orm"
import { index, text, timestamp, uniqueIndex, pgTable } from "drizzle-orm/pg-core"

import { organization } from "./organizations.js"
import { user } from "./users.js"

export const member = pgTable(
  "member",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("member_user_id_idx").on(table.userId),
    index("member_organization_id_idx").on(table.organizationId),
    uniqueIndex("member_user_id_organization_id_unique").on(table.userId, table.organizationId),
  ]
)

export type Member = InferSelectModel<typeof member>
export type MemberInsert = InferInsertModel<typeof member>
