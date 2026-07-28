import path from "node:path"

import { Effect } from "effect"

import { HarnessRootEnvExampleMissingError, type HarnessRootEnvSetupError } from "./errors.js"
import { runSyncEffectOrThrow } from "./internal/effect-runtime.js"
import { HarnessFileSystem, provideHarnessPlatform } from "./platform.js"

export type HarnessRootEnvSetupOptions = {
  readonly force?: boolean
  readonly repoRoot: string
}

export type HarnessRootEnvSetupResult = {
  readonly created: boolean
  readonly envExamplePath: string
  readonly envPath: string
}

export type HarnessRootEnvSetupEffect = Effect.Effect<
  HarnessRootEnvSetupResult,
  HarnessRootEnvSetupError
>

export const setupRootLocalEnvEffect = Effect.fn("harness.bootstrapEnv.setup")(function* ({
  force = false,
  repoRoot,
}: HarnessRootEnvSetupOptions) {
  return yield* provideHarnessPlatform(setupRootLocalEnvProgram({ force, repoRoot }))
})

const setupRootLocalEnvProgram = Effect.fn("harness.bootstrapEnv.setup.program")(function* ({
  force = false,
  repoRoot,
}: HarnessRootEnvSetupOptions) {
  const fs = yield* HarnessFileSystem
  const envExamplePath = path.join(repoRoot, ".env.example")
  const envPath = path.join(repoRoot, ".env.local")
  const sourceExists = yield* fs.exists(envExamplePath)

  if (!sourceExists) {
    return yield* Effect.fail(new HarnessRootEnvExampleMissingError({ sourcePath: envExamplePath }))
  }

  const targetExists = yield* fs.exists(envPath)

  if (targetExists && !force) {
    yield* fs.repairPrivateFile(envPath, {
      operation: "Securing root local env",
      secureParentDirectory: false,
      secureRootDirectory: repoRoot,
    })

    return {
      created: false,
      envExamplePath,
      envPath,
    }
  }

  yield* fs.copyPrivateFileAtomic(envExamplePath, envPath, {
    operation: "Preparing root local env",
    secureParentDirectory: false,
    secureRootDirectory: repoRoot,
  })

  return {
    created: true,
    envExamplePath,
    envPath,
  }
})

export function setupRootLocalEnvOrThrow(
  options: HarnessRootEnvSetupOptions
): HarnessRootEnvSetupResult {
  return runSyncEffectOrThrow(setupRootLocalEnvEffect(options))
}
