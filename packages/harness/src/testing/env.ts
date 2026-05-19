import fs from "node:fs"
import path from "node:path"

export type LoadResolvedHarnessEnvOptions = {
  cwd?: string
  env?: NodeJS.ProcessEnv
}

export function loadResolvedHarnessEnv(options: LoadResolvedHarnessEnvOptions = {}): string | null {
  const env = options.env ?? process.env
  const envPath = findResolvedHarnessEnvPath(options.cwd ?? process.cwd())

  if (!envPath) {
    return null
  }

  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim()

    if (!trimmed || trimmed.startsWith("#")) {
      continue
    }

    const separator = trimmed.indexOf("=")

    if (separator === -1) {
      continue
    }

    const key = trimmed.slice(0, separator)
    const value = trimmed.slice(separator + 1)

    env[key] ??= value
  }

  return envPath
}

export function findResolvedHarnessEnvPath(start = process.cwd()): string | null {
  let current = path.resolve(start)

  while (true) {
    const candidate = path.join(current, ".harness", "local", "resolved.env")

    if (fs.existsSync(candidate)) {
      return candidate
    }

    const parent = path.dirname(current)

    if (parent === current) {
      return null
    }

    current = parent
  }
}
