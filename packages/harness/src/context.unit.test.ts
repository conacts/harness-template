import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { resolveHarnessContextEffect, resolveHarnessResourceLeaseRequestEffect } from "./context.js"
import { HarnessContextResolveError } from "./errors.js"
import { resolveDefaultHarnessResourceRegistryPath } from "./resource-registry/index.js"
import { resolveResourceWorkspaceSlug } from "./workspace.js"

describe("resolveHarnessContextEffect", () => {
  it.effect("rejects the repository root as private state before changing its permissions", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => {
        const root = createTempHarnessRepo()

        fs.writeFileSync(
          path.join(root, "harness.config.ts"),
          "export default { projectName: 'example', paths: { stateDir: '.' } };\n"
        )
        fs.chmodSync(root, 0o755)

        return root
      })
      const registryPath = testResourceRegistryPath(repoRoot)
      const error = yield* Effect.flip(
        resolveHarnessContextEffect({
          cwd: repoRoot,
          env: {
            HARNESS_WORKSPACE: "agent-one",
          },
          resourceRegistryPath: registryPath,
        })
      )

      assert.instanceOf(error, HarnessContextResolveError)
      assert.include(error.message, "strict descendant directory")
      assert.strictEqual(fileMode(repoRoot), 0o755)
      assert.isFalse(fs.existsSync(registryPath))
    })
  )

  it.effect("passes configured service names into resource lease port seeds", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => {
        const root = createTempHarnessRepo()

        fs.writeFileSync(
          path.join(root, "harness.config.ts"),
          [
            "export default {",
            "  projectName: 'example',",
            "  api: { name: 'backend' },",
            "  postgres: { databasePrefix: 'example' },",
            "};",
            "",
          ].join("\n")
        )

        return root
      })
      const request = yield* resolveHarnessResourceLeaseRequestEffect({
        cwd: repoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
        resourceUserName: "test-user",
      })

      const resourceWorkspaceSlug = resolveResourceWorkspaceSlug({
        userName: "test-user",
        workspaceSlug: "agent-one",
      })

      assert.strictEqual(request.portSeeds.api, `backend.${resourceWorkspaceSlug}`)
      assert.strictEqual(request.portSeeds.app, `app.${resourceWorkspaceSlug}`)
      assert.strictEqual(
        request.portSeeds.studioBridge,
        `studio.${resourceWorkspaceSlug}:drizzle-bridge`
      )
    })
  )

  it.effect("uses the host-shared registry for normal resource lease requests", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const request = yield* resolveHarnessResourceLeaseRequestEffect({
        cwd: repoRoot,
        env: { HARNESS_WORKSPACE: "agent-one" },
        resourceUserName: "test-user",
      })

      assert.strictEqual(request.registryScope, "host-shared")
      assert.strictEqual(request.registryPath, resolveDefaultHarnessResourceRegistryPath())
    })
  )

  it.effect("isolates an explicit workspace across OS users", () =>
    Effect.gen(function* () {
      const fixtureRoot = yield* Effect.sync(() =>
        fs.mkdtempSync(path.join(os.tmpdir(), "harness-context-users-"))
      )
      const firstRepoRoot = yield* Effect.sync(() =>
        createHarnessRepoAt(path.join(fixtureRoot, "alice", "project"))
      )
      const secondRepoRoot = yield* Effect.sync(() =>
        createHarnessRepoAt(path.join(fixtureRoot, "bob", "project"))
      )
      const registryPath = path.join(fixtureRoot, "machine", "resource-leases.json")
      const [alice, bob] = yield* Effect.all(
        [
          resolveHarnessContextEffect({
            cwd: firstRepoRoot,
            env: { HARNESS_WORKSPACE: "shared-agent" },
            resourceRegistryPath: registryPath,
            resourceUserName: "alice",
          }),
          resolveHarnessContextEffect({
            cwd: secondRepoRoot,
            env: { HARNESS_WORKSPACE: "shared-agent" },
            resourceRegistryPath: registryPath,
            resourceUserName: "bob",
          }),
        ],
        { concurrency: "unbounded" }
      )

      assert.strictEqual(alice.workspace.slug, "shared-agent")
      assert.strictEqual(bob.workspace.slug, "shared-agent")
      assert.notStrictEqual(alice.resourceLease.id, bob.resourceLease.id)
      assert.notStrictEqual(alice.resources.apiServiceName, bob.resources.apiServiceName)
      assert.notStrictEqual(alice.resources.databaseName, bob.resources.databaseName)
      assert.notStrictEqual(alice.resources.apiPort, bob.resources.apiPort)
      assert.notStrictEqual(alice.resources.portlessProxyPort, bob.resources.portlessProxyPort)
      assert.notStrictEqual(alice.resources.portlessStateDir, bob.resources.portlessStateDir)
    })
  )

  it.effect("isolates concurrent same-named checkouts with implicit canonical identities", () =>
    Effect.gen(function* () {
      const fixtureRoot = yield* Effect.sync(() =>
        fs.mkdtempSync(path.join(os.tmpdir(), "harness-context-siblings-"))
      )
      const firstRepoRoot = yield* Effect.sync(() =>
        createHarnessRepoAt(path.join(fixtureRoot, "parents", "one", "project"))
      )
      const secondRepoRoot = yield* Effect.sync(() =>
        createHarnessRepoAt(path.join(fixtureRoot, "parents", "two", "project"))
      )
      const registryPath = path.join(fixtureRoot, "machine", "resource-leases.json")
      const [first, second] = yield* Effect.all(
        [
          resolveHarnessContextEffect({
            cwd: firstRepoRoot,
            env: {},
            resourceRegistryPath: registryPath,
          }),
          resolveHarnessContextEffect({
            cwd: secondRepoRoot,
            env: {},
            resourceRegistryPath: registryPath,
          }),
        ],
        { concurrency: "unbounded" }
      )

      assert.strictEqual(first.workspace.source, "implicit")
      assert.strictEqual(second.workspace.source, "implicit")
      assert.notStrictEqual(first.workspace.slug, second.workspace.slug)
      assert.notStrictEqual(first.resourceLease.id, second.resourceLease.id)
      assert.notStrictEqual(first.resources.apiPort, second.resources.apiPort)
      assert.notStrictEqual(first.resources.portlessProxyPort, second.resources.portlessProxyPort)
      assert.notStrictEqual(first.resources.portlessStateDir, second.resources.portlessStateDir)
      assert.notStrictEqual(first.resources.studioBridgePort, second.resources.studioBridgePort)
    })
  )

  it.effect("records explicit diagnostics when git metadata is unavailable", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
      })

      assert.strictEqual(context.repoRoot, fs.realpathSync(repoRoot))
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
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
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
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
      })

      assert.strictEqual(context.workspace.gitBranch, undefined)
      assert.deepStrictEqual(context.workspace.diagnostics.gitBranch, {
        status: "detached",
        warning: "Git checkout is detached; no branch is recorded in harness diagnostics.",
      })
    })
  )

  it.effect("repairs root local env permissions before reading operator values", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => {
        const root = createTempHarnessRepo()

        fs.writeFileSync(path.join(root, ".env.local"), "HARNESS_WORKSPACE=agent-one\n", {
          mode: 0o644,
        })
        fs.chmodSync(path.join(root, ".env.local"), 0o644)

        return root
      })
      const context = yield* resolveHarnessContextEffect({
        cwd: repoRoot,
        env: {},
        resourceRegistryPath: testResourceRegistryPath(repoRoot),
      })

      assert.strictEqual(context.workspace.slug, "agent-one")
      assert.strictEqual(fileMode(path.join(repoRoot, ".env.local")), 0o600)
    })
  )

  it.effect("rejects a symlinked root local env without reading or modifying its target", () =>
    Effect.gen(function* () {
      const fixture = yield* Effect.sync(() => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "harness-context-env-symlink-"))
        const repoRoot = createHarnessRepoAt(path.join(root, "repo"))
        const externalTarget = path.join(root, "external.env")
        const registryPath = path.join(root, "machine", "resource-leases.json")

        fs.writeFileSync(externalTarget, "HARNESS_WORKSPACE=foreign\n", { mode: 0o644 })
        fs.chmodSync(externalTarget, 0o644)
        fs.symlinkSync(externalTarget, path.join(repoRoot, ".env.local"))

        return {
          externalTarget,
          registryPath,
          repoRoot,
        }
      })
      const error = yield* Effect.flip(
        resolveHarnessContextEffect({
          cwd: fixture.repoRoot,
          env: {},
          resourceRegistryPath: fixture.registryPath,
        })
      )

      assert.instanceOf(error, HarnessContextResolveError)
      assert.include(error.message, "not a regular file")
      assert.strictEqual(
        fs.readFileSync(fixture.externalTarget, "utf8"),
        "HARNESS_WORKSPACE=foreign\n"
      )
      assert.strictEqual(fileMode(fixture.externalTarget), 0o644)
      assert.isFalse(fs.existsSync(path.join(fixture.repoRoot, ".harness")))
      assert.isFalse(fs.existsSync(fixture.registryPath))
    })
  )

  it.effect("persists private random seed material and keeps derived secrets stable", () =>
    Effect.gen(function* () {
      const firstRepoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const secondRepoRoot = yield* Effect.sync(() => createTempHarnessRepo())
      const registryPath = testResourceRegistryPath(firstRepoRoot)
      const first = yield* resolveHarnessContextEffect({
        cwd: firstRepoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
        resourceRegistryPath: registryPath,
      })
      const repeated = yield* resolveHarnessContextEffect({
        cwd: firstRepoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-one",
        },
        resourceRegistryPath: registryPath,
      })
      const independent = yield* resolveHarnessContextEffect({
        cwd: secondRepoRoot,
        env: {
          HARNESS_WORKSPACE: "agent-two",
        },
        resourceRegistryPath: registryPath,
      })
      const privateSeed = fs.readFileSync(first.paths.privateSeed, "utf8").trim()

      assert.match(privateSeed, /^[a-f0-9]{64}$/)
      assert.strictEqual(fileMode(first.paths.privateSeed), 0o600)
      assert.strictEqual(fileMode(first.paths.privateDir), 0o700)
      assert.strictEqual(first.resources.betterAuthSecret, repeated.resources.betterAuthSecret)
      assert.strictEqual(
        first.resources.ingressRateLimitIdentitySecret,
        repeated.resources.ingressRateLimitIdentitySecret
      )
      assert.notStrictEqual(
        first.resources.betterAuthSecret,
        independent.resources.betterAuthSecret
      )
      assert.notStrictEqual(
        first.resources.ingressRateLimitIdentitySecret,
        independent.resources.ingressRateLimitIdentitySecret
      )
    })
  )

  it.effect("fails loudly when persisted private seed material is malformed", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => {
        const root = createTempHarnessRepo()
        const privateDir = path.join(root, ".harness", "private")

        fs.mkdirSync(privateDir, { recursive: true })
        fs.writeFileSync(path.join(privateDir, "worktree.seed"), "public-or-corrupt\n")

        return root
      })
      const error = yield* Effect.flip(
        resolveHarnessContextEffect({
          cwd: repoRoot,
          env: {
            HARNESS_WORKSPACE: "agent-one",
          },
          resourceRegistryPath: testResourceRegistryPath(repoRoot),
        })
      )

      assert.instanceOf(error, HarnessContextResolveError)
      assert.include(error.message, "Private harness worktree seed is invalid")
    })
  )

  it.effect("rejects a symlinked harness state ancestor without touching its target", () =>
    Effect.gen(function* () {
      const fixture = yield* Effect.sync(() => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "harness-context-symlink-"))
        const repoRoot = createHarnessRepoAt(path.join(root, "repo"))
        const externalTarget = path.join(root, "external-target")
        const registryPath = path.join(root, "machine", "resource-leases.json")

        fs.mkdirSync(externalTarget)
        fs.symlinkSync(externalTarget, path.join(repoRoot, ".harness"), "dir")

        return {
          externalTarget,
          registryPath,
          repoRoot,
        }
      })
      const error = yield* Effect.flip(
        resolveHarnessContextEffect({
          cwd: fixture.repoRoot,
          env: {
            HARNESS_WORKSPACE: "agent-one",
          },
          resourceRegistryPath: fixture.registryPath,
        })
      )

      assert.instanceOf(error, HarnessContextResolveError)
      assert.include(error.message, "must not contain a symlink")
      assert.deepStrictEqual(fs.readdirSync(fixture.externalTarget), [])
      assert.isFalse(fs.existsSync(fixture.registryPath))
    })
  )
})

function createTempHarnessRepo(): string {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-context-"))

  return createHarnessRepoAt(repoRoot)
}

function createHarnessRepoAt(repoRoot: string): string {
  fs.mkdirSync(repoRoot, { recursive: true })
  fs.writeFileSync(
    path.join(repoRoot, "harness.config.ts"),
    "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
  )

  return repoRoot
}

function testResourceRegistryPath(repoRoot: string): string {
  return path.join(repoRoot, ".test-machine", "resource-leases.json")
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

function fileMode(filePath: string): number {
  return fs.statSync(filePath).mode & 0o777
}
