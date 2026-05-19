import { describe, expect, it } from "vitest"

import { assertLocalPostgresUrl, buildPostgresMcpCommand } from "./mcp.js"

describe("buildPostgresMcpCommand", () => {
  it("starts the read-only Postgres MCP server with the local worktree database URL", () => {
    const command = buildPostgresMcpCommand({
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
      assertLocalPostgresUrl("postgres://user:password@example.neon.tech:5432/production")
    ).toThrow("Postgres MCP is local-only.")
  })

  it("accepts loopback and host Docker database hosts", () => {
    expect(() => assertLocalPostgresUrl("postgres://localhost/app")).not.toThrow()
    expect(() => assertLocalPostgresUrl("postgres://127.0.0.1/app")).not.toThrow()
    expect(() => assertLocalPostgresUrl("postgres://[::1]/app")).not.toThrow()
    expect(() => assertLocalPostgresUrl("postgres://host.docker.internal/app")).not.toThrow()
  })
})
