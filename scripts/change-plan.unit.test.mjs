import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"

import {
  buildChangePlan,
  collectGitChangeSet,
  createRecommendations,
  findDirectlyChangedWorkspaces,
  parseTurboDryRun,
} from "./change-plan.mjs"

test("package-only changes use affected checks without escalating to the full PR gate", () => {
  const recommendations = createRecommendations(
    ["packages/auth/src/session.ts", "packages/auth/src/session.unit.test.ts"],
    { baseRef: "origin/main", headRef: "HEAD" }
  )

  assert.ok(
    recommendations.focusedChecks.some((check) => check.command.startsWith("pnpm change:check"))
  )
  assert.deepEqual(recommendations.escalations, [])
  assert.deepEqual(
    findDirectlyChangedWorkspaces(
      ["packages/auth/src/session.ts"],
      [
        { directory: "apps/app", name: "app" },
        { directory: "packages/auth", name: "@repo/auth" },
      ]
    ),
    ["@repo/auth"]
  )
})

test("database migrations require isolated setup and integration coverage", () => {
  const recommendations = createRecommendations(
    ["packages/db/src/migrations/0042_add_reference_organization.sql"],
    { baseRef: "origin/main", headRef: "HEAD" }
  )
  const commands = recommendations.focusedChecks.map((check) => check.command)

  assert.ok(commands.includes("pnpm db:setup"))
  assert.ok(commands.includes("pnpm test:int"))
})

test("API changes include OpenAPI contract validation", () => {
  const recommendations = createRecommendations(["packages/api/src/modules/widgets/routes.ts"], {
    baseRef: "origin/main",
    headRef: "HEAD",
  })

  assert.ok(recommendations.focusedChecks.some((check) => check.command === "pnpm openapi:check"))
})

test("documentation-only changes skip affected package checks", () => {
  const recommendations = createRecommendations(
    ["docs/harness/development-velocity.md", "packages/auth/README.md"],
    { baseRef: "origin/main", headRef: "HEAD" }
  )

  assert.deepEqual(recommendations.focusedChecks, [
    {
      command: "pnpm docs:check",
      reason: "Documentation or repository shape guidance changed.",
    },
  ])
  assert.deepEqual(recommendations.escalations, [])
})

test("generator changes include the deterministic generator proof", () => {
  const recommendations = createRecommendations(
    ["turbo/generators/templates/package/package.json.hbs"],
    { baseRef: "origin/main", headRef: "HEAD" }
  )

  assert.ok(
    recommendations.focusedChecks.some((check) => check.command === "pnpm generators:check")
  )
})

test("unknown root paths conservatively escalate to the full PR gate", () => {
  const recommendations = createRecommendations(["unexpected-root-config.json"], {
    baseRef: "origin/main",
    headRef: "HEAD",
  })

  assert.deepEqual(recommendations.escalations, [
    {
      command: "pnpm ci:pr",
      reason:
        "Conservative full PR validation is required for unclassified repository-root paths: unexpected-root-config.json.",
    },
  ])
})

test("stacked bases exclude parent-branch commits while retaining dirty and untracked paths", () => {
  const repositoryRoot = mkdtempSync(path.join(os.tmpdir(), "change-plan-git-"))

  try {
    git(repositoryRoot, ["init", "--initial-branch=main"])
    git(repositoryRoot, ["config", "user.email", "change-plan@example.test"])
    git(repositoryRoot, ["config", "user.name", "Change Plan Test"])

    write(repositoryRoot, "packages/example/package.json", '{"name":"@repo/example"}\n')
    write(repositoryRoot, "packages/example/src/base.ts", "export const base = 1\n")
    git(repositoryRoot, ["add", "."])
    git(repositoryRoot, ["commit", "-m", "baseline"])

    git(repositoryRoot, ["switch", "-c", "stack-base"])
    write(repositoryRoot, "docs/parent-only.md", "# Parent\n")
    git(repositoryRoot, ["add", "."])
    git(repositoryRoot, ["commit", "-m", "parent"])

    git(repositoryRoot, ["switch", "-c", "feature"])
    write(repositoryRoot, "packages/example/src/feature.ts", "export const feature = true\n")
    git(repositoryRoot, ["add", "."])
    git(repositoryRoot, ["commit", "-m", "feature"])

    write(repositoryRoot, "packages/example/src/base.ts", "export const base = 2\n")
    write(repositoryRoot, "packages/example/src/staged.ts", "export const staged = true\n")
    git(repositoryRoot, ["add", "packages/example/src/staged.ts"])
    write(repositoryRoot, "notes/untracked.txt", "untracked\n")

    const changes = collectGitChangeSet({
      repositoryRoot,
      baseRef: "stack-base",
      headRef: "HEAD",
    })

    assert.deepEqual(changes.committed, ["packages/example/src/feature.ts"])
    assert.deepEqual(changes.staged, ["packages/example/src/staged.ts"])
    assert.deepEqual(changes.unstaged, ["packages/example/src/base.ts"])
    assert.deepEqual(changes.untracked, ["notes/untracked.txt"])
    assert.equal(changes.workingTreeOverlayIncluded, true)
    assert.deepEqual(changes.changedFiles, [
      "notes/untracked.txt",
      "packages/example/src/base.ts",
      "packages/example/src/feature.ts",
      "packages/example/src/staged.ts",
    ])
    assert.ok(!changes.changedFiles.includes("docs/parent-only.md"))
    assert.equal(changes.mergeBase, git(repositoryRoot, ["rev-parse", "stack-base"]).trim())

    const foreignHeadChanges = collectGitChangeSet({
      repositoryRoot,
      baseRef: "main",
      headRef: "stack-base",
    })

    assert.equal(foreignHeadChanges.workingTreeOverlayIncluded, false)
    assert.deepEqual(foreignHeadChanges.changedFiles, ["docs/parent-only.md"])
    assert.deepEqual(foreignHeadChanges.staged, [])
    assert.deepEqual(foreignHeadChanges.unstaged, [])
    assert.deepEqual(foreignHeadChanges.untracked, [])
  } finally {
    rmSync(repositoryRoot, { recursive: true, force: true })
  }
})

