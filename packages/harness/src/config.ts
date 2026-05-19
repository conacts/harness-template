import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

import {
  HARNESS_SERVICE_KEYS,
  type HarnessServiceConfig,
  type HarnessServiceKey,
} from "./resources.js"
import { slugify } from "./workspace.js"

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

export function resolveHarnessConfig(config?: HarnessConfig): ResolvedHarnessConfig {
  const resolved = {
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

  validateResolvedHarnessConfig(resolved)

  return resolved
}

export async function loadHarnessConfig(options: { cwd: string }): Promise<ResolvedHarnessConfig> {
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

function validateResolvedHarnessConfig(config: ResolvedHarnessConfig): void {
  const issues: string[] = []

  validateName("projectName", config.projectName, issues)
  validateEnvVarName("postgres.baseUrlEnvVar", config.postgres.baseUrlEnvVar, issues)
  validateEnvVarName("workspace.envVar", config.workspace.envVar, issues)
  validateName("postgres.databasePrefix", config.postgres.databasePrefix, issues)
  validatePostgresUrl("postgres.defaultBaseUrl", config.postgres.defaultBaseUrl, issues)
  validateRequiredString("paths.stateDir", config.paths.stateDir, issues)

  for (const serviceKey of HARNESS_SERVICE_KEYS) {
    validateServiceConfig(serviceKey, config[serviceKey], issues)
  }

  validateUniqueServiceNames(config, issues)
  validateDisjointPortRanges(config, issues)

  if (issues.length > 0) {
    throw new Error(
      ["Harness config is invalid.", ...issues.map((issue) => `- ${issue}`)].join("\n")
    )
  }
}

function validateServiceConfig(
  key: HarnessServiceKey,
  service: HarnessServiceConfig,
  issues: string[]
): void {
  validateName(`${key}.name`, service.name, issues)
  validateRequiredString(`${key}.hostnameSuffix`, service.hostnameSuffix, issues)

  if (service.hostnameSuffix.includes("/") || /^https?:\/\//.test(service.hostnameSuffix)) {
    issues.push(`${key}.hostnameSuffix must be a hostname suffix, not a URL.`)
  }

  if (service.protocol !== "http" && service.protocol !== "https") {
    issues.push(`${key}.protocol must be "http" or "https".`)
  }

  validatePortRange(key, service, issues)
}

function validatePortRange(
  key: HarnessServiceKey,
  service: Pick<HarnessServiceConfig, "basePort" | "portRange">,
  issues: string[]
): void {
  if (!Number.isInteger(service.basePort) || service.basePort < 1) {
    issues.push(`${key}.basePort must be a positive integer.`)
    return
  }

  if (!Number.isInteger(service.portRange) || service.portRange < 1) {
    issues.push(`${key}.portRange must be a positive integer.`)
    return
  }

  if (service.basePort + service.portRange - 1 > 65535) {
    issues.push(`${key}.basePort + ${key}.portRange must stay within TCP port 65535.`)
  }
}

function validateUniqueServiceNames(config: ResolvedHarnessConfig, issues: string[]): void {
  const seen = new Map<string, HarnessServiceKey>()

  for (const serviceKey of HARNESS_SERVICE_KEYS) {
    const name = slugify(config[serviceKey].name)
    const previousKey = seen.get(name)

    if (previousKey) {
      issues.push(
        `${serviceKey}.name resolves to "${name}", which is already used by ${previousKey}.name.`
      )
      continue
    }

    seen.set(name, serviceKey)
  }
}

function validateDisjointPortRanges(config: ResolvedHarnessConfig, issues: string[]): void {
  const ranges = HARNESS_SERVICE_KEYS.map((serviceKey) => {
    const service = config[serviceKey]

    return {
      end: service.basePort + service.portRange - 1,
      key: serviceKey,
      start: service.basePort,
    }
  })

  for (const [index, current] of ranges.entries()) {
    for (const candidate of ranges.slice(index + 1)) {
      if (current.start <= candidate.end && candidate.start <= current.end) {
        issues.push(
          `${current.key} port range ${current.start}-${current.end} overlaps ${candidate.key} port range ${candidate.start}-${candidate.end}.`
        )
      }
    }
  }
}

function validatePostgresUrl(label: string, value: string, issues: string[]): void {
  try {
    const url = new URL(value)

    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
      issues.push(`${label} must use postgres:// or postgresql://.`)
    }
  } catch {
    issues.push(`${label} must be a valid Postgres URL.`)
  }
}

function validateEnvVarName(label: string, value: string, issues: string[]): void {
  validateRequiredString(label, value, issues)

  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) {
    issues.push(`${label} must be a valid environment variable name.`)
  }
}

function validateName(label: string, value: string, issues: string[]): void {
  validateRequiredString(label, value, issues)

  if (!/[A-Za-z0-9]/.test(value)) {
    issues.push(`${label} must contain at least one alphanumeric character.`)
  }
}

function validateRequiredString(label: string, value: string, issues: string[]): void {
  if (typeof value !== "string" || value.trim() === "") {
    issues.push(`${label} must be a non-empty string.`)
  }
}
