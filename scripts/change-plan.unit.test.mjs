import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import process from "node:process"
import test from "node:test"
import { fileURLToPath } from "node:url"

import {
  buildChangePlan,
  collectWorkingTreeOverlayPaths,
  createRecommendations,
  findDirectlyChangedWorkspaces,
  parseNulSeparatedNameStatus,
  parseTurboDryRun,
  selectDirtyWorkspaces,
} from "./change-plan-core.mjs"
import {
  collectGitChangeSet,
  createChangePlan,
  discoverWorkspaceOwners,
  discoverWorkspaceOwnersAtRef,
  executeChangeChecks,
  runTurboCheckPasses,
  runTurboPlanningPasses,
} from "./change-plan-runtime.mjs"

/**
 * @typedef {{
 *   readonly command: string,
 *   readonly arguments_: readonly string[],
 *   readonly options: { readonly env: NodeJS.ProcessEnv },
 * }} CommandInvocation
 */

void test("package-only changes use affected checks without escalating to the full PR gate", () => {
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

void test("empty ranges preserve the selected non-default refs", () => {
  const recommendations = createRecommendations([], {
    baseRef: "origin/stacked-parent",
    headRef: "feature/empty-range",
  })

  assert.deepEqual(recommendations.focusedChecks, [
    {
      command: "pnpm change:check --base origin/stacked-parent --head feature/empty-range",
      reason: "No changed paths were detected; confirm the selected ref range remains empty.",
    },
  ])
})

void test("database migrations require isolated setup and integration coverage", () => {
  const recommendations = createRecommendations(
    ["packages/db/src/migrations/0042_add_reference_organization.sql"],
    { baseRef: "origin/main", headRef: "HEAD" }
  )
  const commands = recommendations.focusedChecks.map((check) => check.command)

  assert.ok(commands.includes("pnpm db:setup"))
  assert.ok(commands.includes("pnpm test:int"))
})

void test("API changes include OpenAPI and action coverage validation", () => {
  const recommendations = createRecommendations(["packages/api/src/modules/widgets/routes.ts"], {
    baseRef: "origin/main",
    headRef: "HEAD",
  })
  const commands = recommendations.focusedChecks.map((check) => check.command)

  assert.ok(commands.includes("pnpm openapi:check"))
  assert.ok(commands.includes("pnpm actions:check"))
})

void test("catalog-backed action sources include action coverage validation", () => {
  for (const file of [
    "packages/api-client/src/openapi.json",
    "apps/cli/src/commands.documents.ts",
    "packages/agents/src/action-surfaces.ts",
    "packages/exports/src/tools/create-markdown-export.ts",
    "scripts/actions/coverage-catalog.ts",
    "repository.classification.json",
  ]) {
    const recommendations = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })

    assert.ok(
      recommendations.focusedChecks.some((check) => check.command === "pnpm actions:check"),
      `${file} should recommend pnpm actions:check`
    )
  }
})

void test("documentation-only changes skip affected package checks", () => {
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

void test("documentation-only changes retain risk-specific architecture and registry checks", () => {
  for (const file of [
    "packages/example/src/audit/README.md",
    "packages/example/src/queues/README.md",
  ]) {
    const recommendations = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })
    const commands = recommendations.focusedChecks.map((check) => check.command)

    assert.ok(commands.includes("pnpm docs:check"))
    assert.ok(commands.includes("pnpm architecture:check"))
    assert.ok(!commands.some((command) => command.startsWith("pnpm change:check")))
  }

  const changeset = createRecommendations([".changeset/registry-notes.md"], {
    baseRef: "origin/main",
    headRef: "HEAD",
  })
  const changesetCommands = changeset.focusedChecks.map((check) => check.command)

  assert.ok(changesetCommands.includes("pnpm docs:check"))
  assert.ok(changesetCommands.includes("pnpm registry:check"))
  assert.ok(changesetCommands.includes("pnpm invariants:check:strict"))
  assert.ok(!changesetCommands.some((command) => command.startsWith("pnpm change:check")))

  const registryPilot = createRecommendations(["packages/actions/README.md"], {
    baseRef: "origin/main",
    headRef: "HEAD",
  })
  const registryPilotCommands = registryPilot.focusedChecks.map((check) => check.command)

  assert.deepEqual(registryPilotCommands, [
    "pnpm docs:check",
    "pnpm registry:sync",
    "pnpm registry:validate",
    "pnpm registry:check",
    "pnpm invariants:check:strict",
  ])
})