test("Turbo dry-run parsing is minimal, deduplicated, and deterministic", () => {
  const parsed = parseTurboDryRun(
    JSON.stringify({
      packages: ["@repo/ui", "@repo/auth", "@repo/ui"],
      tasks: [
        {
          taskId: "@repo/ui#typecheck",
          package: "@repo/ui",
          task: "typecheck",
          environmentVariables: { values: ["SECRET=value"] },
        },
        {
          taskId: "@repo/auth#test:unit",
          package: "@repo/auth",
          task: "test:unit",
          command: "vitest run",
        },
        {
          taskId: "@repo/auth#test:unit",
          package: "@repo/auth",
          task: "test:unit",
        },
      ],
    })
  )

  assert.deepEqual(parsed, {
    affectedWorkspaces: ["@repo/auth", "@repo/ui"],
    plannedTasks: [
      { workspace: "@repo/auth", task: "test:unit" },
      { workspace: "@repo/ui", task: "typecheck" },
    ],
  })
  assert.ok(!JSON.stringify(parsed).includes("SECRET"))
  assert.ok(!JSON.stringify(parsed).includes("vitest run"))
})

test("plan arrays and conflict surfaces remain deterministically sorted", () => {
  const plan = buildChangePlan({
    baseRef: "stack-base",
    headRef: "HEAD",
    gitChangeSet: {
      baseCommit: "b".repeat(40),
      headCommit: "c".repeat(40),
      mergeBase: "b".repeat(40),
      workingTreeOverlayIncluded: true,
      changedFiles: [
        "pnpm-lock.yaml",
        "packages/ui/src/button.tsx",
        "README.md",
        "packages/ui/src/button.tsx",
      ],
    },
    workspaceOwners: [
      { directory: "packages/ui", name: "@repo/ui" },
      { directory: "apps/app", name: "app" },
    ],
    turboPlan: {
      affectedWorkspaces: ["app", "@repo/ui", "app"],
      plannedTasks: [
        { workspace: "app", task: "typecheck" },
        { workspace: "@repo/ui", task: "test:unit" },
        { workspace: "@repo/ui", task: "test:unit" },
      ],
    },
  })

  assert.deepEqual(plan.changedFiles, ["README.md", "packages/ui/src/button.tsx", "pnpm-lock.yaml"])
  assert.deepEqual(plan.directlyChangedWorkspaces, ["@repo/ui"])
  assert.deepEqual(plan.affectedWorkspaces, ["@repo/ui", "app"])
  assert.deepEqual(plan.plannedTasks, [
    { workspace: "@repo/ui", task: "test:unit" },
    { workspace: "app", task: "typecheck" },
  ])
  assert.deepEqual(
    plan.conflictSurfaces.map((surface) => surface.path),
    ["README.md", "pnpm-lock.yaml"]
  )
  assert.equal(plan.schemaVersion, 1)
  assert.equal(plan.workingTreeOverlayIncluded, true)
  assert.equal(plan.exactHeadHandoff.expectedHead, "c".repeat(40))
})

function git(repositoryRoot, arguments_) {
  return execFileSync("git", arguments_, {
    cwd: repositoryRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })
}

function write(repositoryRoot, relativePath, contents) {
  const destination = path.join(repositoryRoot, relativePath)
  mkdirSync(path.dirname(destination), { recursive: true })
  writeFileSync(destination, contents, "utf8")
}
