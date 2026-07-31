import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const migrationScriptPath = fileURLToPath(new URL("./migrate.mjs", import.meta.url))

describe("runtime database migration", () => {
  it("rejects malformed connection URLs without exposing credentials", () => {
    const databaseUrl = "postgresql://operator:fixture-secret@["
    const result = spawnSync(process.execPath, [migrationScriptPath], {
      encoding: "utf8",
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
      },
    })
    const output = `${result.stdout}${result.stderr}`

    expect(result.error).toBeUndefined()
    expect(result.status).toBe(1)
    expect(output).toContain("DATABASE_URL must be a valid Postgres connection string.")
    expect(output).not.toContain(databaseUrl)
    expect(output).not.toContain("fixture-secret")
    expect(output).not.toContain("ERR_INVALID_URL")
  })
})