void test("documentation-only behavior paths do not recommend behavior checks", () => {
  for (const file of [
    "apps/app/README.md",
    "packages/journeys/README.md",
    "packages/deployment/README.md",
  ]) {
    const recommendations = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })

    assert.deepEqual(
      recommendations.focusedChecks,
      [
        {
          command: "pnpm docs:check",
          reason: "Documentation or repository shape guidance changed.",
        },
      ],
      `${file} should retain the fast documentation-only plan`
    )
  }
})

void test("generator changes include the deterministic generator proof", () => {
  const recommendations = createRecommendations(
    ["turbo/generators/templates/package/package.json.hbs"],
    { baseRef: "origin/main", headRef: "HEAD" }
  )

  assert.ok(
    recommendations.focusedChecks.some((check) => check.command === "pnpm generators:check")
  )
})

void test("workspace-producing generator templates include workspace contract validation", () => {
  for (const file of [
    "turbo/generators/templates/package/package.json.hbs",
    "turbo/generators/templates/product-domain/package/package.json.hbs",
  ]) {
    const recommendations = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })
    const commands = recommendations.focusedChecks.map((check) => check.command)

    assert.ok(commands.includes("pnpm generators:check"))
    assert.ok(commands.includes("pnpm workspace:check"))
  }
})

void test("top-level workspace manifests include repository shape documentation validation", () => {
  for (const file of ["apps/example/package.json", "packages/example/package.json"]) {
    const recommendations = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })
    const commands = recommendations.focusedChecks.map((check) => check.command)

    assert.ok(commands.includes("pnpm docs:check"), `${file} should recommend pnpm docs:check`)
    assert.ok(
      commands.includes("pnpm registry:validate"),
      `${file} should recommend pnpm registry:validate`
    )
  }
})

void test("distribution policy inputs include focused policy validation", () => {
  for (const file of [
    "distribution.json",
    "LICENSE",
    "package.json",
    "SECURITY.md",
    "packages/actions/source-provenance.json",
    "registry/packs/source-provenance.json",
  ]) {
    const recommendations = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })

    assert.ok(
      recommendations.focusedChecks.some((check) => check.command === "pnpm registry:validate"),
      `${file} should recommend pnpm registry:validate`
    )
  }
})

void test("registry pilot changes recommend the ordered source-registry workflow", () => {
  for (const file of [
    "packages/access/src/service.ts",
    "packages/actions/src/action.ts",
    "packages/logger/src/config.ts",
    "packages/queues/package.json",
    "packages/tools/src/tool.ts",
  ]) {
    const recommendations = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })
    const registryCommands = recommendations.focusedChecks
      .map((check) => check.command)
      .filter((command) => command.startsWith("pnpm registry:"))

    assert.deepEqual(
      registryCommands,
      ["pnpm registry:sync", "pnpm registry:validate", "pnpm registry:check"],
      `${file} should preserve the registry workflow order`
    )
  }
})

