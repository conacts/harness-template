import crypto from "node:crypto"
import path from "node:path"

import type {
  HarnessResourcePortRanges,
  HarnessResourcePortSeeds,
  HarnessResourcePorts,
} from "./resource-registry/schema.js"
import { slugify, stableHash, stableHashNumber } from "./workspace.js"

export const HARNESS_SERVICE_KEYS = ["api", "app", "web", "email", "studio"] as const
export const HARNESS_STUDIO_BRIDGE_PORT_RANGE = {
  basePort: 55_000,
  portRange: 1_000,
} as const

export const DEFAULT_PORTLESS_PROXY_PORT_RANGE = 1_000

export type HarnessServiceKey = (typeof HARNESS_SERVICE_KEYS)[number]
export type HarnessPortlessProtocol = "http" | "https"

export type HarnessServiceConfig = {
  basePort: number
  hostnameSuffix: string
  name: string
  portRange: number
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
  portlessProtocol: HarnessPortlessProtocol
  portlessStateDir: string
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
  leasedPorts: HarnessResourcePorts
  portlessProtocol: HarnessPortlessProtocol
  privateSeed: string
  stateDir: string
  workspaceSlug: string
}): HarnessResources {
  assertPrivateSeed(options.privateSeed)

  const services: HarnessServiceResourceMap = {
    api: buildHarnessServiceResources({
      config: options.api,
      port: options.leasedPorts.api,
      protocol: options.portlessProtocol,
      proxyPort: options.leasedPorts.portlessProxy,
      workspaceSlug: options.workspaceSlug,
    }),
    app: buildHarnessServiceResources({
      config: options.app,
      port: options.leasedPorts.app,
      protocol: options.portlessProtocol,
      proxyPort: options.leasedPorts.portlessProxy,
      workspaceSlug: options.workspaceSlug,
    }),
    web: buildHarnessServiceResources({
      config: options.web,
      port: options.leasedPorts.web,
      protocol: options.portlessProtocol,
      proxyPort: options.leasedPorts.portlessProxy,
      workspaceSlug: options.workspaceSlug,
    }),
    email: buildHarnessServiceResources({
      config: options.email,
      port: options.leasedPorts.email,
      protocol: options.portlessProtocol,
      proxyPort: options.leasedPorts.portlessProxy,
      workspaceSlug: options.workspaceSlug,
    }),
    studio: buildHarnessServiceResources({
      config: options.studio,
      port: options.leasedPorts.studio,
      protocol: options.portlessProtocol,
      proxyPort: options.leasedPorts.portlessProxy,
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
    String(options.leasedPorts.studioBridge),
  ])

  const databaseName = buildPostgresDatabaseName({
    prefix: options.databasePrefix,
    workspaceSlug: options.workspaceSlug,
  })
  const apiUrl = services.api.url
  assertPortInRange(
    HARNESS_STUDIO_BRIDGE_PORT_RANGE,
    options.leasedPorts.studioBridge,
    "studio bridge"
  )
  const studioBridgePort = options.leasedPorts.studioBridge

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
    betterAuthSecret: derivePrivateSecret({
      privateSeed: options.privateSeed,
      purpose: "better-auth",
    }),
    betterAuthUrl: apiUrl,
    browserProfilePath: path.join(
      options.stateDir,
      "browser",
      options.portlessProtocol,
      options.workspaceSlug
    ),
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
    ingressRateLimitIdentitySecret: derivePrivateSecret({
      privateSeed: options.privateSeed,
      purpose: "ingress-rate-limit-identity",
    }),
    portlessProxyPort: options.leasedPorts.portlessProxy,
    portlessProtocol: options.portlessProtocol,
    portlessStateDir: path.join(options.stateDir, "portless"),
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
  port: number
  protocol: HarnessPortlessProtocol
  proxyPort: number
  workspaceSlug: string
}): HarnessServiceResources {
  const name = slugify(options.config.name)
  const serviceName = buildPortlessServiceName({
    serviceName: name,
    workspaceSlug: options.workspaceSlug,
  })
  assertPortInRange(options.config, options.port, `${name} service`)
  const host = `${serviceName}.${options.config.hostnameSuffix}`

  return {
    directUrl: buildDirectUrl(options.port),
    host,
    name,
    port: options.port,
    serviceName,
    url: buildPortlessUrl({
      host,
      port: options.proxyPort,
      protocol: options.protocol,
    }),
  }
}

