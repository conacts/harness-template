import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

export type HarnessConfig = {
  projectName?: string
  app?: {
    basePort?: number
    hostnameSuffix?: string
    name?: string
    portRange?: number
    protocol?: "http" | "https"
  }
  api?: {
    basePort?: number
    hostnameSuffix?: string
    name?: string
    portRange?: number
    protocol?: "http" | "https"
  }
  email?: {
    basePort?: number
    hostnameSuffix?: string
    name?: string
    portRange?: number
    protocol?: "http" | "https"
  }
  studio?: {
    basePort?: number
    hostnameSuffix?: string
    name?: string
    portRange?: number
    protocol?: "http" | "https"
  }
  paths?: {
    stateDir?: string
  }
  postgres?: {
    baseUrlEnvVar?: string
    databasePrefix?: string
    defaultBaseUrl?: string
  }
  workspace?: {
    envVar?: string
    slug?: string
  }
}

export type ResolvedHarnessConfig = {
  projectName: string
  app: {
    basePort: number
    hostnameSuffix: string
    name: string
    portRange: number
    protocol: "http" | "https"
  }
  api: {
    basePort: number
    hostnameSuffix: string
    name: string
    portRange: number
    protocol: "http" | "https"
  }
  email: {
    basePort: number
    hostnameSuffix: string
    name: string
    portRange: number
    protocol: "http" | "https"
  }
  studio: {
    basePort: number
    hostnameSuffix: string
    name: string
    portRange: number
    protocol: "http" | "https"
  }
  paths: {
    stateDir: string
  }
  postgres: {
    baseUrlEnvVar: string
    databasePrefix: string
    defaultBaseUrl: string
  }
  workspace: {
    envVar: string
    slug?: string
  }
}

export const DEFAULT_HARNESS_CONFIG: ResolvedHarnessConfig = {
  projectName: "harness",
  app: {
    basePort: 3000,
    hostnameSuffix: "localhost",
    name: "web",
    portRange: 1000,
    protocol: "https",
  },
  api: {
    basePort: 4000,
    hostnameSuffix: "localhost",
    name: "api",
    portRange: 1000,
    protocol: "https",
  },
  email: {
    basePort: 6000,
    hostnameSuffix: "localhost",
    name: "email",
    portRange: 1000,
    protocol: "https",
  },
  studio: {
    basePort: 5000,
    hostnameSuffix: "localhost",
    name: "studio",
    portRange: 1000,
    protocol: "https",
  },
  paths: {
    stateDir: ".harness",
  },
  postgres: {
    baseUrlEnvVar: "HARNESS_POSTGRES_URL",
    databasePrefix: "harness",
    defaultBaseUrl: "postgres://postgres:postgres@localhost:5432/postgres",
  },
  workspace: {
    envVar: "HARNESS_WORKSPACE",
  },
}

export function defineHarnessConfig(config: HarnessConfig): HarnessConfig {
  return config
}

export function resolveHarnessConfig(
  config?: HarnessConfig
): ResolvedHarnessConfig {
  return {
    projectName: config?.projectName ?? DEFAULT_HARNESS_CONFIG.projectName,
    app: {
      ...DEFAULT_HARNESS_CONFIG.app,
      ...config?.app,
    },
    api: {
      ...DEFAULT_HARNESS_CONFIG.api,
      ...config?.api,
    },
    email: {
      ...DEFAULT_HARNESS_CONFIG.email,
      ...config?.email,
    },
    studio: {
      ...DEFAULT_HARNESS_CONFIG.studio,
      ...config?.studio,
    },
    paths: {
      ...DEFAULT_HARNESS_CONFIG.paths,
      ...config?.paths,
    },
    postgres: {
      ...DEFAULT_HARNESS_CONFIG.postgres,
      databasePrefix:
        config?.postgres?.databasePrefix ??
        config?.projectName ??
        DEFAULT_HARNESS_CONFIG.postgres.databasePrefix,
      ...config?.postgres,
    },
    workspace: {
      ...DEFAULT_HARNESS_CONFIG.workspace,
      ...config?.workspace,
    },
  }
}

export async function loadHarnessConfig(options: {
  cwd: string
}): Promise<ResolvedHarnessConfig> {
  const configPath = findHarnessConfig(options.cwd)

  if (!configPath) {
    return resolveHarnessConfig()
  }

  const mod = (await import(pathToFileURL(configPath).href)) as {
    default?: HarnessConfig
  }

  return resolveHarnessConfig(mod.default)
}

function findHarnessConfig(cwd: string): string | null {
  const filenames = [
    "harness.config.ts",
    "harness.config.mts",
    "harness.config.js",
    "harness.config.mjs",
  ]

  for (const filename of filenames) {
    const candidate = path.join(cwd, filename)
    if (fs.existsSync(candidate)) {
      return candidate
    }
  }

  return null
}
