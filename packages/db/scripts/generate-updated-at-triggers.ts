import { writeFileSync } from "node:fs"
import { resolve } from "node:path"

import { generateUpdatedAtTriggersSql, getUpdatedAtTableNames } from "../src/schema/updated-at.js"

const outputPath = resolve(
  process.cwd(),
  process.argv[2] ?? "migrations/0001_set_updated_at_triggers.sql"
)

writeFileSync(outputPath, generateUpdatedAtTriggersSql(), "utf8")

console.log(
  `Wrote updated_at triggers for ${getUpdatedAtTableNames().length} tables to ${outputPath}`
)
