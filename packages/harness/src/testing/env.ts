import fs from "node:fs"
import path from "node:path"

import { parseEnvFile } from "../env.js"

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

  for (const [key, value] of Object.entries(parseEnvFile(fs.readFileSync(envPath, "utf8")))) {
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
