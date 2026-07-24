import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { resolveHarnessContextEffect } from "./context.js"
import { HarnessFileSystemError } from "./errors.js"
import { writeHarnessRuntimeFilesEffect, writeHarnessRuntimeFilesOrThrow } from "./setup.js"

describe("writeHarnessRuntimeFiles", () => {
  it.effect("writes ignored runtime files for the derived workspace", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
      })
      const result = yield* writeHarnessRuntimeFilesEffect(context)

      assert.strictEqual(result.workspace.slug, "agent-one")
      assert.lengthOf(result.warnings, 1)
      assert.include(result.warnings[0] ?? "", "No root .env.local was loaded")
      assert.include(result.warnings[0] ?? "", "HARNESS_POSTGRES_URL")
      assert.isTrue(fs.existsSync(result.paths.resolvedEnv))
      assert.isTrue(fs.existsSync(result.paths.workspaceEnv))
      assert.isTrue(fs.existsSync(result.paths.workspaceJson))
      assert.isTrue(fs.existsSync(result.paths.browserProfile))
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "BETTER_AUTH_URL=https://api.agent-one.localhost:1355"
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "DATABASE_URL=postgres://postgres:postgres@localhost:5432/example_agent_one"
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "HARNESS_API_SERVICE_NAME=api.agent-one"
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "HARNESS_APP_URL=https://app.agent-one.localhost:1355"
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "NEXT_PUBLIC_API_URL=https://api.agent-one.localhost:1355"
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "NEXT_PUBLIC_APP_URL=https://app.agent-one.localhost:1355"
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "NEXT_PUBLIC_WEB_URL=https://web.agent-one.localhost:1355"
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "HARNESS_WEB_URL=https://web.agent-one.localhost:1355"
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "HARNESS_EMAIL_URL=https://email.agent-one.localhost:1355"
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "HARNESS_STUDIO_URL=https://studio.agent-one.localhost:1355"
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "HARNESS_PORTLESS_PROXY_PORT=1355"
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "HARNESS_STUDIO_DRIZZLE_URL="
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        "https://local.drizzle.studio?port="
      )
      assert.include(
        fs.readFileSync(result.paths.workspaceJson, "utf8"),
        '"studioBridgeDirectUrl": "http://127.0.0.1:'
      )
      assert.include(
        fs.readFileSync(result.paths.workspaceJson, "utf8"),
        '"betterAuthSecret": "redacted"'
      )
      assert.include(
        fs.readFileSync(result.paths.workspaceJson, "utf8"),
        '"ingressRateLimitIdentitySecret": "redacted"'
      )
      assert.include(
        fs.readFileSync(result.paths.workspaceJson, "utf8"),
        "postgres://postgres:redacted@localhost:5432/example_agent_one"
      )
      assert.include(fs.readFileSync(result.paths.workspaceJson, "utf8"), '"ignoredLocalKeys": []')
    })
  )

  it.effect("only loads harness bootstrap keys from root .env.local", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => {
        const root = createTempHarnessRepo()
        fs.writeFileSync(
          path.join(root, ".env.local"),
          [
            "HARNESS_POSTGRES_URL=postgres://postgres:postgres@localhost:5433/postgres",
            "HARNESS_WORKSPACE=agent-one",
            "RESEND_API_KEY=re_secret",
            "NEXT_PUBLIC_API_URL=https://wrong.example.com",
          ].join("\n")
        )

        return root
      })

      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {},
      })
      const result = yield* writeHarnessRuntimeFilesEffect(context)
      const resolvedEnv = fs.readFileSync(result.paths.resolvedEnv, "utf8")

      assert.deepStrictEqual(result.ignoredLocalEnvKeys, ["NEXT_PUBLIC_API_URL", "RESEND_API_KEY"])
      assert.deepStrictEqual(result.warnings, [])
      assert.deepStrictEqual(context.env.local, {
        HARNESS_POSTGRES_URL: "postgres://postgres:postgres@localhost:5433/postgres",
        HARNESS_WORKSPACE: "agent-one",
      })
      assert.include(
        resolvedEnv,
        "DATABASE_URL=postgres://postgres:postgres@localhost:5433/example_agent_one"
      )
      assert.include(resolvedEnv, "NEXT_PUBLIC_API_URL=https://api.agent-one.localhost:1355")
      assert.include(resolvedEnv, "NEXT_PUBLIC_APP_URL=https://app.agent-one.localhost:1355")
      assert.notInclude(resolvedEnv, "RESEND_API_KEY")
      assert.include(fs.readFileSync(result.paths.workspaceJson, "utf8"), '"ignoredLocalKeys": [')
    })
  )

  it.effect("keeps throwing compatibility wrappers", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
      })
      const result = writeHarnessRuntimeFilesOrThrow(context)

      assert.strictEqual(result.workspace.slug, "agent-one")
      assert.isTrue(fs.existsSync(result.paths.workspaceEnv))
    })
  )

  it.effect("throws tagged errors from OrThrow compatibility wrappers", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
      })

      fs.writeFileSync(context.paths.stateDir, "not a directory")

      assert.throws(() => writeHarnessRuntimeFilesOrThrow(context), HarnessFileSystemError)
    })
  )
})

function createTempHarnessRepo(): string {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-test-"))

  fs.writeFileSync(
    path.join(repoRoot, "harness.config.ts"),
    "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
  )

  return repoRoot
}