void test("distribution and registry paths include the ordered strict invariant handoff proof", () => {
  /** @type {ReadonlyArray<readonly [string, readonly string[]]>} */
  const cases = [
    ["registry/packs/registry.json", ["pnpm registry:check", "pnpm invariants:check:strict"]],
    [
      "packages/actions/registry.json",
      [
        "pnpm registry:sync",
        "pnpm registry:validate",
        "pnpm registry:check",
        "pnpm invariants:check:strict",
      ],
    ],
    [
      "packages/actions/src/action.ts",
      [
        "pnpm registry:sync",
        "pnpm registry:validate",
        "pnpm registry:check",
        "pnpm invariants:check:strict",
      ],
    ],
    [
      "distribution.json",
      ["pnpm registry:validate", "pnpm registry:check", "pnpm invariants:check:strict"],
    ],
    [
      "repository.classification.json",
      ["pnpm registry:validate", "pnpm registry:check", "pnpm invariants:check:strict"],
    ],
    [
      "packages/typescript-config/src/base.json",
      ["pnpm registry:check", "pnpm invariants:check:strict"],
    ],
    ["packages/vitest-config/src/base.ts", ["pnpm registry:check", "pnpm invariants:check:strict"]],
    [
      "packages/harness/src/registry-source-graph/derive.ts",
      ["pnpm registry:validate", "pnpm registry:check", "pnpm invariants:check:strict"],
    ],
    [
      "scripts/report-registry-source-graph.ts",
      ["pnpm registry:validate", "pnpm registry:check", "pnpm invariants:check:strict"],
    ],
    [
      "scripts/registry-fixture-support.ts",
      ["pnpm registry:check", "pnpm invariants:check:strict"],
    ],
    [
      "scripts/fixtures/registry-consumer/scripts/check-architecture.mjs",
      ["pnpm registry:check", "pnpm invariants:check:strict"],
    ],
  ]

  for (const [file, expectedCommands] of cases) {
    const recommendations = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })
    const commands = recommendations.focusedChecks
      .map((check) => check.command)
      .filter((command) =>
        [command.startsWith("pnpm registry:"), command === "pnpm invariants:check:strict"].some(
          Boolean
        )
      )

    assert.deepEqual(commands, expectedCommands, `${file} should preserve strict handoff order`)
  }
})

void test("source edits conservatively include the environment-access lint guardrail", () => {
  for (const file of [
    "apps/api/src/server.ts",
    "packages/auth/src/session.ts",
    "scripts/change-plan-runtime.mjs",
  ]) {
    const recommendations = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })

    assert.ok(
      recommendations.focusedChecks.some((check) => check.command === "pnpm lint"),
      `${file} should recommend pnpm lint`
    )
  }
})

void test("architecture-sensitive paths include every mechanically enforced surface", () => {
  for (const file of [
    "packages/example/package.json",
    "turbo/generators/templates/package/src/service.ts.hbs",
    "packages/example/src/service.ts",
    "packages/example/src/repository/transactions/create.ts",
    "packages/example/src/audit/recorders.ts",
    "packages/example/src/queues/.gitkeep",
  ]) {
    const recommendations = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })

    assert.ok(
      recommendations.focusedChecks.some((check) => check.command === "pnpm architecture:check"),
      `${file} should recommend pnpm architecture:check`
    )
  }
})

void test("repository risk surfaces recommend their owning durable checks", () => {
  const recommendations = createRecommendations(
    [
      "registry/packs/registry.json",
      "Dockerfile.agent",
      "packages/journeys/src/journeys/widgets.e2e.test.ts",
      "scripts/codex/setup-worktree.sh",
    ],
    { baseRef: "origin/main", headRef: "HEAD" }
  )
  const commands = recommendations.focusedChecks.map((check) => check.command)

  assert.ok(commands.includes("pnpm registry:check"))
  assert.ok(commands.includes("pnpm deployment:smoke:self-hosted"))
  assert.ok(commands.includes("pnpm --filter @repo/journeys test:e2e"))
  assert.ok(commands.includes("pnpm codex:worktree-setup:test"))
})

void test("repository policy configs name their owning checks and conservatively run the PR gate", () => {
  const cases = [
    [".oxlintrc.json", "pnpm lint"],
    [".oxfmtrc.json", "pnpm format:check"],
    ["knip.json", "pnpm knip"],
  ]

  for (const [file, owningCommand] of cases) {
    const recommendations = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })
    assert.ok(
      recommendations.focusedChecks.some((check) => check.command === owningCommand),
      `${file} should recommend ${owningCommand}`
    )
    assert.ok(recommendations.escalations.some((check) => check.command === "pnpm ci:pr"))
  }
})

