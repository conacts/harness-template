import { Result } from "better-result"
import { describe, expect, it } from "vitest"

import { PostgresMcpDatabaseUrlMissingError, PostgresMcpRemoteDatabaseUrlError } from "./errors.js"
import {
  assertLocalPostgresUrlOrThrow,
  buildPostgresMcpCommand,
  buildPostgresMcpCommandOrThrow,
} from "./mcp.js"

describe("buildPostgresMcpCommand", () => {
  it("starts the read-only Postgres MCP server with the local worktree database URL", () => {
    const command = buildPostgresMcpCommandOrThrow({
      DATABASE_URL: "postgres://postgres:postgres@localhost:5433/harness_template",
    })

    expect(command).toEqual({
      command: "npx",
      args: [
        "-y",
        "@modelcontextprotocol/server-postgres",
        "postgres://postgres:postgres@localhost:5433/harness_template",
      ],
    })
  })

  it("refuses remote database hosts", () => {
    expect(() =>
      assertLocalPostgresUrlOrThrow("postgres://user:password@example.neon.tech:5432/production")
    ).toThrow("Postgres MCP is local-only.")
  })

  it("returns typed errors for missing and remote database URLs", () => {
    const missing = buildPostgresMcpCommand({})

    expect(Result.isError(missing)).toBe(true)

    if (!Result.isError(missing)) {
      throw new Error("Expected missing DATABASE_URL to fail.")
    }

    expect(missing.error).toBeInstanceOf(PostgresMcpDatabaseUrlMissingError)

    const remote = buildPostgresMcpCommand({
      DATABASE_URL: "postgres://user:password@example.neon.tech:5432/production",
    })

    expect(Result.isError(remote)).toBe(true)

    if (!Result.isError(remote)) {
      throw new Error("Expected remote DATABASE_URL to fail.")
    }

    expect(remote.error).toBeInstanceOf(PostgresMcpRemoteDatabaseUrlError)
  })

  it("accepts loopback and host Docker database hosts", () => {
    expect(() => assertLocalPostgresUrlOrThrow("postgres://localhost/app")).not.toThrow()
    expect(() => assertLocalPostgresUrlOrThrow("postgres://127.0.0.1/app")).not.toThrow()
    expect(() => assertLocalPostgresUrlOrThrow("postgres://[::1]/app")).not.toThrow()
    expect(() => assertLocalPostgresUrlOrThrow("postgres://host.docker.internal/app")).not.toThrow()
  })
})
