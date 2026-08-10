import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"

import { HarnessCommandError } from "./errors.js"
import {
  runSignoffCiEffect,
  setupSignoffEffect,
  SIGNOFF_EXTENSION_REPOSITORY,
  SIGNOFF_EXTENSION_REVISION,
  SIGNOFF_STATUS_CONTEXT,
  type SignoffCommandOutcome,
  type SignoffCommandRunner,
  type SignoffCommandSpec,
} from "./signoff.js"
import { createSignoffTimingSession, type SignoffTimingRecord } from "./signoff-timing.js"

const HEAD = "1234567890abcdef1234567890abcdef12345678"

describe("setupSignoffEffect", () => {
  it.effect("accepts only the reviewed extension revision", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner()
      const report = yield* setupSignoffEffect({ check: true, cwd: "/repo", env: {} }, fake.runner)

      assert.isTrue(report.ok)
      assert.isTrue(report.extension.pinned)
      assert.strictEqual(report.extension.repository, SIGNOFF_EXTENSION_REPOSITORY)
      assert.strictEqual(report.extension.revision, SIGNOFF_EXTENSION_REVISION.slice(0, 8))
      assert.deepStrictEqual(fake.calls, [
        "capture gh extension list",
        "capture gh signoff version",
      ])
    })
  )

  it.effect("reports an actionable check failure without installing", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner({ extensionInstalled: false })
      const report = yield* setupSignoffEffect({ check: true, cwd: "/repo", env: {} }, fake.runner)

      assert.isFalse(report.ok)
      assert.strictEqual(report.failure?.code, "extension-not-pinned")
      assert.deepStrictEqual(fake.calls, ["capture gh extension list"])
    })
  )

  it.effect("reinstalls an outdated extension from the reviewed repository before pinning", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner({ extensionRevision: "deadbeef" })
      const report = yield* setupSignoffEffect({ check: false, cwd: "/repo", env: {} }, fake.runner)

      assert.isTrue(report.ok)
      assert.isTrue(report.extension.pinned)
      assert.deepStrictEqual(fake.calls, [
        "capture gh extension list",
        "capture gh extension remove signoff",
        `capture gh extension install ${SIGNOFF_EXTENSION_REPOSITORY} --pin ${SIGNOFF_EXTENSION_REVISION}`,
        "capture gh extension list",
        "capture gh signoff version",
      ])
    })
  )

  it.effect("refuses to replace a signoff command installed from another repository", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner({ extensionRepository: "example/gh-signoff" })
      const report = yield* setupSignoffEffect({ check: false, cwd: "/repo", env: {} }, fake.runner)

      assert.isFalse(report.ok)
      assert.strictEqual(report.failure?.code, "extension-repository-mismatch")
      assert.isNull(report.extension.version)
      assert.deepStrictEqual(fake.calls, ["capture gh extension list"])
    })
  )

  it.effect("does not execute an extension at an unreviewed revision during checks", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner({ extensionRevision: "deadbeef" })
      const report = yield* setupSignoffEffect({ check: true, cwd: "/repo", env: {} }, fake.runner)

      assert.isFalse(report.ok)
      assert.strictEqual(report.failure?.code, "extension-not-pinned")
      assert.isNull(report.extension.version)
      assert.deepStrictEqual(fake.calls, ["capture gh extension list"])
    })
  )
})

