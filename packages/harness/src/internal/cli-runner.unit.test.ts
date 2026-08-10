import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  formatHarnessCliError,
  mergeHarnessExecEnv,
  runHarnessCliEffect,
  shouldUseHarnessRuntimeEnv,
} from "./cli-runner.js"
import {
  HARNESS_INTERNAL_WORKSPACE_SOURCE_ENV_VAR,
  resolveHarnessContextEffect,
} from "../context.js"
import {
  CodexExampleEnvMissingError,
  CodexLocalEnvMissingError,
  HarnessContextResolveError,
  HarnessRootEnvExampleMissingError,
  HarnessUsageError,
} from "../errors.js"
import { writeHarnessRuntimeFilesEffect } from "../setup.js"
import { readHarnessRuntimeEnvEffect } from "../runtime-env.js"

describe("runHarnessCli", () => {
  it.effect("prints usage for help requests", () =>
    Effect.gen(function* () {
      const stdout = createBufferedWriter()
      const result = yield* runHarnessCliEffect({
        argv: ["--help"],
        cwd: process.cwd(),
        env: {},
        stdout,
      })

      assert.strictEqual(result.exitCode, 0)
      assert.include(stdout.value(), "USAGE")
      assert.include(stdout.value(), "harness <subcommand> [flags]")
      assert.include(stdout.value(), "SUBCOMMANDS")
    })
  )

  it.effect("returns usage errors for invalid commands", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        runHarnessCliEffect({
          argv: ["missing"],
          cwd: process.cwd(),
          env: {},
          stdout: createBufferedWriter(),
        })
      )

      assert.instanceOf(error, HarnessUsageError)
      assert.include(formatHarnessCliError(error), "harness <subcommand> [flags]")
      assert.include(formatHarnessCliError(error), 'Unknown subcommand "missing"')
    })
  )

  it.effect("rejects conflicting rename planning flags", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        runHarnessCliEffect({
          argv: ["rename", "acme-platform", "--check", "--dry-run"],
          cwd: process.cwd(),
          env: {},
          stdout: createBufferedWriter(),
        })
      )

      assert.instanceOf(error, HarnessUsageError)
      assert.include(formatHarnessCliError(error), "Use either --check or --dry-run")
    })
  )

  it.effect("plans a rename without acquiring runtime identity or resources", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => createRenameCliRepo())
      const stdout = createBufferedWriter()
      const result = yield* runHarnessCliEffect({
        argv: ["rename", "acme-platform", "--dry-run"],
        cwd,
        env: {},
        stdout,
      })

      assert.strictEqual(result.exitCode, 0)
      assert.include(stdout.value(), '"mode": "dry-run"')
      assert.isFalse(fs.existsSync(path.join(cwd, ".harness")))
    })
  )

  it.effect("does not expose example scenarios as harness commands", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        runHarnessCliEffect({
          argv: ["demo-data"],
          cwd: process.cwd(),
          env: {},
          stdout: createBufferedWriter(),
        })
      )

      assert.instanceOf(error, HarnessUsageError)
      assert.include(formatHarnessCliError(error), 'Unknown subcommand "demo-data"')
    })
  )

  it.effect("documents the repository-owned signoff command group", () =>
    Effect.gen(function* () {
      const stdout = createBufferedWriter()
      const result = yield* runHarnessCliEffect({
        argv: ["signoff", "--help"],
        cwd: process.cwd(),
        env: {},
        stdout,
      })

      assert.strictEqual(result.exitCode, 0)
      assert.include(stdout.value(), "signoff <subcommand> [flags]")
      assert.include(stdout.value(), "setup")
      assert.include(stdout.value(), "ci")
      assert.include(stdout.value(), "status")
    })
  )

  it.effect("bootstraps a private root local env through the typed command", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => {
        const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-cli-"))

        fs.writeFileSync(
          path.join(repoRoot, "harness.config.ts"),
          "export default { projectName: 'example' };\n"
        )
        fs.writeFileSync(path.join(repoRoot, ".env.example"), "HARNESS_POSTGRES_URL=\n")

        return repoRoot
      })
      const stdout = createBufferedWriter()
      const result = yield* runHarnessCliEffect({
        argv: ["bootstrap-env"],
        cwd,
        env: {},
        stdout,
      })
      const envPath = path.join(fs.realpathSync(cwd), ".env.local")

      assert.strictEqual(result.exitCode, 0)
      assert.include(stdout.value(), `Prepared root local env: ${envPath}`)
      assert.strictEqual(fs.readFileSync(envPath, "utf8"), "HARNESS_POSTGRES_URL=\n")
      assert.strictEqual(fs.statSync(envPath).mode & 0o777, 0o600)
      assert.isFalse(fs.existsSync(path.join(cwd, ".harness")))
    })
  )

  it.effect("forces the root env without acquiring runtime identity or resources", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => {
        const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-cli-"))

        fs.writeFileSync(
          path.join(repoRoot, "harness.config.ts"),
          "export default { projectName: 'example' };\n"
        )
        fs.writeFileSync(path.join(repoRoot, ".env.example"), "HARNESS_WORKSPACE=new-workspace\n")
        fs.writeFileSync(path.join(repoRoot, ".env.local"), "HARNESS_WORKSPACE=old-workspace\n")

        return repoRoot
      })
      const result = yield* runHarnessCliEffect({
        argv: ["bootstrap-env", "--force"],
        cwd,
        env: {},
        stdout: createBufferedWriter(),
      })

      assert.strictEqual(result.exitCode, 0)
      assert.strictEqual(
        fs.readFileSync(path.join(cwd, ".env.local"), "utf8"),
        "HARNESS_WORKSPACE=new-workspace\n"
      )
      assert.isFalse(fs.existsSync(path.join(cwd, ".harness")))
    })
  )

  it.effect("returns a typed error when bootstrap-env has no tracked example", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), "harness-cli-")))
      const error = yield* Effect.flip(
        runHarnessCliEffect({
          argv: ["bootstrap-env"],
          cwd,
          env: {},
          stdout: createBufferedWriter(),
        })
      )

      assert.instanceOf(error, HarnessRootEnvExampleMissingError)
      assert.include(formatHarnessCliError(error), "Root example env file is missing:")
    })
  )

  it.effect("deliberately migrates a changed workspace lease and rewrites runtime state", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => {
        const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-cli-resources-"))

        fs.writeFileSync(
          path.join(repoRoot, "harness.config.ts"),
          "export default { projectName: 'example' };\n"
        )

        return repoRoot
      })
      const resourceRegistryPath = path.join(cwd, ".test-machine", "resource-leases.json")
      const original = yield* resolveHarnessContextEffect({
        cwd,
        env: { HARNESS_WORKSPACE: "before" },
        resourceRegistryPath,
      })
      yield* writeHarnessRuntimeFilesEffect(original)
      const normalError = yield* Effect.flip(
        resolveHarnessContextEffect({
          cwd,
          env: { HARNESS_WORKSPACE: "after" },
          resourceRegistryPath,
        })
      )
      const stdout = createBufferedWriter()
      const result = yield* runHarnessCliEffect({
        argv: ["resources", "migrate"],
        cwd,
        env: { HARNESS_WORKSPACE: "after" },
        resourceRegistryPath,
        stdout,
      })
      const migrated = yield* resolveHarnessContextEffect({
        cwd,
        env: { HARNESS_WORKSPACE: "after" },
        resourceRegistryPath,
      })
      const repeatedStdout = createBufferedWriter()

      yield* runHarnessCliEffect({
        argv: ["resources", "migrate"],
        cwd,
        env: { HARNESS_WORKSPACE: "after" },
        resourceRegistryPath,
        stdout: repeatedStdout,
      })

      assert.instanceOf(normalError, HarnessContextResolveError)
      assert.include(normalError.message, "pnpm harness resources migrate")
      assert.strictEqual(result.exitCode, 0)
      assert.doesNotThrow(() => {
        const parsed: unknown = JSON.parse(stdout.value())
        void parsed
      })
      assert.include(stdout.value(), '"changed": true')
      assert.include(stdout.value(), '"slug": "after"')
      assert.notStrictEqual(migrated.resourceLease.id, original.resourceLease.id)
      assert.include(fs.readFileSync(migrated.paths.workspaceJson, "utf8"), '"slug": "after"')
      assert.include(repeatedStdout.value(), '"changed": false')
    })
  )

  it.effect("returns typed command errors from harness command boundaries", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), "harness-cli-")))
      const error = yield* Effect.flip(
        runHarnessCliEffect({
          argv: ["codex", "setup"],
          cwd,
          env: {},
          stdout: createBufferedWriter(),
        })
      )

      assert.instanceOf(error, CodexExampleEnvMissingError)
      assert.include(formatHarnessCliError(error), "Codex example env file is missing:")
      assert.isFalse(fs.existsSync(path.join(cwd, ".harness")))
    })
  )

  it.effect("returns typed command errors when Codex is started before local env setup", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), "harness-cli-")))
      const error = yield* Effect.flip(
        runHarnessCliEffect({
          argv: ["codex", "start"],
          cwd,
          env: {},
          stdout: createBufferedWriter(),
        })
      )

      assert.instanceOf(error, CodexLocalEnvMissingError)
      assert.include(formatHarnessCliError(error), "Local Codex env file is missing.")
      assert.isFalse(fs.existsSync(path.join(cwd, ".harness")))
    })
  )
})

