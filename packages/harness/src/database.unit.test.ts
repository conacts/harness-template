import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Context, Effect } from "effect"

import { resolveHarnessContextEffect } from "./context.js"
import { setupHarnessDatabaseEffect } from "./database.js"
import {
  HarnessPostgresRemoteSetupUrlError,
  HarnessPostgresSetupUrlInvalidError,
} from "./errors.js"
import { HarnessPostgres } from "./platform.js"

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
})

function createTempHarnessRepo(): string {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-database-"))

  fs.writeFileSync(
    path.join(repoRoot, "harness.config.ts"),
    "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
  )

  return repoRoot
}
