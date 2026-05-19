import fs from "node:fs"
import path from "node:path"

export type CodexSetupOptions = {
  readonly force?: boolean
  readonly repoRoot: string
}

export type CodexSetupResult = {
  readonly created: boolean
  readonly sourcePath: string
  readonly targetPath: string
}

export function setupCodexConfig({ force = false, repoRoot }: CodexSetupOptions): CodexSetupResult {
  const sourcePath = path.join(repoRoot, ".codex.example", "config.toml")
  const targetDir = path.join(repoRoot, ".codex")
  const targetPath = path.join(targetDir, "config.toml")

  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Codex example config is missing: ${sourcePath}`)
  }

  if (fs.existsSync(targetPath) && !force) {
    return {
      created: false,
      sourcePath,
      targetPath,
    }
  }

  fs.mkdirSync(targetDir, { recursive: true })
  fs.copyFileSync(sourcePath, targetPath)

  return {
    created: true,
    sourcePath,
    targetPath,
  }
}