describe("mergeHarnessExecEnv", () => {
  it("lets explicit shell values override generated runtime values except private Portless routing", () => {
    const env = mergeHarnessExecEnv({
      nodeExtraCaCerts: "/certs/portless-ca.pem",
      runtimeEnv: {
        DATABASE_URL: "postgres://generated/runtime",
        HARNESS_PORTLESS_PROXY_PORT: "1355",
        HARNESS_WORKSPACE: "generated",
        NEXT_PUBLIC_API_URL: "https://generated.localhost",
        PORTLESS_HTTPS: "0",
        PORTLESS_STATE_DIR: "/generated/portless",
      },
      shellEnv: {
        DATABASE_URL: "postgres://shell/override",
        HARNESS_PORTLESS_PROXY_PORT: "2355",
        HARNESS_WORKSPACE: "shell",
        PORTLESS_HTTPS: "1",
        PORTLESS_STATE_DIR: "/shell/portless",
      },
      workspaceSource: "explicit",
    })

    assert.strictEqual(env.DATABASE_URL, "postgres://shell/override")
    assert.strictEqual(env.HARNESS_WORKSPACE, "shell")
    assert.strictEqual(env.NEXT_PUBLIC_API_URL, "https://generated.localhost")
    assert.strictEqual(env.HARNESS_PORTLESS_PROXY_PORT, "1355")
    assert.strictEqual(env.PORTLESS_HTTPS, "0")
    assert.strictEqual(env.PORTLESS_STATE_DIR, "/generated/portless")
    assert.strictEqual(env.NODE_EXTRA_CA_CERTS, "/certs/portless-ca.pem")
    assert.strictEqual(env[HARNESS_INTERNAL_WORKSPACE_SOURCE_ENV_VAR], "explicit")
  })

  it.effect("preserves an implicit lease through the nested harness exec context", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => createHarnessCliRepo())
      const resourceRegistryPath = path.join(cwd, ".test-machine", "resource-leases.json")
      const original = yield* resolveHarnessContextEffect({
        cwd,
        env: {},
        resourceRegistryPath,
      })
      yield* writeHarnessRuntimeFilesEffect(original)
      const runtimeEnv = yield* readHarnessRuntimeEnvEffect(original)
      const childEnv = mergeHarnessExecEnv({
        runtimeEnv,
        shellEnv: {},
        workspaceSource: original.workspace.source,
      })
      const nested = yield* resolveHarnessContextEffect({
        cwd,
        env: childEnv,
        resourceRegistryPath,
      })

      assert.strictEqual(original.workspace.source, "implicit")
      assert.strictEqual(childEnv[HARNESS_INTERNAL_WORKSPACE_SOURCE_ENV_VAR], "implicit")
      assert.strictEqual(nested.workspace.source, "implicit")
      assert.strictEqual(nested.workspace.slug, original.workspace.slug)
      assert.strictEqual(nested.resourceLease.id, original.resourceLease.id)
    })
  )

  it.effect("keeps a stable operator workspace explicit through nested harness exec", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => createHarnessCliRepo())
      const resourceRegistryPath = path.join(cwd, ".test-machine", "resource-leases.json")
      const shellEnv = { HARNESS_WORKSPACE: "operator-workspace" }
      const original = yield* resolveHarnessContextEffect({
        cwd,
        env: shellEnv,
        resourceRegistryPath,
      })
      yield* writeHarnessRuntimeFilesEffect(original)
      const runtimeEnv = yield* readHarnessRuntimeEnvEffect(original)
      const childEnv = mergeHarnessExecEnv({
        runtimeEnv,
        shellEnv,
        workspaceSource: original.workspace.source,
      })
      const nested = yield* resolveHarnessContextEffect({
        cwd,
        env: childEnv,
        resourceRegistryPath,
      })

      assert.strictEqual(original.workspace.source, "explicit")
      assert.strictEqual(childEnv[HARNESS_INTERNAL_WORKSPACE_SOURCE_ENV_VAR], "explicit")
      assert.strictEqual(nested.workspace.source, "explicit")
      assert.strictEqual(nested.workspace.slug, "operator-workspace")
      assert.strictEqual(nested.resourceLease.id, original.resourceLease.id)
    })
  )

  it.effect("rejects a changed operator workspace inherited from an implicit exec", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => createHarnessCliRepo())
      const resourceRegistryPath = path.join(cwd, ".test-machine", "resource-leases.json")
      const original = yield* resolveHarnessContextEffect({
        cwd,
        env: {},
        resourceRegistryPath,
      })
      yield* writeHarnessRuntimeFilesEffect(original)
      const runtimeEnv = yield* readHarnessRuntimeEnvEffect(original)
      const childEnv = mergeHarnessExecEnv({
        runtimeEnv,
        shellEnv: {},
        workspaceSource: original.workspace.source,
      })
      const error = yield* Effect.flip(
        resolveHarnessContextEffect({
          cwd,
          env: {
            ...childEnv,
            HARNESS_WORKSPACE: "changed-by-operator",
          },
          resourceRegistryPath,
        })
      )

      assert.instanceOf(error, HarnessContextResolveError)
      assert.include(error.message, "workspace identity differs")
      assert.include(error.message, "Requested: changed-by-operator (explicit)")
    })
  )
})