void test("focused paths stay classified while unmatched repository config escalates", () => {
  const changeset = createRecommendations([".changeset/config.json"], {
    baseRef: "origin/main",
    headRef: "HEAD",
  })
  assert.ok(changeset.focusedChecks.some((check) => check.command === "pnpm registry:check"))
  assert.deepEqual(changeset.escalations, [])

  for (const file of ["apps/api/vercel.json", "apps/api/Dockerfile.runtime"]) {
    const deployment = createRecommendations([file], {
      baseRef: "origin/main",
      headRef: "HEAD",
    })
    assert.ok(
      deployment.focusedChecks.some(
        (check) => check.command === "pnpm deployment:smoke:self-hosted"
      )
    )
    assert.deepEqual(deployment.escalations, [])
  }

  const ordinaryPackage = createRecommendations(["packages/auth/src/session.ts"], {
    baseRef: "origin/main",
    headRef: "HEAD",
  })
  assert.ok(
    ordinaryPackage.focusedChecks.some((check) => check.command.startsWith("pnpm change:check"))
  )
  assert.deepEqual(ordinaryPackage.escalations, [])

  const unmatched = createRecommendations([".openai/hosting.json"], {
    baseRef: "origin/main",
    headRef: "HEAD",
  })
  assert.deepEqual(unmatched.escalations, [
    {
      command: "pnpm ci:pr",
      reason:
        "Conservative full PR validation is required for unclassified paths: .openai/hosting.json.",
    },
  ])
})

void test("unknown root paths conservatively escalate to the full PR gate", () => {
  const recommendations = createRecommendations(["unexpected-root-config.json"], {
    baseRef: "origin/main",
    headRef: "HEAD",
  })

  assert.deepEqual(recommendations.escalations, [
    {
      command: "pnpm ci:pr",
      reason:
        "Conservative full PR validation is required for unclassified paths: unexpected-root-config.json.",
    },
  ])
})

void test("stacked bases exclude parent-branch commits while retaining dirty and untracked paths", () => {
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
    assert.notEqual(foreignHeadChanges.headCommit, foreignHeadChanges.checkedOutHeadCommit)
    assert.deepEqual(foreignHeadChanges.changedFiles, ["docs/parent-only.md"])
    assert.deepEqual(foreignHeadChanges.staged, [])
    assert.deepEqual(foreignHeadChanges.unstaged, [])
    assert.deepEqual(foreignHeadChanges.untracked, [])

    let turboCalls = 0
    const errors = [createChangePlan, executeChangeChecks].map((runCommand) =>
      captureError(() =>
        runCommand({
          repositoryRoot,
          baseRef: "main",
          headRef: "stack-base",
          runTurbo() {
            turboCalls += 1
            return { status: 0, stdout: '{"packages":[],"tasks":[]}', stderr: "" }
          },
        })
      )
    )

    for (const error of errors) {
      assert.match(error.message, /Switch to or check out that head/u)
      assert.ok(!error.message.includes("git push"))
      assert.ok(!error.message.includes("signoff"))
    }
    assert.equal(turboCalls, 0)
  } finally {
    rmSync(repositoryRoot, { recursive: true, force: true })
  }
})

void test("NUL-separated Git name-status output preserves both sides of renames", () => {
  assert.deepEqual(
    parseNulSeparatedNameStatus(
      "M\0packages/current/src/edited.ts\0R100\0packages/old/src/moved.ts\0packages/new/src/moved.ts\0"
    ),
    ["packages/current/src/edited.ts", "packages/new/src/moved.ts", "packages/old/src/moved.ts"]
  )

  assert.throws(
    () => parseNulSeparatedNameStatus("R100\0packages/old/src/moved.ts\0"),
    /malformed NUL-separated name-status/u
  )
})

void test("staged cross-workspace renames select both workspace owners", () => {
  const repositoryRoot = createWorkspaceRepository(["old", "new"])

  try {
    write(repositoryRoot, "packages/old/src/moved.ts", "export const moved = true\n")
    git(repositoryRoot, ["add", "."])
    git(repositoryRoot, ["commit", "-m", "add source"])
    git(repositoryRoot, ["mv", "packages/old/src/moved.ts", "packages/new/src/moved.ts"])

    const changes = collectGitChangeSet({
      repositoryRoot,
      baseRef: "HEAD",
      headRef: "HEAD",
    })

    assert.deepEqual(changes.staged, ["packages/new/src/moved.ts", "packages/old/src/moved.ts"])
    assert.deepEqual(
      selectDirtyWorkspaces(changes.staged, [
        { directory: "packages/new", name: "@repo/new" },
        { directory: "packages/old", name: "@repo/old" },
      ]),
      ["@repo/new", "@repo/old"]
    )
  } finally {
    rmSync(repositoryRoot, { recursive: true, force: true })
  }
})

