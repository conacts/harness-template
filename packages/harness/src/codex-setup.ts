import fs from "node:fs"
import path from "node:path"

import { Effect } from "effect"

import {
  CodexExampleConfigMissingError,
  HarnessFileSystemError,
  type CodexSetupError,
} from "./errors.js"
import { runSyncEffectOrThrow } from "./internal/effect-runtime.js"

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
  const sourcePath = path.join(repoRoot, ".codex.example", "config.toml")
  const targetDir = path.join(repoRoot, ".codex")
  const targetPath = path.join(targetDir, "config.toml")
  const sourceExists = yield* Effect.sync(() => fs.existsSync(sourcePath))

  if (!sourceExists) {
    return yield* Effect.fail(new CodexExampleConfigMissingError({ sourcePath }))
  }

  const targetExists = yield* Effect.sync(() => fs.existsSync(targetPath))

  if (targetExists && !force) {
    return {
      created: false,
      sourcePath,
      targetPath,
    }
  }

  return yield* Effect.try({
    try: () => {
      fs.mkdirSync(targetDir, { recursive: true })
      fs.copyFileSync(sourcePath, targetPath)

      return {
        created: true,
        sourcePath,
        targetPath,
      }
    },
    catch: (cause) =>
      new HarnessFileSystemError({
        cause,
        operation: "Preparing local Codex config",
      }),
  })
})

export function setupCodexConfigOrThrow(options: CodexSetupOptions): CodexSetupResult {
  return runSyncEffectOrThrow(setupCodexConfigEffect(options))
}
