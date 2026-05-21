import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { resolveHarnessContextEffect } from "./context.js"

describe("resolveHarnessContextEffect", () => {
  it.effect("records explicit diagnostics when git metadata is unavailable", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
      })

      assert.strictEqual(context.repoRoot, repoRoot)
      assert.strictEqual(context.workspace.gitBranch, undefined)
      assert.deepStrictEqual(context.workspace.diagnostics, {
        gitBranch: {
          status: "unavailable",
          warning:
            "Git branch could not be resolved; workspace resources still derive from the path.",
        },
        repoRoot: {
          source: "cwd-fallback",
          warning: "Git repo root could not be resolved; using the current working directory.",
        },
      })
    })
  )

  it.effect("records git repo root and branch diagnostics when git metadata is available", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => {
        const root = createTempHarnessRepo()
        initGitRepo(root)

        return root
      })
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
      })

      assert.strictEqual(context.repoRoot, fs.realpathSync(repoRoot))
      assert.strictEqual(context.workspace.gitBranch, "main")
      assert.deepStrictEqual(context.workspace.diagnostics, {
        gitBranch: {
          status: "resolved",
          warning: null,
        },
        repoRoot: {
          source: "git",
          warning: null,
        },
      })
    })
  )

  it.effect("records detached checkouts without treating HEAD as a branch name", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => {
        const root = createTempHarnessRepo()
        initGitRepo(root)
        const commit = execGit(root, ["rev-parse", "HEAD"]).trim()

        execGit(root, ["checkout", "--detach", commit])

        return root
      })
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
      })

      assert.strictEqual(context.workspace.gitBranch, undefined)
      assert.deepStrictEqual(context.workspace.diagnostics.gitBranch, {
        status: "detached",
        warning: "Git checkout is detached; no branch is recorded in harness diagnostics.",
      })
    })
  )
})

function createTempHarnessRepo(): string {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-context-"))

  fs.writeFileSync(
    path.join(repoRoot, "harness.config.ts"),
    "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
  )

  return repoRoot
}

function initGitRepo(repoRoot: string) {
  execGit(repoRoot, ["init"])
  execGit(repoRoot, ["checkout", "-B", "main"])
  execGit(repoRoot, [
    "-c",
    "user.name=Harness Test",
    "-c",
    "user.email=harness@example.com",
    "commit",
    "--allow-empty",
    "-m",
    "init",
  ])
}

function execGit(repoRoot: string, args: readonly string[]): string {
  return execFileSync("git", [...args], {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  })
}