void test("dirty root paths select every workspace for conservative checks", () => {
  const repositoryRoot = createWorkspaceRepository(["alpha", "beta"])

  try {
    write(repositoryRoot, "turbo.json", '{"tasks":{}}\n')
    /** @type {CommandInvocation[]} */
    const invocations = []
    const status = executeChangeChecks({
      repositoryRoot,
      baseRef: "HEAD",
      headRef: "HEAD",
      /**
       * @param {string} command
       * @param {readonly string[]} arguments_
       * @param {{ readonly env: NodeJS.ProcessEnv }} options
       */
      runTurbo(command, arguments_, options) {
        invocations.push({ command, arguments_, options })
        return { status: 0 }
      },
    })

    assert.equal(status, 0)
    assert.equal(invocations.length, 2)
    assert.deepEqual(
      invocations[1].arguments_.filter((argument) => argument.startsWith("--filter=")),
      ["--filter=...@repo/alpha", "--filter=...@repo/beta"]
    )
  } finally {
    rmSync(repositoryRoot, { recursive: true, force: true })
  }
})

void test("deleted dirty workspaces conservatively select every remaining workspace", () => {
  const repositoryRoot = createWorkspaceRepository(["removed", "consumer", "unrelated"])

  try {
    git(repositoryRoot, ["rm", "-r", "packages/removed"])
    /** @type {CommandInvocation[]} */
    const invocations = []
    const plan = createChangePlan({
      repositoryRoot,
      baseRef: "HEAD",
      headRef: "HEAD",
      /**
       * @param {string} command
       * @param {readonly string[]} arguments_
       * @param {{ readonly env: NodeJS.ProcessEnv }} options
       */
      runTurbo(command, arguments_, options) {
        invocations.push({ command, arguments_, options })
        return {
          status: 0,
          stdout: JSON.stringify({ packages: [], tasks: [] }),
          stderr: "",
        }
      },
    })

    assert.deepEqual(plan.dirtyWorkspaces, ["@repo/consumer", "@repo/unrelated"])
    assert.equal(invocations.length, 2)
    assert.deepEqual(
      invocations[1].arguments_.filter((argument) => argument.startsWith("--filter=")),
      ["--filter=...@repo/consumer", "--filter=...@repo/unrelated"]
    )
  } finally {
    rmSync(repositoryRoot, { recursive: true, force: true })
  }
})

void test("dirty workspace package renames conservatively select every current workspace", () => {
  const repositoryRoot = createWorkspaceRepository(["renamed", "consumer", "unrelated"])

  try {
    write(
      repositoryRoot,
      "packages/renamed/package.json",
      `${JSON.stringify({ name: "@repo/new-name" })}\n`
    )
    assert.equal(
      discoverWorkspaceOwners(repositoryRoot).find(
        (workspace) => workspace.directory === "packages/renamed"
      )?.name,
      "@repo/new-name"
    )
    assert.equal(
      discoverWorkspaceOwnersAtRef(repositoryRoot, "HEAD").find(
        (workspace) => workspace.directory === "packages/renamed"
      )?.name,
      "@repo/renamed"
    )
    /** @type {CommandInvocation[]} */
    const invocations = []
    const plan = createChangePlan({
      repositoryRoot,
      baseRef: "HEAD",
      headRef: "HEAD",
      /**
       * @param {string} command
       * @param {readonly string[]} arguments_
       * @param {{ readonly env: NodeJS.ProcessEnv }} options
       */
      runTurbo(command, arguments_, options) {
        invocations.push({ command, arguments_, options })
        return {
          status: 0,
          stdout: JSON.stringify({ packages: [], tasks: [] }),
          stderr: "",
        }
      },
    })

    assert.deepEqual(plan.dirtyWorkspaces, ["@repo/consumer", "@repo/new-name", "@repo/unrelated"])
    assert.equal(invocations.length, 2)
    assert.deepEqual(
      invocations[1].arguments_.filter((argument) => argument.startsWith("--filter=")),
      ["--filter=...@repo/consumer", "--filter=...@repo/new-name", "--filter=...@repo/unrelated"]
    )
  } finally {
    rmSync(repositoryRoot, { recursive: true, force: true })
  }
})

