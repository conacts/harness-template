import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { ProjectRenameValidationError } from "./errors.js"
import {
  createProjectRenamePlan,
  normalizeProjectIdentityEffect,
  renameProjectEffect,
} from "./project-rename.js"

describe("project identity normalization", () => {
  it.effect("normalizes a readable project name into deterministic identity forms", () =>
    Effect.gen(function* () {
      const identity = yield* normalizeProjectIdentityEffect("  Acme Control Plane  ")

      assert.deepStrictEqual(identity, {
        displayName: "Acme Control Plane",
        slug: "acme-control-plane",
        snakeName: "acme_control_plane",
      })
    })
  )

  it.effect("rejects empty and overlong normalized names", () =>
    Effect.gen(function* () {
      const emptyError = yield* Effect.flip(normalizeProjectIdentityEffect("---"))
      const longError = yield* Effect.flip(normalizeProjectIdentityEffect("a".repeat(49)))

      assert.instanceOf(emptyError, ProjectRenameValidationError)
      assert.instanceOf(longError, ProjectRenameValidationError)
    })
  )
})

describe("createProjectRenamePlan", () => {
  it.effect("updates project variants while preserving historical repository references", () =>
    Effect.gen(function* () {
      const from = yield* normalizeProjectIdentityEffect("harness-template")
      const to = yield* normalizeProjectIdentityEffect("Acme Platform")
      const plan = createProjectRenamePlan({
        files: [
          {
            contents: [
              "# Harness Template",
              "service=harness-template-api",
              "database=harness_template",
              "repo=conacts/harness-template",
            ].join("\n"),
            path: "README.md",
          },
        ],
        from,
        to,
      })

      assert.include(plan.files[0]?.nextContents ?? "", "# Acme Platform")
      assert.include(plan.files[0]?.nextContents ?? "", "service=acme-platform-api")
      assert.include(plan.files[0]?.nextContents ?? "", "database=acme_platform")
      assert.include(plan.files[0]?.nextContents ?? "", "repo=conacts/harness-template")
      assert.deepStrictEqual(plan.skipped, [
        { path: "README.md", reason: "repository-reference-preserved" },
      ])
      assert.deepStrictEqual(plan.unresolved, [])
    })
  )

  it.effect("accepts every target identity form when it contains the prior identity", () =>
    Effect.gen(function* () {
      const from = yield* normalizeProjectIdentityEffect("harness-template")
      const to = yield* normalizeProjectIdentityEffect("harness-template-next")
      const plan = createProjectRenamePlan({
        files: [
          {
            contents: [
              "# Harness Template",
              "service=harness-template-api",
              "database=harness_template",
            ].join("\n"),
            path: "README.md",
          },
        ],
        from,
        to,
      })

      assert.include(plan.files[0]?.nextContents ?? "", "# Harness Template Next")
      assert.include(plan.files[0]?.nextContents ?? "", "service=harness-template-next-api")
      assert.include(plan.files[0]?.nextContents ?? "", "database=harness_template_next")
      assert.deepStrictEqual(plan.unresolved, [])
    })
  )

  it.effect("preserves target identity forms that already exist before rename", () =>
    Effect.gen(function* () {
      const from = yield* normalizeProjectIdentityEffect("harness-template")
      const to = yield* normalizeProjectIdentityEffect("harness-template-next")
      const contents = [
        "# Harness Template Next",
        "previous=Harness Template",
        "service=harness-template-next",
        "previous-service=harness-template",
        "database=harness_template_next",
        "previous_database=harness_template",
      ].join("\n")
      const plan = createProjectRenamePlan({
        files: [{ contents, path: "existing-targets.txt" }],
        from,
        to,
      })

      assert.strictEqual(
        plan.files[0]?.nextContents,
        [
          "# Harness Template Next",
          "previous=Harness Template Next",
          "service=harness-template-next",
          "previous-service=harness-template-next",
          "database=harness_template_next",
          "previous_database=harness_template_next",
        ].join("\n")
      )
      assert.strictEqual(plan.files[0]?.replacements, 3)
      assert.deepStrictEqual(plan.unresolved, [])
    })
  )

  it.effect("preserves repeated target identity forms that already exist before rename", () =>
    Effect.gen(function* () {
      const from = yield* normalizeProjectIdentityEffect("foo-bar")
      const to = yield* normalizeProjectIdentityEffect("foo-bar-foo-bar")
      const contents = [
        "# Foo Bar Foo Bar",
        "previous=Foo Bar",
        "service=foo-bar-foo-bar",
        "previous-service=foo-bar",
        "database=foo_bar_foo_bar",
        "previous_database=foo_bar",
      ].join("\n")
      const plan = createProjectRenamePlan({
        files: [{ contents, path: "existing-repeated-targets.txt" }],
        from,
        to,
      })

      assert.strictEqual(
        plan.files[0]?.nextContents,
        [
          "# Foo Bar Foo Bar",
          "previous=Foo Bar Foo Bar",
          "service=foo-bar-foo-bar",
          "previous-service=foo-bar-foo-bar",
          "database=foo_bar_foo_bar",
          "previous_database=foo_bar_foo_bar",
        ].join("\n")
      )
      assert.strictEqual(plan.files[0]?.replacements, 3)
      assert.deepStrictEqual(plan.unresolved, [])
    })
  )

  it.effect("reports an old identity formed outside an intentional target replacement", () =>
    Effect.gen(function* () {
      const from = yield* normalizeProjectIdentityEffect("harness-template")
      const to = yield* normalizeProjectIdentityEffect("next-harness")
      const plan = createProjectRenamePlan({
        files: [
          {
            contents: "service=harness-template-template\n",
            path: "service.txt",
          },
        ],
        from,
        to,
      })

      assert.strictEqual(plan.files[0]?.nextContents, "service=next-harness-template\n")
      assert.deepStrictEqual(plan.unresolved, [
        { count: 1, path: "service.txt", token: "harness-template" },
      ])
    })
  )

  it.effect("reports a surviving old identity that overlaps an intentional replacement", () =>
    Effect.gen(function* () {
      const from = yield* normalizeProjectIdentityEffect("aaa")
      const to = yield* normalizeProjectIdentityEffect("aaaa")
      const plan = createProjectRenamePlan({
        files: [{ contents: "aaaa", path: "self-overlap.txt" }],
        from,
        to,
      })

      assert.strictEqual(plan.files[0]?.nextContents, "aaaaa")
      assert.includeDeepMembers(
        [...plan.unresolved],
        [{ count: 1, path: "self-overlap.txt", token: "aaa" }]
      )
    })
  )

  it.effect("reports an old identity spanning adjacent replacement outputs", () =>
    Effect.gen(function* () {
      const from = yield* normalizeProjectIdentityEffect("aaa")
      const to = yield* normalizeProjectIdentityEffect("aa")
      const plan = createProjectRenamePlan({
        files: [{ contents: "aaaaaa", path: "adjacent-overlap.txt" }],
        from,
        to,
      })

      assert.strictEqual(plan.files[0]?.nextContents, "aaaa")
      assert.includeDeepMembers(
        [...plan.unresolved],
        [{ count: 2, path: "adjacent-overlap.txt", token: "aaa" }]
      )
    })
  )
})