describe("shouldUseHarnessRuntimeEnv", () => {
  it("uses generated worktree env locally and preserves deployment env", () => {
    assert.strictEqual(shouldUseHarnessRuntimeEnv({}), true)
    assert.strictEqual(
      shouldUseHarnessRuntimeEnv({ DEPLOYMENT_RUNTIME: "local", VERCEL: "1" }),
      true
    )
    assert.strictEqual(shouldUseHarnessRuntimeEnv({ DEPLOYMENT_RUNTIME: "self-hosted" }), false)
    assert.strictEqual(shouldUseHarnessRuntimeEnv({ DEPLOYMENT_RUNTIME: "vercel" }), false)
    assert.strictEqual(shouldUseHarnessRuntimeEnv({ VERCEL: "1" }), false)
    assert.strictEqual(shouldUseHarnessRuntimeEnv({ VERCEL_ENV: "preview" }), false)
    assert.strictEqual(shouldUseHarnessRuntimeEnv({ VERCEL_RELATED_PROJECTS: "[]" }), false)
    assert.strictEqual(shouldUseHarnessRuntimeEnv({ VERCEL_URL: "example.vercel.app" }), false)
    assert.strictEqual(shouldUseHarnessRuntimeEnv({ VERCEL: "", VERCEL_ENV: "preview" }), false)
    assert.strictEqual(
      shouldUseHarnessRuntimeEnv({
        VERCEL: "",
        VERCEL_ENV: "",
        VERCEL_RELATED_PROJECTS: "",
        VERCEL_URL: "",
      }),
      true
    )
  })

  it("rejects unsupported deployment runtimes before loading harness state", () => {
    assert.throws(
      () => shouldUseHarnessRuntimeEnv({ DEPLOYMENT_RUNTIME: "remote" }),
      /Invalid DEPLOYMENT_RUNTIME "remote"/
    )
  })
})

function createBufferedWriter() {
  let output = ""

  return {
    value: () => output,
    write: (chunk: string) => {
      output += chunk
    },
  }
}

function createRenameCliRepo(): string {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-cli-rename-"))
  const files = new Map([
    [".codex/environments/environment.toml", 'name = "harness-template"\n'],
    ["harness.config.ts", 'export default { projectName: "harness-template" }\n'],
    ["package.json", '{\n  "name": "harness-template"\n}\n'],
    ["packages/logger/src/env.ts", 'export const name = schema.default("harness-template")\n'],
  ])

  for (const [relativePath, contents] of files) {
    const filePath = path.join(repoRoot, relativePath)

    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, contents)
  }

  execFileSync("git", ["init"], {
    cwd: repoRoot,
    stdio: "ignore",
  })
  execFileSync("git", ["add", "."], {
    cwd: repoRoot,
    stdio: "ignore",
  })

  return repoRoot
}

function createHarnessCliRepo(): string {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-cli-context-"))

  fs.writeFileSync(
    path.join(repoRoot, "harness.config.ts"),
    "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
  )

  return repoRoot
}
