import fs from "node:fs"
import path from "node:path"

import { Result, type Result as ResultType } from "better-result"

import {
  CodexExampleConfigMissingError,
  HarnessFileSystemError,
  type CodexSetupError,
} from "./errors.js"

export type CodexSetupOptions = {
  readonly force?: boolean
  readonly repoRoot: string
}

export type CodexSetupResult = {
  readonly created: boolean
  readonly sourcePath: string
  readonly targetPath: string
}

export type CodexSetupOperationResult = ResultType<CodexSetupResult, CodexSetupError>

export function setupCodexConfigResult({
  force = false,
  repoRoot,
}: CodexSetupOptions): CodexSetupOperationResult {
  const sourcePath = path.join(repoRoot, ".codex.example", "config.toml")
  const targetDir = path.join(repoRoot, ".codex")
  const targetPath = path.join(targetDir, "config.toml")

  if (!fs.existsSync(sourcePath)) {
    return Result.err(new CodexExampleConfigMissingError({ sourcePath }))
  }

  if (fs.existsSync(targetPath) && !force) {
    return Result.ok({
      created: false,
      sourcePath,
      targetPath,
    })
  }

  return Result.try({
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
}

export function setupCodexConfig(options: CodexSetupOptions): CodexSetupResult {
  const result = setupCodexConfigResult(options)

  if (Result.isError(result)) {
    throw result.error
  }

  return result.value
}
