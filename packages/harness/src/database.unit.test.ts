import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { type Context, Effect } from "effect"

import { resolveHarnessContextEffect } from "./context.js"
import { setupHarnessDatabaseEffect } from "./database.js"
import {
  HarnessPostgresError,
  HarnessPostgresRemoteSetupUrlError,
  HarnessPostgresSetupConnectionError,
  HarnessPostgresSetupUrlInvalidError,
} from "./errors.js"
import { HarnessPostgres } from "./platform.js"
import { isLocalPostgresHost } from "./postgres-url.js"

const unusedHarnessPostgres: Context.Service.Shape<typeof HarnessPostgres> = {
  ping: () =>
    Effect.sync(() => {
      throw new Error("HarnessPostgres should not be used in validation tests.")
    }),
  query: () =>
    Effect.sync(() => {
      throw new Error("HarnessPostgres should not be used in validation tests.")
    }),
}

describe("setupHarnessDatabase", () => {
  it.effect("refuses to provision remote Postgres databases", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_POSTGRES_URL: "postgres://postgres:postgres@example.neon.tech/postgres",
          HARNESS_WORKSPACE: "agent-one",
        },
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
      })

      const error = yield* Effect.flip(
        setupHarnessDatabaseEffect(context).pipe(
          Effect.provideService(HarnessPostgres, unusedHarnessPostgres)
        )
      )

      assert.instanceOf(error, HarnessPostgresRemoteSetupUrlError)
      assert.include(error.message, "local-only")
    })
  )

  it.effect("refuses non-Postgres database URLs", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_POSTGRES_URL: "http://localhost/postgres",
          HARNESS_WORKSPACE: "agent-one",
        },
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
      })

      const error = yield* Effect.flip(
        setupHarnessDatabaseEffect(context).pipe(
          Effect.provideService(HarnessPostgres, unusedHarnessPostgres)
        )
      )

      assert.instanceOf(error, HarnessPostgresSetupUrlInvalidError)
      assert.include(error.message, "postgres://")
    })
  )

  it("treats IPv6 loopback Postgres hosts as local", () => {
    assert.isTrue(isLocalPostgresHost("[::1]"))
    assert.isTrue(isLocalPostgresHost("::1"))
  })

  it.effect("explains local Postgres connection failures with recommended fixes", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
      })
      const connectionError = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), {
        code: "ECONNREFUSED",
      })
      const failingPostgres: Context.Service.Shape<typeof HarnessPostgres> = {
        ping: (options) =>
          Effect.fail(
            new HarnessPostgresError({
              cause: connectionError,
              databaseUrl: options.databaseUrl,
              operation: "ping",
            })
          ),
        query: (options) =>
          Effect.fail(
            new HarnessPostgresError({
              cause: connectionError,
              databaseUrl: options.databaseUrl,
              operation: "query",
            })
          ),
      }

      const error = yield* Effect.flip(
        setupHarnessDatabaseEffect(context).pipe(
          Effect.provideService(HarnessPostgres, failingPostgres)
        )
      )

      assert.instanceOf(error, HarnessPostgresSetupConnectionError)
      assert.include(error.message, "Postgres is unreachable at")
      assert.include(error.message, "postgres://postgres:redacted@localhost:5432/postgres")
      assert.include(error.message, "Ensure Docker or your local Postgres service is running.")
      assert.include(error.message, "Check whether Postgres is listening on another local port.")
      assert.include(error.message, "HARNESS_POSTGRES_URL")
      assert.notInclude(error.message, "postgres:postgres@localhost")
    })
  )
})

function createTempHarnessRepo(): string {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-database-"))

  fs.writeFileSync(
    path.join(repoRoot, "harness.config.ts"),
    "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
  )

  return repoRoot
}

function testResourceRegistryPath(repoRoot: string): string {
  return path.join(repoRoot, ".test-machine", "resource-leases.json")
}
