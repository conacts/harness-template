import { spawn } from "node:child_process"

import { resolveVercelDatabaseMigration } from "../src/vercel-database-migration.js"
import { vercelDatabaseMigrationEnvironment } from "./env.js"

const decision = resolveVercelDatabaseMigration(vercelDatabaseMigrationEnvironment)

if (decision.kind === "migrate") {
  console.log(`Applying database migrations for the Vercel ${decision.environment} deployment.`)

  const migration = spawn("pnpm", ["--dir", "../..", "--filter", "@repo/db", "db:migrate"], {
    stdio: "inherit",
  })

  const exitCode = await new Promise<number | null>((resolve, reject) => {
    migration.once("error", reject)
    migration.once("exit", resolve)
  })

  if (exitCode !== 0) {
    throw new Error(`Database migrations failed for the Vercel ${decision.environment} deployment.`)
  }
}
