import path from "node:path"

import { slugify, stableHash, stableHashNumber } from "./workspace.js"

export const HARNESS_SERVICE_KEYS = ["api", "app", "web", "email", "studio"] as const

export type HarnessServiceKey = (typeof HARNESS_SERVICE_KEYS)[number]

export type HarnessServiceConfig = {
  basePort: number
  hostnameSuffix: string
  name: string
  portRange: number
  protocol: "http" | "https"
}

export type HarnessServiceResources = {
  directUrl: string
  host: string
  name: string
  port: number
  serviceName: string
  url: string
}

export type HarnessServiceResourceMap = Record<HarnessServiceKey, HarnessServiceResources>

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
  ingressRateLimitIdentitySecret: string
  portlessProxyPort: number
  studioBridgeDirectUrl: string
  studioBridgePort: number
  studioDrizzleUrl: string
  studioDirectUrl: string
  studioHost: string
  studioPort: number
  studioServiceName: string
  studioUrl: string
  webDirectUrl: string
  webHost: string
  webPort: number
  webServiceName: string
  webUrl: string
  services: HarnessServiceResourceMap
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

  const port = options.basePort + (stableHashNumber(options.seed) % options.portRange)

  if (port > 65535) {
    throw new Error("Harness service port range exceeds the maximum TCP port.")
  }

  return port
}

export function buildHarnessResources(options: {
  api: HarnessServiceConfig
  app: HarnessServiceConfig
  web: HarnessServiceConfig
  email: HarnessServiceConfig
  studio: HarnessServiceConfig
  baseDatabaseUrl: string
  databasePrefix: string
  portlessProxyPort: number
  stateDir: string
  workspaceSlug: string
}): HarnessResources {
  const services: HarnessServiceResourceMap = {
    api: buildHarnessServiceResources({
      config: options.api,
      proxyPort: options.portlessProxyPort,
      workspaceSlug: options.workspaceSlug,
    }),
    app: buildHarnessServiceResources({
      config: options.app,
      proxyPort: options.portlessProxyPort,
      workspaceSlug: options.workspaceSlug,
    }),
    web: buildHarnessServiceResources({
      config: options.web,
      proxyPort: options.portlessProxyPort,
      workspaceSlug: options.workspaceSlug,
    }),
    email: buildHarnessServiceResources({
      config: options.email,
      proxyPort: options.portlessProxyPort,
      workspaceSlug: options.workspaceSlug,
    }),
    studio: buildHarnessServiceResources({
      config: options.studio,
      proxyPort: options.portlessProxyPort,
      workspaceSlug: options.workspaceSlug,
    }),
  }

  assertUniqueServiceValues(
    "service name",
    HARNESS_SERVICE_KEYS.map((key) => services[key].serviceName)
  )
  assertUniqueServiceValues(
    "host",
    HARNESS_SERVICE_KEYS.map((key) => services[key].host)
  )
  assertUniqueServiceValues("port", [
    ...HARNESS_SERVICE_KEYS.map((key) => String(services[key].port)),
    String(buildStudioBridgePort(services.studio.serviceName)),
  ])

  const databaseName = buildPostgresDatabaseName({
    prefix: options.databasePrefix,
    workspaceSlug: options.workspaceSlug,
  })
  const apiUrl = services.api.url
  const studioBridgePort = buildStudioBridgePort(services.studio.serviceName)

  return {
    apiDirectUrl: services.api.directUrl,
    apiHost: services.api.host,
    apiPort: services.api.port,
    apiServiceName: services.api.serviceName,
    apiUrl: services.api.url,
    appDirectUrl: services.app.directUrl,
    appHost: services.app.host,
    appPort: services.app.port,
    appServiceName: services.app.serviceName,
    appUrl: services.app.url,
    betterAuthSecret: stableHash(`better-auth:${options.workspaceSlug}:${databaseName}`, 40),
    betterAuthUrl: apiUrl,
    browserProfilePath: path.join(options.stateDir, "browser", options.workspaceSlug),
    databaseName,
    databaseUrl: buildPostgresDatabaseUrl({
      baseUrl: options.baseDatabaseUrl,
      databaseName,
    }),
    emailDirectUrl: services.email.directUrl,
    emailHost: services.email.host,
    emailPort: services.email.port,
    emailServiceName: services.email.serviceName,
    emailUrl: services.email.url,
    ingressRateLimitIdentitySecret: stableHash(
      `ingress-rate-limit-identity:${options.workspaceSlug}:${databaseName}`,
      40
    ),
    portlessProxyPort: options.portlessProxyPort,
    studioBridgeDirectUrl: buildDirectUrl(studioBridgePort),
    studioBridgePort,
    studioDrizzleUrl: buildDrizzleStudioUrl(studioBridgePort),
    studioDirectUrl: services.studio.directUrl,
    studioHost: services.studio.host,
    studioPort: services.studio.port,
    studioServiceName: services.studio.serviceName,
    studioUrl: services.studio.url,
    webDirectUrl: services.web.directUrl,
    webHost: services.web.host,
    webPort: services.web.port,
    webServiceName: services.web.serviceName,
    webUrl: services.web.url,
    services,
  }
}

function buildHarnessServiceResources(options: {
  config: HarnessServiceConfig
  proxyPort: number
  workspaceSlug: string
}): HarnessServiceResources {
  const name = slugify(options.config.name)
  const serviceName = buildPortlessServiceName({
    serviceName: name,
    workspaceSlug: options.workspaceSlug,
  })
  const port = buildStablePort({
    basePort: options.config.basePort,
    portRange: options.config.portRange,
    seed: serviceName,
  })
  const host = `${serviceName}.${options.config.hostnameSuffix}`

  return {
    directUrl: buildDirectUrl(port),
    host,
    name,
    port,
    serviceName,
    url: buildPortlessUrl({
      host,
      port: options.proxyPort,
      protocol: options.config.protocol,
    }),
  }
}

function buildPortlessUrl(options: {
  host: string
  port: number
  protocol: "http" | "https"
}): string {
  const url = new URL(`${options.protocol}://${options.host}`)
  url.port = String(options.port)

  return url.toString().replace(/\/$/, "")
}

function assertUniqueServiceValues(label: string, values: string[]): void {
  const duplicate = values.find((value, index) => values.indexOf(value) !== index)

  if (duplicate !== undefined && duplicate.length > 0) {
    throw new Error(`Harness service ${label} must be unique: ${duplicate}.`)
  }
}

function buildDirectUrl(port: number): string {
  return `http://127.0.0.1:${port}`
}

function buildDrizzleStudioUrl(port: number): string {
  return `https://local.drizzle.studio?port=${port}`
}

function buildPortlessServiceName(options: { serviceName: string; workspaceSlug: string }): string {
  return `${toDnsLabel(options.serviceName)}.${toDnsLabel(options.workspaceSlug)}`
}

function buildStudioBridgePort(serviceName: string): number {
  return buildStablePort({
    basePort: 55000,
    portRange: 1000,
    seed: `${serviceName}:drizzle-bridge`,
  })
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
