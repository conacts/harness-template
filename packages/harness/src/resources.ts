import path from "node:path"

import { slugify, stableHash, stableHashNumber } from "./workspace.js"

export type HarnessResources = {
  apiPort: number
  apiServiceName: string
  apiUrl: string
  appPort: number
  appServiceName: string
  appUrl: string
  betterAuthSecret: string
  betterAuthUrl: string
  browserProfilePath: string
  databaseName: string
  databaseUrl: string
}

export function buildPostgresDatabaseName(options: {
  prefix: string
  workspaceSlug: string
}): string {
  const prefix = toPostgresIdentifier(options.prefix)
  const workspace = toPostgresIdentifier(options.workspaceSlug)
  const rawName = `${prefix}_${workspace}`

  if (rawName.length <= 63) {
    return rawName
  }

  const hash = stableHash(rawName, 8)
  const trimmed = rawName.slice(0, 63 - hash.length - 1)
  return `${trimmed}_${hash}`
}

export function buildPostgresDatabaseUrl(options: {
  baseUrl: string
  databaseName: string
}): string {
  const url = new URL(options.baseUrl)
  url.pathname = `/${options.databaseName}`
  return url.toString()
}

export function buildStablePort(options: {
  basePort: number
  portRange: number
  seed: string
}): number {
  if (!Number.isInteger(options.basePort) || options.basePort < 1) {
    throw new Error("Harness app basePort must be a positive integer.")
  }

  if (!Number.isInteger(options.portRange) || options.portRange < 1) {
    throw new Error("Harness app portRange must be a positive integer.")
  }

  const port =
    options.basePort + (stableHashNumber(options.seed) % options.portRange)

  if (port > 65535) {
    throw new Error("Harness app port range exceeds the maximum TCP port.")
  }

  return port
}

export function buildHarnessResources(options: {
  api: {
    basePort: number
    hostnameSuffix: string
    name: string
    portRange: number
    protocol: "http" | "https"
  }
  app: {
    basePort: number
    hostnameSuffix: string
    name: string
    portRange: number
    protocol: "http" | "https"
  }
  baseDatabaseUrl: string
  databasePrefix: string
  stateDir: string
  workspaceSlug: string
}): HarnessResources {
  const apiName = slugify(options.api.name)
  const appName = slugify(options.app.name)
  const databaseName = buildPostgresDatabaseName({
    prefix: options.databasePrefix,
    workspaceSlug: options.workspaceSlug,
  })
  const apiServiceName = slugify(`${options.workspaceSlug}-${apiName}`)
  const appServiceName = slugify(`${options.workspaceSlug}-${appName}`)
  const apiPort = buildStablePort({
    basePort: options.api.basePort,
    portRange: options.api.portRange,
    seed: apiServiceName,
  })
  const appPort = buildStablePort({
    basePort: options.app.basePort,
    portRange: options.app.portRange,
    seed: appServiceName,
  })

  const apiUrl = `${options.api.protocol}://${apiServiceName}.${options.api.hostnameSuffix}:${apiPort}`

  return {
    apiPort,
    apiServiceName,
    apiUrl,
    appPort,
    appServiceName,
    appUrl: `${options.app.protocol}://${appServiceName}.${options.app.hostnameSuffix}:${appPort}`,
    betterAuthSecret: stableHash(
      `better-auth:${options.workspaceSlug}:${databaseName}`,
      40
    ),
    betterAuthUrl: apiUrl,
    browserProfilePath: path.join(
      options.stateDir,
      "browser",
      options.workspaceSlug
    ),
    databaseName,
    databaseUrl: buildPostgresDatabaseUrl({
      baseUrl: options.baseDatabaseUrl,
      databaseName,
    }),
  }
}

function toPostgresIdentifier(value: string): string {
  const identifier = slugify(value).replace(/-/g, "_")

  if (/^[a-z_]/.test(identifier)) {
    return identifier
  }

  return `h_${identifier}`
}
