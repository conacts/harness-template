import path from "node:path"

import { Effect } from "effect"

import { parseEnvFile, type EnvRecord } from "./env.js"
import {
  CodexExampleEnvMissingError,
  CodexLocalEnvMissingError,
  type CodexSetupError,
  type CodexStartError,
} from "./errors.js"
import { runSyncEffectOrThrow } from "./internal/effect-runtime.js"
import { HarnessFileSystem, HarnessProcess, provideHarnessPlatform } from "./platform.js"

export type CodexSetupOptions = {
  readonly force?: boolean
  readonly repoRoot: string
}

export type CodexSetupResult = {
  readonly created: boolean
  readonly envExamplePath: string
  readonly envPath: string
}

export type CodexSetupEffect = Effect.Effect<CodexSetupResult, CodexSetupError>

export type CodexStartOptions = {
  readonly args?: readonly string[]
  readonly env: NodeJS.ProcessEnv
  readonly repoRoot: string
}

export type CodexStartResult = {
  readonly envPath: string
  readonly exitCode: number
}

export type CodexStartEffect = Effect.Effect<CodexStartResult, CodexStartError>

export const setupCodexLocalEnvEffect = Effect.fn("harness.codex.setupLocalEnv")(function* ({
  force = false,
  repoRoot,
}: CodexSetupOptions) {
  return yield* provideHarnessPlatform(setupCodexLocalEnvProgram({ force, repoRoot }))
})

const setupCodexLocalEnvProgram = Effect.fn("harness.codex.setupLocalEnv.program")(function* ({
  force = false,
  repoRoot,
}: CodexSetupOptions) {
  const fs = yield* HarnessFileSystem
  const targetDir = path.join(repoRoot, ".codex")
  const envExamplePath = path.join(targetDir, ".env.example")
  const envPath = path.join(targetDir, ".env.local")
  const sourceExists = yield* fs.exists(envExamplePath)

  if (!sourceExists) {
    return yield* Effect.fail(new CodexExampleEnvMissingError({ sourcePath: envExamplePath }))
  }

  const targetExists = yield* fs.exists(envPath)

  if (targetExists && !force) {
    yield* fs.makePrivateDirectory(targetDir, {
      operation: "Securing local Codex env directory",
      secureRootDirectory: repoRoot,
    })
    yield* fs.repairPrivateFile(envPath, {
      operation: "Securing local Codex env",
      secureRootDirectory: repoRoot,
    })

    return {
      created: false,
      envExamplePath,
      envPath,
    }
  }

  yield* fs.makePrivateDirectory(targetDir, {
    operation: "Preparing local Codex env directory",
    secureRootDirectory: repoRoot,
  })
  yield* fs.copyPrivateFileAtomic(envExamplePath, envPath, {
    operation: "Preparing local Codex env",
    secureRootDirectory: repoRoot,
  })

  return {
    created: true,
    envExamplePath,
    envPath,
  }
})

export const startCodexEffect = Effect.fn("harness.codex.start")(function* ({
  args = [],
  env,
  repoRoot,
}: CodexStartOptions) {
  return yield* provideHarnessPlatform(startCodexProgram({ args, env, repoRoot }))
})

const startCodexProgram = Effect.fn("harness.codex.start.program")(function* ({
  args,
  env,
  repoRoot,
}: Required<CodexStartOptions>) {
  const fs = yield* HarnessFileSystem
  const process = yield* HarnessProcess
  const envPath = path.join(repoRoot, ".codex", ".env.local")
  const envExists = yield* fs.exists(envPath)

  if (!envExists) {
    return yield* Effect.fail(new CodexLocalEnvMissingError({ envPath }))
  }

  yield* fs.repairPrivateFile(envPath, {
    operation: "Securing local Codex env before launch",
    secureRootDirectory: repoRoot,
  })
  const localEnvText = yield* fs.readText(envPath, {
    operation: "Reading local Codex env",
  })
  const localEnv = omitEmptyEnvValues(parseEnvFile(localEnvText))
  const child = yield* process.spawnInherited({
    args,
    command: "codex",
    cwd: repoRoot,
    env: {
      ...env,
      ...localEnv,
    },
  })

  return {
    envPath,
    exitCode: child.exitCode,
  }
})

export function setupCodexLocalEnvOrThrow(options: CodexSetupOptions): CodexSetupResult {
  return runSyncEffectOrThrow(setupCodexLocalEnvEffect(options))
}

function omitEmptyEnvValues(env: EnvRecord): EnvRecord {
  const nonEmpty: EnvRecord = {}

  for (const [key, value] of Object.entries(env)) {
    if (value !== "") {
      nonEmpty[key] = value
    }
  }

  return nonEmpty
}