void test("clean committed workspace deletions conservatively check every remaining workspace", () => {
  const repositoryRoot = createWorkspaceRepository(["removed", "consumer", "unrelated"])

  try {
    git(repositoryRoot, ["rm", "-r", "packages/removed"])
    git(repositoryRoot, ["commit", "-m", "remove workspace"])
    assert.equal(git(repositoryRoot, ["status", "--porcelain"]), "")

    /** @type {CommandInvocation[]} */
    const invocations = []
    const status = executeChangeChecks({
      repositoryRoot,
      baseRef: "HEAD^",
      headRef: "HEAD",
      /**
       * @param {string} command
       * @param {readonly string[]} arguments_
       * @param {{ readonly env: NodeJS.ProcessEnv }} options
       */
      runTurbo(command, arguments_, options) {
        invocations.push({ command, arguments_, options })
        return { status: 0 }
      },
    })

    assert.equal(status, 0)
    assert.equal(invocations.length, 2)
    assert.deepEqual(
      invocations[1].arguments_.filter((argument) => argument.startsWith("--filter=")),
      ["--filter=...@repo/consumer", "--filter=...@repo/unrelated"]
    )
  } finally {
    rmSync(repositoryRoot, { recursive: true, force: true })
  }
})

void test("Turbo dry-run parsing is minimal, deduplicated, and deterministic", () => {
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

void test("Turbo planning uses separate affected and dirty-workspace passes", () => {
  /** @type {CommandInvocation[]} */
  const invocations = []
  const outputs = [
    JSON.stringify({
      packages: ["@repo/auth"],
      tasks: [{ package: "@repo/auth", task: "typecheck" }],
    }),
    JSON.stringify({
      packages: ["app", "@repo/ui"],
      tasks: [
        { package: "@repo/ui", task: "test:unit" },
        { package: "app", task: "typecheck" },
      ],
    }),
  ]
  /**
   * @param {string} command
   * @param {readonly string[]} arguments_
   * @param {{ readonly env: NodeJS.ProcessEnv }} options
   */
  const run = (command, arguments_, options) => {
    invocations.push({ command, arguments_, options })
    return {
      status: 0,
      stdout: outputs.shift(),
      stderr: "",
    }
  }

  const plan = runTurboPlanningPasses({
    repositoryRoot: "/repository",
    mergeBase: "base-sha",
    headCommit: "head-sha",
    dirtyWorkspaces: ["@repo/ui", "app", "@repo/ui"],
    run,
  })

  assert.equal(invocations.length, 2)
  assert.ok(invocations[0].arguments_.includes("--affected"))
  assert.ok(!invocations[1].arguments_.includes("--affected"))
  assert.deepEqual(
    invocations[1].arguments_.filter((argument) => argument.startsWith("--filter=")),
    ["--filter=...@repo/ui", "--filter=...app"]
  )
  assert.equal(invocations[0].options.env.TURBO_SCM_BASE, "base-sha")
  assert.equal(invocations[1].options.env.TURBO_SCM_HEAD, "head-sha")
  assert.deepEqual(plan, {
    affectedWorkspaces: ["@repo/auth", "@repo/ui", "app"],
    plannedTasks: [
      { workspace: "@repo/auth", task: "typecheck" },
      { workspace: "@repo/ui", task: "test:unit" },
      { workspace: "app", task: "typecheck" },
    ],
  })
})

void test("failed Turbo discovery does not expose stdout or environment metadata", () => {
  const error = captureError(() =>
    runTurboPlanningPasses({
      repositoryRoot: "/repository",
      mergeBase: "base-sha",
      headCommit: "head-sha",
      dirtyWorkspaces: [],
      run() {
        return {
          status: 17,
          stdout: '{"environmentVariables":{"values":["SECRET=value"]}}',
          stderr: "SECRET=value",
        }
      },
    })
  )

  assert.match(error.message, /exited with status 17/u)
  assert.ok(!error.message.includes("SECRET"))
  assert.ok(!error.message.includes("value"))
  assert.ok(!error.message.includes("environmentVariables"))
})

void test("pnpm silent change plan emits parseable JSON without command banners", () => {
  const repositoryRoot = fileURLToPath(new URL("..", import.meta.url))
  const output = execFileSync(
    "pnpm",
    ["--silent", "change:plan", "--base", "HEAD", "--head", "HEAD"],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    }
  )
  /** @type {unknown} */
  const plan = JSON.parse(output)
  if (!isUnknownRecord(plan)) {
    assert.fail("Expected change:plan to emit a JSON object.")
  }

  assert.equal(plan.schemaVersion, 1)
  assert.equal(plan.baseRef, "HEAD")
  assert.equal(plan.headRef, "HEAD")
})

void test("change plan remains importable when argv has no script path", () => {
  const moduleUrl = new URL("./change-plan.mjs", import.meta.url).href
  const output = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `const { parseCliArguments } = await import(${JSON.stringify(moduleUrl)}); process.stdout.write(JSON.stringify(parseCliArguments([], {})))`,
    ],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }
  )

  assert.deepEqual(JSON.parse(output), {
    command: "plan",
    baseRef: "origin/main",
    headRef: "HEAD",
  })
})

