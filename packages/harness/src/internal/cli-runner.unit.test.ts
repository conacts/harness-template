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
  CodexExampleEnvMissingError,
  CodexLocalEnvMissingError,
  HarnessUsageError,
} from "../errors.js"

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
    })
  )
})

describe("mergeHarnessExecEnv", () => {
  it("lets explicit shell values override generated runtime values", () => {
    const env = mergeHarnessExecEnv({
      nodeExtraCaCerts: "/certs/portless-ca.pem",
      runtimeEnv: {
        DATABASE_URL: "postgres://generated/runtime",
        HARNESS_WORKSPACE: "generated",
        NEXT_PUBLIC_API_URL: "https://generated.localhost",
      },
      shellEnv: {
        DATABASE_URL: "postgres://shell/override",
        HARNESS_WORKSPACE: "shell",
      },
    })

    assert.strictEqual(env.DATABASE_URL, "postgres://shell/override")
    assert.strictEqual(env.HARNESS_WORKSPACE, "shell")
    assert.strictEqual(env.NEXT_PUBLIC_API_URL, "https://generated.localhost")
    assert.strictEqual(env.NODE_EXTRA_CA_CERTS, "/certs/portless-ca.pem")
  })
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
