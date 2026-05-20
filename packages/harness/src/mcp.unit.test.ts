import { assert, describe, it } from "@effect/vitest"
import { Result } from "better-result"
import { Effect } from "effect"

import { PostgresMcpDatabaseUrlMissingError, PostgresMcpRemoteDatabaseUrlError } from "./errors.js"
import {
  assertLocalPostgresUrlEffect,
  assertLocalPostgresUrlOrThrow,
  buildPostgresMcpCommand,
  buildPostgresMcpCommandEffect,
  buildPostgresMcpCommandOrThrow,
} from "./mcp.js"

describe("buildPostgresMcpCommand", () => {
  it.effect("starts the read-only Postgres MCP server with the local worktree database URL", () =>
    Effect.gen(function* () {
      const command = yield* buildPostgresMcpCommandEffect({
        DATABASE_URL: "postgres://postgres:postgres@localhost:5433/harness_template",
      })

      assert.deepStrictEqual(command, {
        command: "npx",
        args: [
          "-y",
          "@modelcontextprotocol/server-postgres",
          "postgres://postgres:postgres@localhost:5433/harness_template",
        ],
      })
    })
  )

  it("refuses remote database hosts", () => {
    assert.throws(
      () =>
        assertLocalPostgresUrlOrThrow("postgres://user:password@example.neon.tech:5432/production"),
      "Postgres MCP is local-only."
    )
  })

  it.effect("returns typed Effect failures for missing and remote database URLs", () =>
    Effect.gen(function* () {
      const missing = yield* Effect.flip(buildPostgresMcpCommandEffect({}))

      assert.instanceOf(missing, PostgresMcpDatabaseUrlMissingError)

      const remote = yield* Effect.flip(
        assertLocalPostgresUrlEffect("postgres://user:password@example.neon.tech:5432/production")
      )

      assert.instanceOf(remote, PostgresMcpRemoteDatabaseUrlError)
    })
  )

  it("keeps Result compatibility wrappers for missing and remote database URLs", () => {
    const missing = buildPostgresMcpCommand({})

    assert.isTrue(Result.isError(missing))

    if (!Result.isError(missing)) {
      throw new Error("Expected missing DATABASE_URL to fail.")
    }

    assert.instanceOf(missing.error, PostgresMcpDatabaseUrlMissingError)

    const remote = buildPostgresMcpCommand({
      DATABASE_URL: "postgres://user:password@example.neon.tech:5432/production",
    })

    assert.isTrue(Result.isError(remote))

    if (!Result.isError(remote)) {
      throw new Error("Expected remote DATABASE_URL to fail.")
    }

    assert.instanceOf(remote.error, PostgresMcpRemoteDatabaseUrlError)
  })

  it.effect("accepts loopback and host Docker database hosts", () =>
    Effect.gen(function* () {
      yield* assertLocalPostgresUrlEffect("postgres://localhost/app")
      yield* assertLocalPostgresUrlEffect("postgres://127.0.0.1/app")
      yield* assertLocalPostgresUrlEffect("postgres://[::1]/app")
      yield* assertLocalPostgresUrlEffect("postgres://host.docker.internal/app")
    })
  )

  it("keeps throwing compatibility wrappers", () => {
    const command = buildPostgresMcpCommandOrThrow({
      DATABASE_URL: "postgres://postgres:postgres@localhost:5433/harness_template",
    })

    assert.strictEqual(command.command, "npx")
    assert.doesNotThrow(() => assertLocalPostgresUrlOrThrow("postgres://localhost/app"))
  })

  it("throws tagged errors from OrThrow compatibility wrappers", () => {
    assert.throws(() => buildPostgresMcpCommandOrThrow({}), PostgresMcpDatabaseUrlMissingError)
    assert.throws(
      () =>
        assertLocalPostgresUrlOrThrow("postgres://user:password@example.neon.tech:5432/production"),
      PostgresMcpRemoteDatabaseUrlError
    )
  })
})
