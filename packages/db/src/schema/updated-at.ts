import * as schema from "./index.js"

const tableNameSymbol = Symbol.for("drizzle:Name")
const columnsSymbol = Symbol.for("drizzle:Columns")

function isRecord(value: unknown): value is Record<PropertyKey, unknown> {
  return typeof value === "object" && value !== null
}

export function getUpdatedAtTableNames() {
  return Object.values(schema)
    .flatMap((value) => {
      if (!isRecord(value)) {
        return []
      }

      const tableName = Reflect.get(value, tableNameSymbol)
      const columns = Reflect.get(value, columnsSymbol)

      if (typeof tableName !== "string" || !isRecord(columns) || !("updatedAt" in columns)) {
        return []
      }

      return [tableName]
    })
    .sort()
}

export function generateUpdatedAtTriggersSql(tableNames = getUpdatedAtTableNames()) {
  const statements = [
    `CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;`,
    ...tableNames.flatMap((tableName) => [
      `DROP TRIGGER IF EXISTS ${tableName}_set_updated_at ON "${tableName}";`,
      `CREATE TRIGGER ${tableName}_set_updated_at
BEFORE UPDATE ON "${tableName}"
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();`,
    ]),
  ]

  return `${statements.join("\n--> statement-breakpoint\n")}\n`
}
