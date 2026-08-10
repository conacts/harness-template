import { sql, type SQLWrapper } from "drizzle-orm"

export function postgresCText(value: SQLWrapper) {
  return sql`${value} collate "C"`
}
