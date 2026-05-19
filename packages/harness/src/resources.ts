import path from "node:path"

import { slugify, stableHash, stableHashNumber } from "./workspace.js"

export type HarnessResources = {
  apiDirectUrl: string
  apiHost: string
  apiPort: number
  apiServiceName: string
  apiUrl: string
  appDirectUrl: string
  appHost: string
  appPort: number
  appServiceName: string
  appUrl: string
  betterAuthSecret: string
  betterAuthUrl: string
  browserProfilePath: string
  databaseName: string
  databaseUrl: string
  emailDirectUrl: string
  emailHost: string
  emailPort: number
  emailServiceName: string
  emailUrl: string
  studioDirectUrl: string
  studioHost: string
  studioPort: number
  studioServiceName: string
  studioUrl: string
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
    throw new Error("Harness service basePort must be a positive integer.")
  }

  if (!Number.isInteger(options.portRange) || options.portRange < 1) {
    throw new Error("Harness service portRange must be a positive integer.")
  }

  const port =
    options.basePort + (stableHashNumber(options.seed) % options.portRange)

  if (port > 65535) {
    throw new Error("Harness service port range exceeds the maximum TCP port.")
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
  baseDatabaseUrl: string
  databasePrefix: string
  stateDir: string
  workspaceSlug: string
}): HarnessResources {
  const apiName = slugify(options.api.name)
  const appName = slugify(options.app.name)
  const emailName = slugify(options.email.name)
  const studioName = slugify(options.studio.name)
  const databaseName = buildPostgresDatabaseName({
    prefix: options.databasePrefix,
    workspaceSlug: options.workspaceSlug,
  })
  const apiServiceName = buildPortlessServiceName({
    serviceName: apiName,
    workspaceSlug: options.workspaceSlug,
  })
  const appServiceName = buildPortlessServiceName({
    serviceName: appName,
    workspaceSlug: options.workspaceSlug,
  })
  const emailServiceName = buildPortlessServiceName({
    serviceName: emailName,
    workspaceSlug: options.workspaceSlug,
  })
  const studioServiceName = buildPortlessServiceName({
    serviceName: studioName,
    workspaceSlug: options.workspaceSlug,
  })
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
  const emailPort = buildStablePort({
    basePort: options.email.basePort,
    portRange: options.email.portRange,
    seed: emailServiceName,
  })
  const studioPort = buildStablePort({
    basePort: options.studio.basePort,
    portRange: options.studio.portRange,
    seed: studioServiceName,
  })
  const apiHost = `${apiServiceName}.${options.api.hostnameSuffix}`
  const appHost = `${appServiceName}.${options.app.hostnameSuffix}`
  const emailHost = `${emailServiceName}.${options.email.hostnameSuffix}`
  const studioHost = `${studioServiceName}.${options.studio.hostnameSuffix}`

  const apiUrl = `${options.api.protocol}://${apiHost}`

  return {
    apiDirectUrl: buildDirectUrl(apiPort),
    apiHost,
    apiPort,
    apiServiceName,
    apiUrl,
    appDirectUrl: buildDirectUrl(appPort),
    appHost,
    appPort,
    appServiceName,
    appUrl: `${options.app.protocol}://${appHost}`,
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
    emailDirectUrl: buildDirectUrl(emailPort),
    emailHost,
    emailPort,
    emailServiceName,
    emailUrl: `${options.email.protocol}://${emailHost}`,
    studioDirectUrl: buildDirectUrl(studioPort),
    studioHost,
    studioPort,
    studioServiceName,
    studioUrl: `${options.studio.protocol}://${studioHost}`,
  }
}

function buildDirectUrl(port: number): string {
  return `http://127.0.0.1:${port}`
}

function buildPortlessServiceName(options: {
  serviceName: string
  workspaceSlug: string
}): string {
  return `${toDnsLabel(options.serviceName)}.${toDnsLabel(options.workspaceSlug)}`
}

function toDnsLabel(value: string): string {
  const label = slugify(value)

  if (label.length <= 63) {
    return label
  }

  const hash = stableHash(label, 8)
  const trimmed = label.slice(0, 63 - hash.length - 1).replace(/-+$/g, "")

  return `${trimmed}-${hash}`
}

function toPostgresIdentifier(value: string): string {
  const identifier = slugify(value).replace(/-/g, "_")

  if (/^[a-z_]/.test(identifier)) {
    return identifier
  }

  return `h_${identifier}`
}
