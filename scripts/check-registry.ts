import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { Data, Effect, Schema } from "effect"

import { githubRegistryAddress, registryItems } from "./registry-items.js"

class RegistryFixtureError extends Data.TaggedError("RegistryFixtureError")<{
  readonly cause: unknown
  readonly message: string
  readonly operation: string
}> {}

const repoRoot = path.resolve(import.meta.dirname, "..")
const fixtureTemplate = path.join(repoRoot, "scripts", "fixtures", "registry-consumer")
const BuiltRegistryPack = Schema.Struct({
  $schema: Schema.String,
  name: Schema.String,
  title: Schema.String,
  description: Schema.String,
  registryDependencies: Schema.Array(Schema.String),
  files: Schema.Array(Schema.Unknown),
  docs: Schema.String,
  type: Schema.String,
})

const main = Effect.fn("registry.fixture.check")(function* () {
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const fixtureRoot = yield* makeTemporaryDirectory
      const registryOutput = path.join(fixtureRoot, ".registry-build")

      yield* runOperation("Preparing the registry consumer fixture", () => {
        fs.cpSync(fixtureTemplate, fixtureRoot, { recursive: true })
        fs.cpSync(
          path.join(repoRoot, "packages", "typescript-config"),
          path.join(fixtureRoot, "packages", "typescript-config"),
          { recursive: true }
        )
        fs.cpSync(
          path.join(repoRoot, "packages", "vitest-config"),
          path.join(fixtureRoot, "packages", "vitest-config"),
          { recursive: true }
        )
      })

      yield* runCommand("Building the source registry", [
        "exec",
        "shadcn",
        "build",
        "--cwd",
        repoRoot,
        "--output",
        registryOutput,
      ])

      const localPackPath = yield* createLocalPack(registryOutput)
      yield* assertCleanInstallTargets(fixtureRoot)

      yield* runCommand("Installing the composed registry pack", [
        "exec",
        "shadcn",
        "add",
        "--yes",
        "--cwd",
        fixtureRoot,
        localPackPath,
      ])
      yield* runCommand(
        "Installing fixture dependencies",
        ["install", "--ignore-scripts", "--no-frozen-lockfile"],
        fixtureRoot
      )
      yield* runCommand("Checking fixture workspaces", ["workspace:check"], fixtureRoot)
      yield* runCommand("Checking fixture architecture", ["architecture:check"], fixtureRoot)
      yield* runCommand("Typechecking installed registry packages", ["typecheck"], fixtureRoot)
      yield* runCommand("Building installed registry packages", ["build"], fixtureRoot)
      yield* runCommand("Testing installed registry packages", ["test:unit"], fixtureRoot)

      const result = {
        checks: [
          "pack-dependencies",
          "collision-preflight",
          "install",
          "workspace",
          "architecture",
          "typecheck",
          "build",
          "unit",
        ],
        installedItems: registryItems.map((item) => item.itemName),
        ok: true,
        pack: "pack-runtime-foundation",
      }

      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    })
  )
})

const makeTemporaryDirectory = Effect.acquireRelease(
  runOperation("Creating a disposable registry fixture", () =>
    fs.mkdtempSync(path.join(os.tmpdir(), "harness-registry-fixture-"))
  ),
  (fixtureRoot) =>
    runOperation("Removing the disposable registry fixture", () => {
      fs.rmSync(fixtureRoot, { force: true, recursive: true })
    }).pipe(Effect.orDie)
)

const createLocalPack = Effect.fn("registry.fixture.createLocalPack")(function* (
  registryOutput: string
) {
  const sourcePackPath = path.join(registryOutput, "pack-runtime-foundation.json")
  const localPackPath = path.join(registryOutput, "pack-runtime-foundation.local.json")
  const input = yield* runOperation("Reading the built composed registry pack", () => {
    const source = fs.readFileSync(sourcePackPath, "utf8")
    const parsed: unknown = JSON.parse(source)
    return parsed
  })
  const pack = yield* Schema.decodeUnknownEffect(BuiltRegistryPack)(input).pipe(
    Effect.mapError((cause) => makeFixtureError("Decoding the built registry pack", cause))
  )
  const expectedDependencies = registryItems.map((item) => githubRegistryAddress(item.itemName))

  if (
    pack.name !== "pack-runtime-foundation" ||
    pack.type !== "registry:item" ||
    pack.files.length !== 0 ||
    JSON.stringify(pack.registryDependencies) !== JSON.stringify(expectedDependencies)
  ) {
    return yield* Effect.fail(
      makeFixtureError(
        "Validating the built registry pack",
        new Error(
          JSON.stringify({
            actualDependencies: pack.registryDependencies,
            actualFiles: pack.files.length,
            actualName: pack.name,
            actualType: pack.type,
            expectedDependencies,
          })
        )
      )
    )
  }

  const localPack = {
    ...pack,
    registryDependencies: registryItems.map((item) =>
      path.join(registryOutput, `${item.itemName}.json`)
    ),
  }

  yield* runOperation("Writing the local composed registry pack", () => {
    fs.writeFileSync(localPackPath, `${JSON.stringify(localPack, null, 2)}\n`)
  })

  return localPackPath
})

const assertCleanInstallTargets = Effect.fn("registry.fixture.assertCleanTargets")(function* (
  fixtureRoot: string
) {
  yield* runOperation("Checking registry target collisions", () => {
    const collisions = registryItems
      .filter((item) => fs.existsSync(path.join(fixtureRoot, item.packageDirectory)))
      .map((item) => item.packageDirectory)

    if (collisions.length > 0) {
      throw new Error(`Registry target paths already exist: ${collisions.join(", ")}`)
    }
  })
})

const runCommand = Effect.fn("registry.fixture.command")(function* (
  operation: string,
  args: readonly string[],
  cwd = repoRoot
) {
  yield* runOperation(operation, () => {
    execFileSync("pnpm", [...args], {
      cwd,
      stdio: "inherit",
    })
  })
})

function runOperation<A>(operation: string, run: () => A): Effect.Effect<A, RegistryFixtureError> {
  return Effect.try({
    try: run,
    catch: (cause) => makeFixtureError(operation, cause),
  })
}

function makeFixtureError(operation: string, cause: unknown): RegistryFixtureError {
  return new RegistryFixtureError({
    cause,
    message: `${operation} failed: ${cause instanceof Error ? cause.message : String(cause)}`,
    operation,
  })
}

void Effect.runPromise(main()).catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