describe("renameProjectEffect", () => {
  it.effect("writes tracked identity only and is idempotent", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const repoRoot = yield* makeRenameFixture
        const result = yield* renameProjectEffect({
          currentProjectName: "harness-template",
          mode: "write",
          projectName: "harness-template-next",
          repoRoot,
        })

        assert.isTrue(result.ok)
        assert.isAbove(result.changed.length, 4)
        assert.deepStrictEqual(result.unresolved, [])
        assert.includeDeepMembers(
          [...result.skipped],
          [
            { path: "invalid-utf8.md", reason: "invalid-utf8-tracked-file" },
            { path: "tracked-link.md", reason: "symbolic-link" },
          ]
        )
        assert.strictEqual(
          fs.readFileSync(path.join(repoRoot, ".env.local"), "utf8"),
          "LOGGER_SERVICE_NAME=harness-template\n"
        )
        assert.strictEqual(
          fs.readFileSync(path.join(repoRoot, ".harness", "workspace.json"), "utf8"),
          '{"slug":"harness-template"}\n'
        )
        assert.include(
          fs.readFileSync(path.join(repoRoot, "README.md"), "utf8"),
          "conacts/harness-template"
        )
        assert.strictEqual(
          fs.readFileSync(path.join(repoRoot, ".harness", "symlink-target.md"), "utf8"),
          "harness-template must stay untouched\n"
        )
        assert.deepStrictEqual(
          fs.readFileSync(path.join(repoRoot, "invalid-utf8.md")),
          Buffer.concat([Buffer.from("harness-template"), Buffer.from([0xc3, 0x28])])
        )

        const repeated = yield* renameProjectEffect({
          currentProjectName: "harness-template-next",
          mode: "write",
          projectName: "harness-template-next",
          repoRoot,
        })

        assert.isTrue(repeated.ok)
        assert.deepStrictEqual(repeated.changed, [])
      })
    )
  )

  it.effect("reports check-mode drift without writing", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const repoRoot = yield* makeRenameFixture
        const result = yield* renameProjectEffect({
          currentProjectName: "harness-template",
          mode: "check",
          projectName: "acme-platform",
          repoRoot,
        })

        assert.isFalse(result.ok)
        assert.isAbove(result.changed.length, 4)
        assert.include(
          fs.readFileSync(path.join(repoRoot, "harness.config.ts"), "utf8"),
          'projectName: "harness-template"'
        )
      })
    )
  )
})

