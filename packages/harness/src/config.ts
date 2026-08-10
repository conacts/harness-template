import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

import { Effect } from "effect"

import { HarnessConfigLoadError, type HarnessConfigError } from "./errors.js"
import {
  DEFAULT_PORTLESS_PROXY_PORT_RANGE,
  HARNESS_SERVICE_KEYS,
  type HarnessPortlessProtocol,
  type HarnessServiceConfig,
  type HarnessServiceKey,
} from "./resources.js"
import { slugify } from "./workspace.js"

export type HarnessConfig = {
  projectName?: string
  portless?: {
    protocol?: HarnessPortlessProtocol
    proxyPort?: number
    portRange?: number
  }
  app?: {
    basePort?: number
    hostnameSuffix?: string
    name?: string
    portRange?: number
  }
  web?: {
    basePort?: number
    hostnameSuffix?: string
    name?: string
    portRange?: number
  }
  api?: {
    basePort?: number
    hostnameSuffix?: string
    name?: string
    portRange?: number
  }
  email?: {
    basePort?: number
    hostnameSuffix?: string
    name?: string
    portRange?: number
  }
  studio?: {
    basePort?: number
    hostnameSuffix?: string
    name?: string
    portRange?: number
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
  portless: {
    protocol: HarnessPortlessProtocol
    proxyPort: number
    portRange: number
  }
  app: {
    basePort: number
    hostnameSuffix: string
    name: string
    portRange: number
  }
  web: {
    basePort: number
    hostnameSuffix: string
    name: string
    portRange: number
  }
  api: {
    basePort: number
    hostnameSuffix: string
    name: string
    portRange: number
  }
  email: {
    basePort: number
    hostnameSuffix: string
    name: string
    portRange: number
  }
  studio: {
    basePort: number
    hostnameSuffix: string
    name: string
    portRange: number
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

export type HarnessConfigEffect = Effect.Effect<ResolvedHarnessConfig, HarnessConfigError>

export const DEFAULT_HARNESS_CONFIG: ResolvedHarnessConfig = {
  projectName: "harness",
  portless: {
    protocol: "http",
    proxyPort: 1355,
    portRange: DEFAULT_PORTLESS_PROXY_PORT_RANGE,
  },
  app: {
    basePort: 3000,
    hostnameSuffix: "localhost",
    name: "app",
    portRange: 1000,
  },
  web: {
    basePort: 7000,
    hostnameSuffix: "localhost",
    name: "web",
    portRange: 1000,
  },
  api: {
    basePort: 4000,
    hostnameSuffix: "localhost",
    name: "api",
    portRange: 1000,
  },
  email: {
    basePort: 6000,
    hostnameSuffix: "localhost",
    name: "email",
    portRange: 1000,
  },
  studio: {
    basePort: 5000,
    hostnameSuffix: "localhost",
    name: "studio",
    portRange: 1000,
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
  validateNoLegacyServiceProtocols(config)

  const resolved = {
    projectName: config?.projectName ?? DEFAULT_HARNESS_CONFIG.projectName,
    app: {
      ...DEFAULT_HARNESS_CONFIG.app,
      ...config?.app,
    },
    web: {
      ...DEFAULT_HARNESS_CONFIG.web,
      ...config?.web,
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
    portless: {
      ...DEFAULT_HARNESS_CONFIG.portless,
      ...config?.portless,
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
  return Effect.runPromise(loadHarnessConfigEffect(options))
}

export const loadHarnessConfigEffect = Effect.fn("harness.config.load")(function* (options: {
  cwd: string
}) {
  const configPath = yield* Effect.sync(() => findHarnessConfig(options.cwd))

  if (configPath === null || configPath.length === 0) {
    return yield* resolveHarnessConfigEffect(undefined, null)
  }

  const mod = yield* Effect.tryPromise({
    try: () => importHarnessConfigModule(configPath),
    catch: (cause) => new HarnessConfigLoadError({ cause, configPath }),
  })
  const config = yield* Effect.try({
    try: () => readHarnessConfigDefault(mod, configPath),
    catch: (cause) => new HarnessConfigLoadError({ cause, configPath }),
  })

  return yield* resolveHarnessConfigEffect(config, configPath)
})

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

async function importHarnessConfigModule(configPath: string): Promise<unknown> {
  return import(pathToFileURL(configPath).href)
}

function readHarnessConfigDefault(mod: unknown, configPath: string): HarnessConfig | undefined {
  if (!isRecord(mod) || !("default" in mod)) {
    return undefined
  }

  const config = mod.default

  if (config === undefined) {
    return undefined
  }

  if (!isHarnessConfig(config)) {
    throw new Error(`Harness config default export must be an object: ${configPath}`)
  }

  return config
}

function isHarnessConfig(value: unknown): value is HarnessConfig {
  if (!isRecord(value)) {
    return false
  }

  const nestedKeys = [
    "api",
    "app",
    "email",
    "paths",
    "portless",
    "postgres",
    "studio",
    "web",
    "workspace",
  ]

  return nestedKeys.every((key) => value[key] === undefined || isRecord(value[key]))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function resolveHarnessConfigEffect(
  config: HarnessConfig | undefined,
  configPath: string | null
): HarnessConfigEffect {
  return Effect.try({
    try: () => resolveHarnessConfig(config),
    catch: (cause) => new HarnessConfigLoadError({ cause, configPath }),
  })
}

function validateResolvedHarnessConfig(config: ResolvedHarnessConfig): void {
  const issues: string[] = []

  validateName("projectName", config.projectName, issues)
  validateEnvVarName("postgres.baseUrlEnvVar", config.postgres.baseUrlEnvVar, issues)
  validateEnvVarName("workspace.envVar", config.workspace.envVar, issues)
  validateName("postgres.databasePrefix", config.postgres.databasePrefix, issues)
  validatePostgresUrl("postgres.defaultBaseUrl", config.postgres.defaultBaseUrl, issues)
  validateStateDirectory(config.paths.stateDir, issues)
  validateTcpPort("portless.proxyPort", config.portless.proxyPort, issues)
  validatePortlessProtocol(config.portless.protocol, issues)
  if (!Number.isInteger(config.portless.portRange) || config.portless.portRange < 1) {
    issues.push("portless.portRange must be a positive integer.")
  } else if (config.portless.proxyPort + config.portless.portRange - 1 > 65_535) {
    issues.push("portless proxy port range must not exceed TCP port 65535")
  }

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

  validatePortRange(key, service, issues)
}

function validatePortlessProtocol(protocol: unknown, issues: string[]): void {
  if (protocol !== "http" && protocol !== "https") {
    issues.push('portless.protocol must be "http" or "https".')
  }
}

function validateNoLegacyServiceProtocols(config: HarnessConfig | undefined): void {
  if (config === undefined) {
    return
  }

  const issues = HARNESS_SERVICE_KEYS.flatMap((serviceKey) => {
    const serviceConfig: unknown = config[serviceKey]

    if (!isRecord(serviceConfig) || serviceConfig.protocol === undefined) {
      return []
    }

    return [`${serviceKey}.protocol has moved to the global portless.protocol setting.`]
  })

  if (issues.length > 0) {
    throw new Error(
      ["Harness config is invalid.", ...issues.map((issue) => `- ${issue}`)].join("\n")
    )
  }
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

function validateTcpPort(label: string, port: number, issues: string[]): void {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    issues.push(`${label} must be a TCP port between 1 and 65535.`)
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
  const ranges = [
    {
      end: config.portless.proxyPort + config.portless.portRange - 1,
      key: "portless.proxy",
      start: config.portless.proxyPort,
    },
    ...HARNESS_SERVICE_KEYS.map((serviceKey) => {
      const service = config[serviceKey]

      return {
        end: service.basePort + service.portRange - 1,
        key: serviceKey,
        start: service.basePort,
      }
    }),
  ]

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

function validateStateDirectory(value: string, issues: string[]): void {
  validateRequiredString("paths.stateDir", value, issues)

  if (typeof value !== "string" || value.trim() === "") {
    return
  }

  const normalized = path.normalize(value)

  if (
    path.isAbsolute(value) ||
    normalized === "." ||
    normalized === ".." ||
    normalized.startsWith(`..${path.sep}`)
  ) {
    issues.push(
      "paths.stateDir must be a repository-relative path to a strict descendant directory."
    )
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