void test("Turbo checks fail if either pass fails and skip the dirty pass when empty", () => {
  /** @type {CommandInvocation[]} */
  const failedInvocations = []
  const statuses = [0, 7]
  const failedStatus = runTurboCheckPasses({
    repositoryRoot: "/repository",
    mergeBase: "base-sha",
    headCommit: "head-sha",
    dirtyWorkspaces: ["@repo/auth"],
    /**
     * @param {string} command
     * @param {readonly string[]} arguments_
     * @param {{ readonly env: NodeJS.ProcessEnv }} options
     */
    run(command, arguments_, options) {
      failedInvocations.push({ command, arguments_, options })
      return { status: statuses.shift() }
    },
  })

  assert.equal(failedStatus, 1)
  assert.equal(failedInvocations.length, 2)
  assert.ok(failedInvocations[0].arguments_.includes("--affected"))
  assert.ok(!failedInvocations[1].arguments_.includes("--affected"))
  assert.ok(failedInvocations[1].arguments_.includes("--filter=...@repo/auth"))
  assert.ok(
    failedInvocations.every((invocation) =>
      invocation.arguments_.includes("--continue=dependencies-successful")
    )
  )

  const affectedFailureStatus = runTurboCheckPasses({
    repositoryRoot: "/repository",
    mergeBase: "base-sha",
    headCommit: "head-sha",
    dirtyWorkspaces: ["@repo/auth"],
    run: sequenceStatusRunner([9, 0]),
  })
  assert.equal(affectedFailureStatus, 1)

  let emptyDirtyWorkspaceInvocations = 0
  const emptyDirtyWorkspaceStatus = runTurboCheckPasses({
    repositoryRoot: "/repository",
    mergeBase: "base-sha",
    headCommit: "head-sha",
    dirtyWorkspaces: [],
    run() {
      emptyDirtyWorkspaceInvocations += 1
      return { status: 0 }
    },
  })

  assert.equal(emptyDirtyWorkspaceStatus, 0)
  assert.equal(emptyDirtyWorkspaceInvocations, 1)
})

void test("plan arrays and conflict surfaces remain deterministically sorted", () => {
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
  assert.equal(plan.workingTreeDirty, false)
  assert.deepEqual(plan.dirtyWorkspaces, [])
  assert.equal(plan.exactHeadHandoff.requiresCommit, false)
  assert.equal(plan.exactHeadHandoff.expectedHead, "c".repeat(40))
})