const makeRenameFixture = Effect.acquireRelease(
  Effect.sync(() => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-rename-fixture-"))
    const files = new Map([
      [".codex/environments/environment.toml", 'name = "harness-template"\n'],
      [".gitignore", ".env.local\n.harness/\n"],
      ["README.md", "# Harness Template\nrepo=conacts/harness-template\n"],
      ["apps/api/src/env.ts", 'const project = "harness-template-api"\n'],
      ["harness.config.ts", 'export default { projectName: "harness-template" }\n'],
      ["package.json", '{\n  "name": "harness-template"\n}\n'],
      [
        "packages/logger/src/env.ts",
        'export const loggerServiceNameSchema = z.string().default("harness-template")\n',
      ],
      ["packages/payments/metadata.ts", 'export const key = "harness_template_plan"\n'],
    ])

    for (const [relativePath, contents] of files) {
      const filePath = path.join(repoRoot, relativePath)
      fs.mkdirSync(path.dirname(filePath), { recursive: true })
      fs.writeFileSync(filePath, contents)
    }

    fs.writeFileSync(path.join(repoRoot, ".env.local"), "LOGGER_SERVICE_NAME=harness-template\n")
    fs.mkdirSync(path.join(repoRoot, ".harness"), { recursive: true })
    fs.writeFileSync(
      path.join(repoRoot, ".harness", "workspace.json"),
      '{"slug":"harness-template"}\n'
    )
    fs.writeFileSync(
      path.join(repoRoot, ".harness", "symlink-target.md"),
      "harness-template must stay untouched\n"
    )
    fs.symlinkSync(".harness/symlink-target.md", path.join(repoRoot, "tracked-link.md"))
    fs.writeFileSync(
      path.join(repoRoot, "invalid-utf8.md"),
      Buffer.concat([Buffer.from("harness-template"), Buffer.from([0xc3, 0x28])])
    )
    execFileSync("git", ["init", "--quiet"], { cwd: repoRoot })
    execFileSync("git", ["add", "."], { cwd: repoRoot })

    return repoRoot
  }),
  (repoRoot) =>
    Effect.sync(() => {
      fs.rmSync(repoRoot, { force: true, recursive: true })
    })
)
