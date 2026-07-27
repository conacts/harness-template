import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { Data, Effect, Schema } from "effect"

class RenameFixtureError extends Data.TaggedError("RenameFixtureError")<{
  readonly cause: unknown
  readonly message: string
  readonly operation: string
}> {}

const repoRoot = path.resolve(import.meta.dirname, "..")
const projectName = "harness-template-next"
const projectDisplayName = "Harness Template Next"
const projectSnakeName = "harness_template_next"
const RenameCheckOutput = Schema.Struct({
  changed: Schema.Array(
    Schema.Struct({
      path: Schema.String,
      replacements: Schema.Number,
    })
  ),
  mode: Schema.Literal("check"),
  ok: Schema.Boolean,
})

const main = Effect.fn("harness.rename.fixture.check")(function* () {
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const fixtureRoot = yield* makeFixture

      yield* runPnpm(fixtureRoot, "Installing disposable fixture dependencies", [
        "install",
        "--offline",
        "--ignore-scripts",
        "--frozen-lockfile",
      ])
      yield* assertPendingRenameCheck(fixtureRoot)
      yield* runPnpm(fixtureRoot, "Renaming the disposable project", [
        "--silent",
        "rename",
        projectName,
      ])
      yield* runPnpm(fixtureRoot, "Checking idempotent project identity", [
        "--silent",
        "rename",
        projectName,
        "--check",
      ])
      yield* runPnpm(fixtureRoot, "Preparing renamed runtime state", ["runtime:setup"])
      yield* runPnpm(fixtureRoot, "Checking renamed workspaces", ["workspace:check"])
      const fixtureTurboCache = path.join(fixtureRoot, ".turbo", "rename-check-cache")
      yield* runPnpm(fixtureRoot, "Typechecking the renamed repository", [
        "typecheck",
        `--cache-dir=${fixtureTurboCache}`,
      ])
      yield* runPnpm(fixtureRoot, "Building the renamed repository", [
        "build",
        `--cache-dir=${fixtureTurboCache}`,
      ])
      yield* assertRenameFixture(fixtureRoot)

      process.stdout.write(
        `${JSON.stringify(
          {
            checks: [
              "check-json",
              "rename-alias",
              "idempotency",
              "runtime:setup",
              "workspace",
              "typecheck",
              "build",
              "zero-match-scan",
              "turbo-cache-isolation",
            ],
            ok: true,
            projectName,
          },
          null,
          2
        )}\n`
      )
    })
  )
})

const assertPendingRenameCheck = Effect.fn("harness.rename.fixture.assertPendingCheck")(function* (
  fixtureRoot: string
) {
  const stdout = yield* runOperation("Checking pending rename JSON and exit behavior", () => {
    const result = spawnSync("pnpm", ["--silent", "rename", projectName, "--check"], {
      cwd: fixtureRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })

    if (result.error) {
      throw result.error
    }

    if (result.status !== 1) {
      throw new Error(
        `Pending rename check exited with ${String(result.status)} instead of 1: ${result.stderr}`
      )
    }

    return result.stdout
  })
  const input = yield* runOperation("Parsing pending rename JSON", (): unknown =>
    JSON.parse(stdout)
  )
  const result = yield* Schema.decodeUnknownEffect(RenameCheckOutput)(input).pipe(
    Effect.mapError((cause) => makeFixtureError("Decoding pending rename JSON", cause))
  )

  if (result.ok || result.changed.length === 0) {
    return yield* Effect.fail(
      makeFixtureError(
        "Validating pending rename JSON",
        new Error("Check mode must report ok=false while identity changes remain.")
      )
    )
  }
})

const makeFixture = Effect.acquireRelease(
  runOperation("Creating a disposable rename fixture", () => {
    const fixtureParent = fs.mkdtempSync(path.join(os.tmpdir(), "harness-rename-check-"))
    const fixtureRoot = path.join(fixtureParent, projectName)
    fs.mkdirSync(fixtureRoot, { recursive: true })
    copyWorkingTree(fixtureRoot)
    fs.mkdirSync(path.join(fixtureRoot, ".harness"), { recursive: true })
    fs.writeFileSync(path.join(fixtureRoot, ".harness", "rename-sentinel"), "preserve-me\n")
    execFileSync("git", ["init", "--quiet"], { cwd: fixtureRoot })
    execFileSync("git", ["add", "."], { cwd: fixtureRoot })

    return fixtureRoot
  }),
  (fixtureRoot) =>
    runOperation("Removing the disposable rename fixture", () => {
      fs.rmSync(path.dirname(fixtureRoot), { force: true, recursive: true })
    }).pipe(Effect.orDie)
)

