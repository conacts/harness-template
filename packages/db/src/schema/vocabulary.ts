import { sql, type SQL } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"

type NonEmptyStringValues = readonly [string, ...string[]]

export function columnInValues(column: AnyPgColumn, values: NonEmptyStringValues): SQL {
  return sql`${column} in (${sql.join(values.map(sqlStringLiteral), sql.raw(", "))})`
}

function sqlStringLiteral(value: string): SQL {
  return sql.raw(`'${value.replaceAll("'", "''")}'`)
}
