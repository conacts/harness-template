import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, it } from "node:test"
import { pathToFileURL } from "node:url"

import {
  assertCleanInstallTargets,
  assertExactInstallDiff,
  assertFixtureSnapshotUnchanged,
  assertInstalledSourcesMatchClaims,
  copyWorkspaceSource,
  createFixtureExpectations,
  normalizeInstallTarget,
  readTaskFixtureSnapshot,
  type SnapshotEntry,
} from "./registry-fixture-support.js"
import type { RegistryWorkspaceManifestInput } from "../packages/harness/src/registry-source-graph/index.js"

const temporaryDirectories: string[] = []

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { force: true, recursive: true })
  }
})

void describe("registry fixture safety support", () => {
  void it("rejects exact, portable-case, and ancestor target collisions", () => {
    const existing = new Map<string, SnapshotEntry>([
      ["packages", { digest: null, kind: "directory" }],
      ["packages/existing.ts", { digest: "sentinel", kind: "file" }],
    ])

    assert.throws(() => {
      assertCleanInstallTargets(existing, ["packages/existing.ts"])
    }, /already exists/)
    assert.throws(() => {
      assertCleanInstallTargets(new Map(), ["packages/Example.ts", "packages/example.ts"])
    }, /collide portably/)
    assert.throws(() => {
      assertCleanInstallTargets(new Map(), ["packages/example", "packages/example/index.ts"])
    }, /ancestor collision/)
    assert.throws(() => {
      assertCleanInstallTargets(
        new Map([["packages/.npmrc.", { digest: "sentinel", kind: "file" }]]),
        ["packages/example.ts"]
      )
    }, /not a normalized relative path/)
  })

  void it("rejects consumer mutation and unclaimed install additions", () => {
    const before = new Map<string, SnapshotEntry>([
      ["actions.manifest.ts", { digest: "before", kind: "file" }],
    ])

    assert.throws(() => {
      assertExactInstallDiff(
        before,
        new Map<string, SnapshotEntry>([
          ["actions.manifest.ts", { digest: "after", kind: "file" }],
        ]),
        []
      )
    }, /changed consumer-owned path/)
    assert.throws(() => {
      assertExactInstallDiff(
        before,
        new Map<string, SnapshotEntry>([
          ["actions.manifest.ts", { digest: "before", kind: "file" }],
          ["unclaimed.txt", { digest: "unexpected", kind: "file" }],
        ]),
        []
      )
    }, /added unexpected files/)
  })

  void it("rejects package-task mutations outside declared output roots", () => {
    const before = new Map<string, SnapshotEntry>([
      ["package.json", { digest: "before", kind: "file" }],
      ["packages/example", { digest: null, kind: "directory" }],
    ])

    assert.throws(() => {
      assertFixtureSnapshotUnchanged(
        before,
        new Map<string, SnapshotEntry>([
          ["package.json", { digest: "after", kind: "file" }],
          ["packages/example", { digest: null, kind: "directory" }],
        ])
      )
    }, /changed fixture path: package.json/)
    assert.throws(() => {
      assertFixtureSnapshotUnchanged(
        before,
        new Map<string, SnapshotEntry>([
          ...before,
          ["permitted-root-file.txt", { digest: "unexpected", kind: "file" }],
        ])
      )
    }, /added an undeclared output: permitted-root-file.txt/)
    assert.throws(() => {
      assertFixtureSnapshotUnchanged(
        before,
        new Map<string, SnapshotEntry>([["package.json", { digest: "before", kind: "file" }]])
      )
    }, /removed fixture path: packages\/example/)
  })

  void it("records dependency symlinks while excluding declared task outputs", () => {
    const fixtureRoot = makeTemporaryDirectory("registry-support-task-snapshot-")
    fs.mkdirSync(path.join(fixtureRoot, "node_modules"), { recursive: true })
    fs.mkdirSync(path.join(fixtureRoot, "packages/example/dist"), { recursive: true })
    fs.mkdirSync(path.join(fixtureRoot, "packages/example/node_modules/.vite"), {
      recursive: true,
    })
    fs.mkdirSync(path.join(fixtureRoot, "packages/example/node_modules/.vite-temp"), {
      recursive: true,
    })
    fs.writeFileSync(path.join(fixtureRoot, "dependency.js"), "export const value = 1\n")
    fs.writeFileSync(path.join(fixtureRoot, "packages/example/dist/index.js"), "generated\n")
    fs.writeFileSync(
      path.join(fixtureRoot, "packages/example/node_modules/.vite/results.json"),
      "{}\n"
    )
    fs.writeFileSync(
      path.join(fixtureRoot, "packages/example/node_modules/.vite-temp/results.json"),
      "{}\n"
    )
    fs.symlinkSync("../dependency.js", path.join(fixtureRoot, "node_modules/dependency"))

    const snapshot = readTaskFixtureSnapshot(fixtureRoot, [
      "packages/example/dist",
      "packages/example/node_modules/.vite",
      "packages/example/node_modules/.vite-temp",
    ])

    assert.deepEqual(snapshot.get("node_modules/dependency")?.kind, "symbolic-link")
    assert.ok(!snapshot.has("packages/example/dist"))
    assert.ok(!snapshot.has("packages/example/dist/index.js"))
    assert.ok(!snapshot.has("packages/example/node_modules/.vite"))
    assert.ok(!snapshot.has("packages/example/node_modules/.vite-temp"))
  })

  void it("rejects installed files that differ from their canonical graph sources", () => {
    const repoRoot = makeTemporaryDirectory("registry-support-source-root-")
    const fixtureRoot = makeTemporaryDirectory("registry-support-install-root-")
    const sourcePath = "packages/example/src/index.ts"
    const targetPath = "packages/example/src/index.ts"
    const claim = {
      itemName: "capability-example",
      sourcePath,
      targetPath,
    }

    fs.mkdirSync(path.join(repoRoot, path.dirname(sourcePath)), { recursive: true })
    fs.mkdirSync(path.join(fixtureRoot, path.dirname(targetPath)), { recursive: true })
    fs.writeFileSync(path.join(repoRoot, sourcePath), "export const value = 1\n")
    fs.writeFileSync(path.join(fixtureRoot, targetPath), "export const value = 1\n")

    assert.doesNotThrow(() => {
      assertInstalledSourcesMatchClaims({ claims: [claim], fixtureRoot, repoRoot })
    })

    fs.writeFileSync(path.join(fixtureRoot, targetPath), "export const value = 2\n")

    assert.throws(() => {
      assertInstalledSourcesMatchClaims({ claims: [claim], fixtureRoot, repoRoot })
    }, /does not match canonical source/)
  })

  void it("rejects credential paths and symlinks in consumer prerequisites", () => {
    const credentialRoot = makeTemporaryDirectory("registry-support-credential-")
    const credentialFixture = makeTemporaryDirectory("registry-support-fixture-")
    fs.mkdirSync(path.join(credentialRoot, "packages/config"), { recursive: true })
    fs.writeFileSync(path.join(credentialRoot, "packages/config/.env.local"), "TOKEN=secret")

    assert.throws(() => {
      copyWorkspaceSource({
        fixtureRoot: credentialFixture,
        repoRoot: credentialRoot,
        workspace: workspaceInput("packages/config/.env.local"),
      })
    }, /forbidden path/)

    const symlinkRoot = makeTemporaryDirectory("registry-support-symlink-")
    const symlinkFixture = makeTemporaryDirectory("registry-support-fixture-")
    const outsideRoot = makeTemporaryDirectory("registry-support-outside-")
    fs.mkdirSync(path.join(symlinkRoot, "packages/config"), { recursive: true })
    fs.writeFileSync(path.join(outsideRoot, "sentinel.ts"), "export const sentinel = true")
    fs.symlinkSync(
      path.join(outsideRoot, "sentinel.ts"),
      path.join(symlinkRoot, "packages/config/index.ts")
    )

    assert.throws(() => {
      copyWorkspaceSource({
        fixtureRoot: symlinkFixture,
        repoRoot: symlinkRoot,
        workspace: workspaceInput("packages/config/index.ts"),
      })
    }, /forbidden path/)
  })

  void it("rejects traversal, backslashes, drive paths, and NUL bytes", () => {
    for (const unsafePath of [
      "../outside",
      "packages\\outside",
      "C:/outside",
      "packages/\0outside",
      "packages/.npmrc.",
      "packages/.codex./state.json",
      "packages/name ",
      "packages/file:stream",
      "packages/CON",
    ]) {
      assert.throws(() => {
        normalizeInstallTarget(unsafePath)
      }, /not a normalized relative path/)
    }
  })

  void it("records the stable Codex worktree container as a forbidden content marker", () => {
    const worktreesRoot = path.join(os.tmpdir(), "owner", ".codex", "worktrees")
    const expectations = createFixtureExpectations({
      installedTargets: [],
      packages: [],
      repoRoot: path.join(worktreesRoot, "1234", "harness-template"),
    })

    assert.ok(expectations.forbiddenContentMarkers.includes(worktreesRoot))
    assert.ok(expectations.forbiddenContentMarkers.includes(pathToFileURL(worktreesRoot).href))
  })

  void it("does not reject a generic parent directory as fixture content", () => {
    const repoRoot = "/workspace/harness-template"
    const expectations = createFixtureExpectations({
      installedTargets: [],
      packages: [],
      repoRoot,
    })

    assert.ok(expectations.forbiddenContentMarkers.includes(repoRoot))
    assert.ok(expectations.forbiddenContentMarkers.includes(pathToFileURL(repoRoot).href))
    assert.ok(!expectations.forbiddenContentMarkers.includes("/workspace"))
    assert.ok(!expectations.forbiddenContentMarkers.includes("file:///workspace"))
  })

  void it("rejects Windows aliases in disposable consumer expectations", () => {
    for (const unsafeTarget of [".npmrc.", "packages/existing.ts:payload"]) {
      const fixtureRoot = makeTemporaryDirectory("registry-support-portable-target-")
      fs.writeFileSync(
        path.join(fixtureRoot, "actions.manifest.ts"),
        'export const fixtureActionCatalog = "consumer-owned-root-catalog"\n'
      )
      fs.writeFileSync(
        path.join(fixtureRoot, "registry-fixture-expectations.json"),
        `${JSON.stringify({
          forbiddenContentMarkers: ["forbidden-parent-marker"],
          installedTargets: [unsafeTarget],
          packages: [],
          schemaVersion: 1,
        })}\n`
      )

      const result = runArchitectureVerifier(fixtureRoot)

      assert.notStrictEqual(result.status, 0)
      assert.match(
        typeof result.stderr === "string" ? result.stderr : "",
        /expected target path is invalid/
      )
    }
  })

  void it("rejects malformed dependency maps in the disposable consumer verifier", () => {
    const fixtureRoot = makeTemporaryDirectory("registry-support-malformed-manifest-")
    const workspaceRoot = path.join(fixtureRoot, "packages/example")
    fs.mkdirSync(workspaceRoot, { recursive: true })
    fs.writeFileSync(
      path.join(fixtureRoot, "actions.manifest.ts"),
      'export const fixtureActionCatalog = "consumer-owned-root-catalog"\n'
    )
    fs.writeFileSync(
      path.join(workspaceRoot, "package.json"),
      `${JSON.stringify({
        dependencies: {},
        devDependencies: {},
        name: "@repo/example",
        optionalDependencies: {},
        peerDependencies: [],
      })}\n`
    )
    fs.writeFileSync(
      path.join(fixtureRoot, "registry-fixture-expectations.json"),
      `${JSON.stringify({
        forbiddenContentMarkers: ["forbidden-parent-marker"],
        installedTargets: ["packages/example/package.json"],
        packages: [
          {
            dependencies: {},
            devDependencies: {},
            name: "@repo/example",
            optionalDependencies: {},
            peerDependencies: {},
            workspace: "packages/example",
          },
        ],
        schemaVersion: 1,
      })}\n`
    )

    const result = runArchitectureVerifier(fixtureRoot)

    assert.notStrictEqual(result.status, 0)
    assert.match(
      typeof result.stderr === "string" ? result.stderr : "",
      /peerDependencies must be a plain object/
    )
  })
})

function runArchitectureVerifier(fixtureRoot: string) {
  return spawnSync(
    process.execPath,
    [
      path.resolve(
        import.meta.dirname,
        "fixtures/registry-consumer/scripts/check-architecture.mjs"
      ),
    ],
    { cwd: fixtureRoot, encoding: "utf8" }
  )
}

function makeTemporaryDirectory(prefix: string): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  temporaryDirectories.push(directory)
  return directory
}

function workspaceInput(sourcePath: string): RegistryWorkspaceManifestInput {
  return {
    dependencies: [],
    lifecycleScripts: [],
    manifestPath: "packages/config/package.json",
    packageName: "@repo/config",
    sourceEntries: [{ kind: "file", path: sourcePath }],
    sourceImports: [],
    surfaces: [],
    workspacePath: "packages/config",
  }
}