const runPnpm = Effect.fn("harness.rename.fixture.command")(function* (
  cwd: string,
  operation: string,
  args: readonly string[]
) {
  yield* runOperation(operation, () => {
    execFileSync("pnpm", [...args], {
      cwd,
      stdio: "inherit",
    })
  })
})

const assertRenameFixture = Effect.fn("harness.rename.fixture.assert")(function* (
  fixtureRoot: string
) {
  yield* runOperation("Inspecting renamed fixture output", () => {
    const rootPackage = fs.readFileSync(path.join(fixtureRoot, "package.json"), "utf8")
    const harnessConfig = fs.readFileSync(path.join(fixtureRoot, "harness.config.ts"), "utf8")
    const sentinel = fs.readFileSync(path.join(fixtureRoot, ".harness", "rename-sentinel"), "utf8")
    const fixtureTurboCache = path.join(fixtureRoot, ".turbo", "rename-check-cache")

    if (!rootPackage.includes(`"name": "${projectName}"`)) {
      throw new Error("Root package identity was not renamed.")
    }

    if (!harnessConfig.includes(`projectName: "${projectName}"`)) {
      throw new Error("Harness config identity was not renamed.")
    }

    if (sentinel !== "preserve-me\n") {
      throw new Error("Rename modified ignored harness runtime state.")
    }

    if (!fs.existsSync(fixtureTurboCache)) {
      throw new Error("Rename fixture did not create its isolated Turbo cache.")
    }

    const zeroMatchProbe = ["__harness", "rename", "zero", "match", "probe__"].join("_")

    if (gitGrepFiles(fixtureRoot, zeroMatchProbe).length !== 0) {
      throw new Error("Zero-match Git scan returned unexpected files.")
    }

    const unresolved = gitGrepFiles(fixtureRoot, "harness-template").filter((filePath) => {
      const absolutePath = path.join(fixtureRoot, filePath)

      if (fs.lstatSync(absolutePath).isSymbolicLink()) {
        return false
      }

      const contents = fs
        .readFileSync(absolutePath, "utf8")
        .replaceAll("conacts/harness-template", "")
        .replaceAll(projectDisplayName, "")
        .replaceAll(projectSnakeName, "")
        .replaceAll(projectName, "")

      return ["Harness Template", "harness_template", "harness-template"].some((token) =>
        contents.includes(token)
      )
    })

    if (unresolved.length > 0) {
      throw new Error(`Old project identity remains in: ${unresolved.join(", ")}`)
    }
  })
})

function copyWorkingTree(fixtureRoot: string): void {
  const files = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }
  )
    .split("\0")
    .filter(Boolean)

  for (const relativePath of files) {
    const sourcePath = path.join(repoRoot, relativePath)
    const destinationPath = path.join(fixtureRoot, relativePath)
    const stat = fs.lstatSync(sourcePath)
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true })

    if (stat.isSymbolicLink()) {
      fs.symlinkSync(fs.readlinkSync(sourcePath), destinationPath)
    } else if (stat.isFile()) {
      fs.copyFileSync(sourcePath, destinationPath)
      fs.chmodSync(destinationPath, stat.mode)
    }
  }
}

function gitGrepFiles(cwd: string, pattern: string): string[] {
  const result = spawnSync("git", ["grep", "-Il", pattern, "--", ":!*.lock"], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })

  if (result.error) {
    throw result.error
  }

  if (result.status === 1) {
    return []
  }

  if (result.status !== 0) {
    throw new Error(`git grep failed with status ${String(result.status)}: ${result.stderr}`)
  }

  return result.stdout.split("\n").filter(Boolean)
}

function runOperation<A>(operation: string, run: () => A): Effect.Effect<A, RenameFixtureError> {
  return Effect.try({
    try: run,
    catch: (cause) => makeFixtureError(operation, cause),
  })
}

function makeFixtureError(operation: string, cause: unknown): RenameFixtureError {
  return new RenameFixtureError({
    cause,
    message: `${operation} failed: ${cause instanceof Error ? cause.message : String(cause)}`,
    operation,
  })
}

void Effect.runPromise(main()).catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
