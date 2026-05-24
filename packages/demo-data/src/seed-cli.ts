import { Effect } from "effect"
import { fileURLToPath } from "node:url"

import { readDemoDataRuntimeEnv } from "./env.js"
import { cleanupDemoDataSeedEffect, runDemoDataSeedEffect } from "./seed.js"

type Writable = {
  write(chunk: string): unknown
}

type SeedCliOptions = {
  readonly argv: readonly string[]
  readonly env: NodeJS.ProcessEnv
  readonly stderr: Writable
  readonly stdout: Writable
}

type SeedCliResult = {
  readonly exitCode: number
}

export const runDemoDataSeedCliEffect = Effect.fn("demoData.seed.cli")(function* (
  options: SeedCliOptions
) {
  const argv = normalizeSeedCliArgv(options.argv)
  const command = argv[0]

  if (command === "run") {
    return yield* runSeedCommandEffect({
      ...options,
      argv,
    })
  }

  if (command === "cleanup") {
    return yield* cleanupSeedCommandEffect({
      ...options,
      argv,
    })
  }

  yield* writeOutputEffect(options.stderr, createSeedUsage())

  return {
    exitCode: 1,
  } satisfies SeedCliResult
})

function runSeedCommandEffect(options: SeedCliOptions): Effect.Effect<SeedCliResult> {
  return Effect.gen(function* () {
    const parsed = parseRunCommand(options.argv)

    if (!parsed) {
      yield* writeOutputEffect(options.stderr, createSeedUsage())
      return {
        exitCode: 1,
      } satisfies SeedCliResult
    }

    const result = yield* runDemoDataSeedEffect({
      env: options.env,
      runKey: parsed.runKey,
      scenarioName: parsed.scenarioName,
      stateDir: parsed.stateDir,
    })

    yield* writeOutputEffect(options.stdout, `${JSON.stringify(result, null, 2)}\n`)

    return {
      exitCode: 0,
    } satisfies SeedCliResult
  }).pipe(Effect.catch((error: unknown) => writeSeedErrorEffect(options.stderr, error)))
}

function normalizeSeedCliArgv(argv: readonly string[]): readonly string[] {
  return argv[0] === "--" ? argv.slice(1) : argv
}

function cleanupSeedCommandEffect(options: SeedCliOptions): Effect.Effect<SeedCliResult> {
  return Effect.gen(function* () {
    const parsed = parseCleanupCommand(options.argv)

    if (!parsed) {
      yield* writeOutputEffect(options.stderr, createSeedUsage())
      return {
        exitCode: 1,
      } satisfies SeedCliResult
    }

    const result = yield* cleanupDemoDataSeedEffect({
      env: options.env,
      runKey: parsed.runKey,
      stateDir: parsed.stateDir,
    })

    yield* writeOutputEffect(options.stdout, `${JSON.stringify(result, null, 2)}\n`)

    return {
      exitCode: 0,
    } satisfies SeedCliResult
  }).pipe(Effect.catch((error: unknown) => writeSeedErrorEffect(options.stderr, error)))
}

function writeSeedErrorEffect(stderr: Writable, error: unknown): Effect.Effect<SeedCliResult> {
  return Effect.gen(function* () {
    yield* writeOutputEffect(stderr, `${formatSeedError(error)}\n`)

    return {
      exitCode: 1,
    } satisfies SeedCliResult
  })
}

function parseRunCommand(argv: readonly string[]): {
  readonly runKey: string
  readonly scenarioName: string
  readonly stateDir: string
} | null {
  const scenarioName = argv[1]
  const runKey = argv[2]
  const stateDir = parseStateDirFlag(argv.slice(3))

  return scenarioName && runKey && stateDir
    ? {
        runKey,
        scenarioName,
        stateDir,
      }
    : null
}

function parseCleanupCommand(argv: readonly string[]): {
  readonly runKey: string
  readonly stateDir: string
} | null {
  const runKey = argv[1]
  const stateDir = parseStateDirFlag(argv.slice(2))

  return runKey && stateDir
    ? {
        runKey,
        stateDir,
      }
    : null
}

function parseStateDirFlag(argv: readonly string[]): string | null {
  for (const [index, value] of argv.entries()) {
    if (value === "--state-dir") {
      return argv[index + 1] ?? null
    }
  }

  return null
}

function createSeedUsage(): string {
  return [
    "Usage:",
    "  pnpm --filter @repo/demo-data seed -- run <scenario> <run-key> --state-dir <path>",
    "  pnpm --filter @repo/demo-data seed -- cleanup <run-key> --state-dir <path>",
    "",
  ].join("\n")
}

function writeOutputEffect(output: Writable, text: string): Effect.Effect<void> {
  return Effect.sync(() => {
    output.write(text)
  })
}

function formatSeedError(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    const message = error.message

    return typeof message === "string" ? message : String(message)
  }

  return String(error)
}

async function main(): Promise<void> {
  process.exitCode = await Effect.runPromise(
    Effect.map(
      runDemoDataSeedCliEffect({
        argv: process.argv.slice(2),
        env: readDemoDataRuntimeEnv(),
        stderr: process.stderr,
        stdout: process.stdout,
      }),
      (result) => result.exitCode
    )
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  void main().catch((error) => {
    process.stderr.write(`${formatSeedError(error)}\n`)
    process.exitCode = 1
  })
}