describe("runSignoffCiEffect", () => {
  it.effect("runs checks before publishing signoff for the exact pushed head", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner()
      const report = yield* runSignoffCiEffect(
        { cwd: "/repo", env: {}, timing: fake.timing },
        fake.runner
      )

      assert.isTrue(report.ok)
      assert.strictEqual(report.checkedHead, HEAD)
      assert.strictEqual(report.pushedHead, HEAD)
      assert.strictEqual(report.context, SIGNOFF_STATUS_CONTEXT)
      assert.isBelow(
        fake.calls.indexOf("inherit pnpm ci:pr"),
        fake.calls.indexOf("inherit gh signoff ci")
      )
      assert.strictEqual(fake.calls.at(-1)?.startsWith("capture gh api "), true)
      assert.deepStrictEqual(fake.timingRecords, [
        {
          schemaVersion: 1,
          kind: "signoff-timing",
          recordedAt: "2026-08-01T00:00:00.000Z",
          commit: HEAD,
          status: "success",
          totalMs: 50,
          phases: [
            { name: "preflight", status: "success", durationMs: 10 },
            { name: "checks", status: "success", durationMs: 10 },
            { name: "repository-readback", status: "success", durationMs: 10 },
            { name: "publish", status: "success", durationMs: 10 },
            { name: "status-readback", status: "success", durationMs: 10 },
          ],
        },
      ])
    })
  )

  it.effect("creates fresh timing state for each Effect execution", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner()
      const signoff = runSignoffCiEffect(
        { cwd: "/repo", env: {}, timing: fake.timing },
        fake.runner
      )

      fake.timing.now()
      const first = yield* signoff
      const second = yield* signoff

      assert.isTrue(first.ok)
      assert.isTrue(second.ok)
      assert.strictEqual(fake.timingRecords.length, 2)
      for (const record of fake.timingRecords) {
        assert.strictEqual(record.totalMs, 50)
        assert.deepStrictEqual(record.phases, [
          { name: "preflight", status: "success", durationMs: 10 },
          { name: "checks", status: "success", durationMs: 10 },
          { name: "repository-readback", status: "success", durationMs: 10 },
          { name: "publish", status: "success", durationMs: 10 },
          { name: "status-readback", status: "success", durationMs: 10 },
        ])
      }
    })
  )

  it.effect("writes default timing evidence at the resolved repository root", () =>
    Effect.gen(function* () {
      const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "harness-signoff-timing-test-"))
      const repositoryRoot = path.join(temporaryRoot, "repository")
      const packageDirectory = path.join(repositoryRoot, "packages", "harness")
      mkdirSync(packageDirectory, { recursive: true })

      try {
        const fake = createFakeRunner({ repoRoot: repositoryRoot })
        const report = yield* runSignoffCiEffect(
          {
            cwd: packageDirectory,
            env: {},
            timing: {
              now: fake.timing.now,
              recordedAt: fake.timing.recordedAt,
            },
          },
          fake.runner
        )

        assert.isTrue(report.ok)
        assert.isFalse(existsSync(path.join(packageDirectory, ".harness")))
        const record: unknown = JSON.parse(
          readFileSync(
            path.join(repositoryRoot, ".harness", "logs", "signoff-timing.jsonl"),
            "utf8"
          )
        )
        if (!isUnknownRecord(record)) {
          throw new Error("expected signoff timing record")
        }
        assert.strictEqual(record.commit, HEAD)
        assert.strictEqual(record.status, "success")
      } finally {
        rmSync(temporaryRoot, { force: true, recursive: true })
      }
    })
  )

  it("creates and repairs private signoff timing paths under umask 022", () => {
    const repositoryRoot = mkdtempSync(
      path.join(os.tmpdir(), "harness-signoff-timing-permissions-test-")
    )
    const stateDirectory = path.join(repositoryRoot, ".harness")
    const logDirectory = path.join(stateDirectory, "logs")
    const logPath = path.join(logDirectory, "signoff-timing.jsonl")
    mkdirSync(path.join(repositoryRoot, ".git"))

    const originalUmask = process.umask(0o022)

    try {
      createSignoffTimingSession(repositoryRoot).finish({ commit: HEAD, ok: true })

      assert.strictEqual(fileMode(stateDirectory), 0o700)
      assert.strictEqual(fileMode(logDirectory), 0o700)
      assert.strictEqual(fileMode(logPath), 0o600)

      chmodSync(stateDirectory, 0o755)
      chmodSync(logDirectory, 0o755)
      chmodSync(logPath, 0o644)

      createSignoffTimingSession(repositoryRoot).finish({ commit: HEAD, ok: true })

      assert.strictEqual(fileMode(stateDirectory), 0o700)
      assert.strictEqual(fileMode(logDirectory), 0o700)
      assert.strictEqual(fileMode(logPath), 0o600)
      assert.lengthOf(readFileSync(logPath, "utf8").trim().split("\n"), 2)
    } finally {
      process.umask(originalUmask)
      rmSync(repositoryRoot, { force: true, recursive: true })
    }
  })

  it.effect("keeps first-capture failure timing at the repository root", () =>
    Effect.gen(function* () {
      const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "harness-signoff-timing-test-"))
      const repositoryRoot = path.join(temporaryRoot, "repository")
      const packageDirectory = path.join(repositoryRoot, "packages", "harness")
      mkdirSync(path.join(repositoryRoot, ".git"), { recursive: true })
      mkdirSync(packageDirectory, { recursive: true })

      try {
        const fake = createFakeRunner({
          captureFailure: "capture git rev-parse --show-toplevel",
        })
        const error = yield* Effect.flip(
          runSignoffCiEffect(
            {
              cwd: packageDirectory,
              env: {},
              timing: {
                now: fake.timing.now,
                recordedAt: fake.timing.recordedAt,
              },
            },
            fake.runner
          )
        )

        assert.instanceOf(error, HarnessCommandError)
        assert.isFalse(existsSync(path.join(packageDirectory, ".harness")))
        const record: unknown = JSON.parse(
          readFileSync(
            path.join(repositoryRoot, ".harness", "logs", "signoff-timing.jsonl"),
            "utf8"
          )
        )
        if (!isUnknownRecord(record)) {
          throw new Error("expected signoff timing record")
        }
        assert.strictEqual(record.commit, "unknown")
        assert.strictEqual(record.status, "failure")
      } finally {
        rmSync(temporaryRoot, { force: true, recursive: true })
      }
    })
  )

  it.effect("records a failed attempt when the command runner fails", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner({
        captureFailure: "capture git rev-parse --show-toplevel",
      })
      const error = yield* Effect.flip(
        runSignoffCiEffect({ cwd: "/repo", env: {}, timing: fake.timing }, fake.runner)
      )

      assert.instanceOf(error, HarnessCommandError)
      assert.notInclude(fake.calls, "inherit pnpm ci:pr")
      assert.notInclude(fake.calls, "inherit gh signoff ci")
      assert.deepStrictEqual(fake.timingRecords, [
        {
          schemaVersion: 1,
          kind: "signoff-timing",
          recordedAt: "2026-08-01T00:00:00.000Z",
          commit: "unknown",
          status: "failure",
          totalMs: 10,
          phases: [{ name: "preflight", status: "failure", durationMs: 10 }],
        },
      ])
    })
  )

  it.effect("refuses a dirty tree before checks or publication", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner({ dirty: true })
      const report = yield* runSignoffCiEffect(
        { cwd: "/repo", env: {}, timing: fake.timing },
        fake.runner
      )

      assert.isFalse(report.ok)
      assert.strictEqual(report.failure?.code, "dirty-worktree")
      assert.notInclude(fake.calls, "inherit pnpm ci:pr")
      assert.notInclude(fake.calls, "inherit gh signoff ci")
      assert.deepStrictEqual(fake.timingRecords[0]?.phases, [
        { name: "preflight", status: "failure", durationMs: 10 },
      ])
    })
  )

  it.effect("never publishes a success status when the canonical gate fails", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner({ checksExitCode: 1 })
      const report = yield* runSignoffCiEffect(
        { cwd: "/repo", env: {}, timing: fake.timing },
        fake.runner
      )

      assert.isFalse(report.ok)
      assert.strictEqual(report.failure?.code, "checks-failed")
      assert.include(fake.calls, "inherit pnpm ci:pr")
      assert.notInclude(fake.calls, "inherit gh signoff ci")
    })
  )

  it.effect("refuses a local head that is not the exact pushed commit", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner({
        pushedHead: "abcdefabcdefabcdefabcdefabcdefabcdefabcd",
      })
      const report = yield* runSignoffCiEffect(
        { cwd: "/repo", env: {}, timing: fake.timing },
        fake.runner
      )

      assert.isFalse(report.ok)
      assert.strictEqual(report.failure?.code, "head-not-pushed")
      assert.notInclude(fake.calls, "inherit pnpm ci:pr")
      assert.notInclude(fake.calls, "inherit gh signoff ci")
    })
  )

  it.effect("refuses the repository default branch", () =>
    Effect.gen(function* () {
      const fake = createFakeRunner({ branch: "main" })
      const report = yield* runSignoffCiEffect(
        { cwd: "/repo", env: {}, timing: fake.timing },
        fake.runner
      )

      assert.isFalse(report.ok)
      assert.strictEqual(report.failure?.code, "default-branch-refused")
      assert.notInclude(fake.calls, "inherit pnpm ci:pr")
    })
  )
})

