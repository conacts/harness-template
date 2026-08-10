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
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
      })
      const result = yield* writeHarnessRuntimeFilesEffect(context)

      assert.strictEqual(result.workspace.slug, "agent-one")
      assert.strictEqual(result.workspace.portlessProtocol, "http")
      assert.include(result.paths.browserProfile, `${path.sep}browser${path.sep}http${path.sep}`)
      assert.lengthOf(result.warnings, 1)
      assert.include(result.warnings[0] ?? "", "No root .env.local was loaded")
      assert.include(result.warnings[0] ?? "", "HARNESS_POSTGRES_URL")
      assert.isTrue(fs.existsSync(result.paths.resolvedEnv))
      assert.isTrue(fs.existsSync(result.paths.workspaceEnv))
      assert.isTrue(fs.existsSync(result.paths.workspaceJson))
      assert.isTrue(fs.existsSync(result.paths.browserProfile))
      assert.isTrue(fs.existsSync(result.paths.resourceLease))
      assert.isTrue(fs.existsSync(result.paths.resourceRegistry))
      assert.isTrue(fs.existsSync(context.resources.portlessStateDir))
      assert.strictEqual(fileMode(context.paths.stateDir), 0o700)
      assert.strictEqual(fileMode(context.paths.privateDir), 0o700)
      assert.strictEqual(fileMode(context.paths.privateSeed), 0o600)
      assert.strictEqual(fileMode(context.paths.resourceLease), 0o600)
      assert.strictEqual(fileMode(context.paths.resourceRegistry), 0o600)
      assert.strictEqual(fileMode(context.resources.portlessStateDir), 0o700)
      assert.strictEqual(fileMode(path.dirname(result.paths.resolvedEnv)), 0o700)
      assert.strictEqual(fileMode(result.paths.resolvedEnv), 0o600)
      assert.strictEqual(fileMode(result.paths.workspaceEnv), 0o600)
      assert.strictEqual(fileMode(result.paths.workspaceJson), 0o600)
      assert.strictEqual(fileMode(path.dirname(result.paths.browserProfile)), 0o700)
      assert.strictEqual(fileMode(result.paths.browserProfile), 0o700)
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        `BETTER_AUTH_URL=${context.resources.apiUrl}`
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
        `HARNESS_APP_URL=${context.resources.appUrl}`
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        `NEXT_PUBLIC_API_URL=${context.resources.apiUrl}`
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        `NEXT_PUBLIC_APP_URL=${context.resources.appUrl}`
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        `NEXT_PUBLIC_WEB_URL=${context.resources.webUrl}`
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        `HARNESS_WEB_URL=${context.resources.webUrl}`
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        `HARNESS_EMAIL_URL=${context.resources.emailUrl}`
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        `HARNESS_STUDIO_URL=${context.resources.studioUrl}`
      )
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        `HARNESS_PORTLESS_PROXY_PORT=${context.resources.portlessProxyPort}`
      )
      assert.include(fs.readFileSync(result.paths.resolvedEnv, "utf8"), "PORTLESS_HTTPS=0")
      assert.include(
        fs.readFileSync(result.paths.resolvedEnv, "utf8"),
        `PORTLESS_STATE_DIR=${context.resources.portlessStateDir}`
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
        `"resourceLeaseId": "${context.resourceLease.id}"`
      )
      assert.include(fs.readFileSync(result.paths.workspaceJson, "utf8"), '"source": "explicit"')
      assert.include(
        fs.readFileSync(result.paths.workspaceJson, "utf8"),
        '"portlessProtocol": "http"'
      )
      assert.include(
        fs.readFileSync(result.paths.workspaceJson, "utf8"),
        "postgres://postgres:redacted@localhost:5432/example_agent_one"
      )
      assert.include(fs.readFileSync(result.paths.workspaceJson, "utf8"), '"ignoredLocalKeys": []')
    })
  )

  it.effect("repairs private runtime file and directory modes on rerun", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
      })

      yield* writeHarnessRuntimeFilesEffect(context)

      fs.chmodSync(context.paths.stateDir, 0o755)
      fs.chmodSync(context.paths.privateDir, 0o755)
      fs.chmodSync(context.paths.privateSeed, 0o644)
      fs.chmodSync(context.paths.resourceLease, 0o644)
      fs.chmodSync(context.paths.resourceRegistry, 0o644)
      fs.chmodSync(path.dirname(context.paths.resolvedEnv), 0o755)
      fs.chmodSync(context.paths.resolvedEnv, 0o644)
      fs.chmodSync(context.paths.workspaceEnv, 0o644)
      fs.chmodSync(context.paths.workspaceJson, 0o644)
      fs.chmodSync(path.dirname(context.paths.browserProfile), 0o755)
      fs.chmodSync(context.paths.browserProfile, 0o755)

      yield* writeHarnessRuntimeFilesEffect(context)

      assert.strictEqual(fileMode(context.paths.stateDir), 0o700)
      assert.strictEqual(fileMode(context.paths.privateDir), 0o700)
      assert.strictEqual(fileMode(context.paths.privateSeed), 0o600)
      assert.strictEqual(fileMode(context.paths.resourceLease), 0o600)
      assert.strictEqual(fileMode(context.paths.resourceRegistry), 0o600)
      assert.strictEqual(fileMode(path.dirname(context.paths.resolvedEnv)), 0o700)
      assert.strictEqual(fileMode(context.paths.resolvedEnv), 0o600)
      assert.strictEqual(fileMode(context.paths.workspaceEnv), 0o600)
      assert.strictEqual(fileMode(context.paths.workspaceJson), 0o600)
      assert.strictEqual(fileMode(path.dirname(context.paths.browserProfile)), 0o700)
      assert.strictEqual(fileMode(context.paths.browserProfile), 0o700)
    })
  )

  it.effect("preserves shared registry permissions when writing runtime files", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
      })

      fs.chmodSync(path.dirname(context.paths.resourceRegistry), 0o777)
      fs.chmodSync(context.paths.resourceRegistry, 0o666)

      yield* writeHarnessRuntimeFilesEffect({
        ...context,
        paths: {
          ...context.paths,
          resourceRegistryScope: "host-shared",
        },
      })

      assert.strictEqual(fileMode(context.paths.resourceRegistry), 0o666)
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
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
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
      assert.include(resolvedEnv, `NEXT_PUBLIC_API_URL=${context.resources.apiUrl}`)
      assert.include(resolvedEnv, `NEXT_PUBLIC_APP_URL=${context.resources.appUrl}`)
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
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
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
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
      })

      fs.mkdirSync(context.paths.workspaceEnv)

      assert.throws(() => writeHarnessRuntimeFilesOrThrow(context), HarnessFileSystemError)
      assert.isTrue(fs.statSync(context.paths.workspaceEnv).isDirectory())
      assert.deepStrictEqual(
        fs
          .readdirSync(context.paths.stateDir)
          .filter((entry) => entry.startsWith(".workspace.env.")),
        []
      )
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

function testResourceRegistryPath(repoRoot: string): string {
  return path.join(repoRoot, ".test-machine", "resource-leases.json")
}

function fileMode(filePath: string): number {
  return fs.statSync(filePath).mode & 0o777
}