function buildPortlessUrl(options: {
  host: string
  port: number
  protocol: HarnessPortlessProtocol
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

function assertPrivateSeed(privateSeed: string): void {
  if (!/^[a-f0-9]{64}$/.test(privateSeed)) {
    throw new Error("Harness private seed must be a 32-byte lowercase hexadecimal value.")
  }
}

function derivePrivateSecret(options: { privateSeed: string; purpose: string }): string {
  return crypto
    .createHmac("sha256", Buffer.from(options.privateSeed, "hex"))
    .update(`harness-local-secret:v1:${options.purpose}`)
    .digest("hex")
}

export function buildHarnessResourcePortRanges(options: {
  api: HarnessServiceConfig
  app: HarnessServiceConfig
  email: HarnessServiceConfig
  studio: HarnessServiceConfig
  web: HarnessServiceConfig
  portless: {
    proxyPort: number
    portRange: number
  }
}): HarnessResourcePortRanges {
  return {
    api: pickPortRange(options.api),
    app: pickPortRange(options.app),
    email: pickPortRange(options.email),
    portlessProxy: {
      basePort: options.portless.proxyPort,
      portRange: options.portless.portRange,
    },
    studio: pickPortRange(options.studio),
    studioBridge: HARNESS_STUDIO_BRIDGE_PORT_RANGE,
    web: pickPortRange(options.web),
  }
}

export function buildHarnessResourcePortSeeds(options: {
  api: HarnessServiceConfig
  app: HarnessServiceConfig
  email: HarnessServiceConfig
  studio: HarnessServiceConfig
  web: HarnessServiceConfig
  workspaceSlug: string
}): HarnessResourcePortSeeds {
  const api = buildHarnessServicePortSeed(options.api, options.workspaceSlug)
  const app = buildHarnessServicePortSeed(options.app, options.workspaceSlug)
  const email = buildHarnessServicePortSeed(options.email, options.workspaceSlug)
  const studio = buildHarnessServicePortSeed(options.studio, options.workspaceSlug)
  const web = buildHarnessServicePortSeed(options.web, options.workspaceSlug)

  return {
    api,
    app,
    email,
    portlessProxy: `portless-proxy.${options.workspaceSlug}`,
    studio,
    studioBridge: `${studio}:drizzle-bridge`,
    web,
  }
}

export function buildPreferredHarnessResourcePorts(options: {
  api: HarnessServiceConfig
  app: HarnessServiceConfig
  email: HarnessServiceConfig
  studio: HarnessServiceConfig
  web: HarnessServiceConfig
  portless: {
    proxyPort: number
    portRange: number
  }
  workspaceSlug: string
}): HarnessResourcePorts {
  const ranges = buildHarnessResourcePortRanges(options)
  const seeds = buildHarnessResourcePortSeeds(options)

  return {
    api: buildPreferredPort(ranges.api, seeds.api),
    app: buildPreferredPort(ranges.app, seeds.app),
    email: buildPreferredPort(ranges.email, seeds.email),
    portlessProxy: buildPreferredPort(ranges.portlessProxy, seeds.portlessProxy),
    studio: buildPreferredPort(ranges.studio, seeds.studio),
    studioBridge: buildPreferredPort(ranges.studioBridge, seeds.studioBridge),
    web: buildPreferredPort(ranges.web, seeds.web),
  }
}

function buildPreferredPort(
  range: { readonly basePort: number; readonly portRange: number },
  seed: string
): number {
  return buildStablePort({
    ...range,
    seed,
  })
}

function buildHarnessServicePortSeed(config: HarnessServiceConfig, workspaceSlug: string): string {
  return buildPortlessServiceName({
    serviceName: config.name,
    workspaceSlug,
  })
}

function pickPortRange(config: HarnessServiceConfig): {
  readonly basePort: number
  readonly portRange: number
} {
  return {
    basePort: config.basePort,
    portRange: config.portRange,
  }
}

function assertPortInRange(
  range: { readonly basePort: number; readonly portRange: number },
  port: number,
  label: string
): void {
  if (
    !Number.isInteger(port) ||
    port < range.basePort ||
    port >= range.basePort + range.portRange
  ) {
    throw new Error(
      `Harness ${label} port ${port} is outside ${range.basePort}-${range.basePort + range.portRange - 1}.`
    )
  }
}