type FakeRunnerOptions = {
  readonly branch?: string
  readonly captureFailure?: string
  readonly checksExitCode?: number
  readonly dirty?: boolean
  readonly extensionInstalled?: boolean
  readonly extensionRepository?: string
  readonly extensionRevision?: string
  readonly pushedHead?: string
  readonly repoRoot?: string
}

function createFakeRunner(options: FakeRunnerOptions = {}) {
  const calls: string[] = []
  const timingRecords: SignoffTimingRecord[] = []
  const branch = options.branch ?? "codex/signoff"
  let clockMs = 0
  let extensionInstalled = options.extensionInstalled ?? true
  let extensionRepository = options.extensionRepository ?? SIGNOFF_EXTENSION_REPOSITORY
  let extensionRevision = options.extensionRevision ?? SIGNOFF_EXTENSION_REVISION.slice(0, 8)

  const runner: SignoffCommandRunner = {
    capture: (spec) => {
      const call = formatCall("capture", spec)
      calls.push(call)

      if (options.captureFailure === call) {
        return Effect.fail(
          new HarnessCommandError({
            cause: new Error("spawn failed"),
            command: [spec.command, ...spec.args].join(" "),
          })
        )
      }

      return Effect.sync(() => {
        if (matches(spec, "git", ["rev-parse", "--show-toplevel"])) {
          return outcome(`${options.repoRoot ?? "/repo"}\n`)
        }

        if (matches(spec, "gh", ["extension", "list"])) {
          return !extensionInstalled
            ? outcome("")
            : outcome(`gh signoff\t${extensionRepository}\t${extensionRevision}\n`)
        }

        if (matches(spec, "gh", ["signoff", "version"])) {
          return outcome("gh-signoff 0.2.1\n")
        }

        if (matches(spec, "gh", ["extension", "remove", "signoff"])) {
          extensionInstalled = false
          return outcome("")
        }

        if (
          matches(spec, "gh", [
            "extension",
            "install",
            SIGNOFF_EXTENSION_REPOSITORY,
            "--pin",
            SIGNOFF_EXTENSION_REVISION,
          ])
        ) {
          extensionInstalled = true
          extensionRepository = SIGNOFF_EXTENSION_REPOSITORY
          extensionRevision = SIGNOFF_EXTENSION_REVISION.slice(0, 8)
          return outcome("")
        }

        if (matches(spec, "git", ["rev-parse", "--abbrev-ref", "HEAD"])) {
          return outcome(`${branch}\n`)
        }

        if (matches(spec, "gh", ["repo", "view"])) {
          return outcome("main\n")
        }

        if (matches(spec, "git", ["status", "--porcelain"])) {
          return outcome(options.dirty === true ? " M package.json\n" : "")
        }

        if (matches(spec, "git", ["rev-parse", "HEAD"])) {
          return outcome(`${HEAD}\n`)
        }

        if (matches(spec, "git", ["rev-parse", "@{push}"])) {
          return outcome(`${options.pushedHead ?? HEAD}\n`)
        }

        if (matches(spec, "gh", ["api"])) {
          return outcome("success\n")
        }

        return outcome("")
      })
    },
    inherit: (spec) =>
      Effect.sync(() => {
        calls.push(formatCall("inherit", spec))

        return {
          exitCode:
            matches(spec, "pnpm", ["ci:pr"]) && options.checksExitCode !== undefined
              ? options.checksExitCode
              : 0,
        }
      }),
  }

  return {
    calls,
    runner,
    timing: {
      now: () => {
        const current = clockMs
        clockMs += 10
        return current
      },
      recordedAt: () => "2026-08-01T00:00:00.000Z",
      write: (record: SignoffTimingRecord) => timingRecords.push(record),
    },
    timingRecords,
  }
}

function formatCall(mode: "capture" | "inherit", spec: SignoffCommandSpec): string {
  return [mode, spec.command, ...spec.args].join(" ")
}

function matches(
  spec: SignoffCommandSpec,
  command: string,
  leadingArgs: readonly string[]
): boolean {
  return (
    spec.command === command &&
    leadingArgs.every((argument, index) => spec.args[index] === argument)
  )
}

function outcome(stdout: string, exitCode = 0): SignoffCommandOutcome {
  return { exitCode, stderr: "", stdout }
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function fileMode(filePath: string): number {
  return statSync(filePath).mode & 0o777
}