void test("dirty plans name dirty workspace owners and require commit before push and signoff", () => {
  const gitChangeSet = {
    baseCommit: "a".repeat(40),
    headCommit: "b".repeat(40),
    mergeBase: "a".repeat(40),
    workingTreeOverlayIncluded: true,
    committed: ["packages/auth/src/committed.ts"],
    staged: ["packages/ui/src/staged.tsx"],
    unstaged: ["README.md"],
    untracked: ["packages/ui/src/untracked.tsx"],
    changedFiles: [
      "packages/auth/src/committed.ts",
      "packages/ui/src/staged.tsx",
      "README.md",
      "packages/ui/src/untracked.tsx",
    ],
  }
  const plan = buildChangePlan({
    baseRef: "origin/main",
    headRef: "HEAD",
    gitChangeSet,
    workspaceOwners: [
      { directory: "packages/auth", name: "@repo/auth" },
      { directory: "packages/ui", name: "@repo/ui" },
    ],
    turboPlan: {
      affectedWorkspaces: ["@repo/auth", "@repo/ui"],
      plannedTasks: [],
    },
  })

  assert.deepEqual(collectWorkingTreeOverlayPaths(gitChangeSet), [
    "README.md",
    "packages/ui/src/staged.tsx",
    "packages/ui/src/untracked.tsx",
  ])
  assert.equal(plan.workingTreeDirty, true)
  assert.deepEqual(plan.dirtyWorkspaces, ["@repo/auth", "@repo/ui"])
  assert.deepEqual(plan.changedPaths, {
    committed: ["packages/auth/src/committed.ts"],
    staged: ["packages/ui/src/staged.tsx"],
    unstaged: ["README.md"],
    untracked: ["packages/ui/src/untracked.tsx"],
  })
  assert.equal(plan.exactHeadHandoff.requiresCommit, true)
  assert.equal(plan.exactHeadHandoff.expectedHead, null)
  assert.deepEqual(
    plan.exactHeadHandoff.commands.map((step) => step.command),
    ["git commit", "git push", "pnpm signoff:ci"]
  )
})

/**
 * @param {string} repositoryRoot
 * @param {readonly string[]} arguments_
 */
function git(repositoryRoot, arguments_) {
  return execFileSync("git", arguments_, {
    cwd: repositoryRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })
}

/**
 * @param {string} repositoryRoot
 * @param {string} relativePath
 * @param {string} contents
 */
function write(repositoryRoot, relativePath, contents) {
  const destination = path.join(repositoryRoot, relativePath)
  mkdirSync(path.dirname(destination), { recursive: true })
  writeFileSync(destination, contents, "utf8")
}

/** @param {readonly string[]} workspaceNames */
function createWorkspaceRepository(workspaceNames) {
  const repositoryRoot = mkdtempSync(path.join(os.tmpdir(), "change-plan-workspaces-"))
  git(repositoryRoot, ["init", "--initial-branch=main"])
  git(repositoryRoot, ["config", "user.email", "change-plan@example.test"])
  git(repositoryRoot, ["config", "user.name", "Change Plan Test"])
  for (const workspaceName of workspaceNames) {
    write(
      repositoryRoot,
      `packages/${workspaceName}/package.json`,
      `${JSON.stringify({ name: `@repo/${workspaceName}` })}\n`
    )
    write(
      repositoryRoot,
      `packages/${workspaceName}/src/index.ts`,
      `export const ${workspaceName} = true\n`
    )
  }
  git(repositoryRoot, ["add", "."])
  git(repositoryRoot, ["commit", "-m", "baseline"])
  return repositoryRoot
}

/** @param {number[]} statuses */
function sequenceStatusRunner(statuses) {
  return () => {
    return { status: statuses.shift() ?? 1, stdout: "", stderr: "" }
  }
}

/**
 * @param {() => unknown} callback
 * @returns {Error}
 */
function captureError(callback) {
  try {
    callback()
  } catch (error) {
    return error instanceof Error
      ? error
      : new Error("Non-Error value was thrown.", { cause: error })
  }
  assert.fail("Expected callback to throw.")
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
