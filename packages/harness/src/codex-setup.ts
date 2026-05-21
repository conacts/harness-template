import path from "node:path"

import { Effect } from "effect"

import { CodexExampleConfigMissingError, type CodexSetupError } from "./errors.js"
import { runSyncEffectOrThrow } from "./internal/effect-runtime.js"
import { HarnessFileSystem, provideHarnessPlatform } from "./platform.js"

export type CodexSetupOptions = {
  readonly force?: boolean
  readonly repoRoot: string
}

export type CodexSetupResult = {
  readonly created: boolean
  readonly sourcePath: string
  readonly targetPath: string
}

export type CodexSetupEffect = Effect.Effect<CodexSetupResult, CodexSetupError>

export const setupCodexConfigEffect = Effect.fn("harness.codex.setupConfig")(function* ({
  force = false,
  repoRoot,
}: CodexSetupOptions) {
  return yield* provideHarnessPlatform(setupCodexConfigProgram({ force, repoRoot }))
})

const setupCodexConfigProgram = Effect.fn("harness.codex.setupConfig.program")(function* ({
  force = false,
  repoRoot,
}: CodexSetupOptions) {
  const fs = yield* HarnessFileSystem
  const sourcePath = path.join(repoRoot, ".codex.example", "config.toml")
  const targetDir = path.join(repoRoot, ".codex")
  const targetPath = path.join(targetDir, "config.toml")
  const sourceExists = yield* fs.exists(sourcePath)

  if (!sourceExists) {
    return yield* Effect.fail(new CodexExampleConfigMissingError({ sourcePath }))
  }

  const targetExists = yield* fs.exists(targetPath)

  if (targetExists && !force) {
    return {
      created: false,
      sourcePath,
      targetPath,
    }
  }

  yield* fs.makeDirectory(targetDir, {
    operation: "Preparing local Codex config directory",
  })
  yield* fs.copyFile(sourcePath, targetPath, {
    operation: "Preparing local Codex config",
  })

  return {
    created: true,
    sourcePath,
    targetPath,
  }
})

export function setupCodexConfigOrThrow(options: CodexSetupOptions): CodexSetupResult {
  return runSyncEffectOrThrow(setupCodexConfigEffect(options))
}
