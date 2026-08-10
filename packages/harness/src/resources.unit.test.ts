import { describe, expect, it } from "vitest"

import {
  buildHarnessResourcePortSeeds,
  buildHarnessResources,
  buildPostgresDatabaseName,
  buildStablePort,
} from "./resources.js"

const PRIVATE_SEED = "a".repeat(64)
const LEASED_PORTS = {
  api: 4_001,
  app: 3_001,
  email: 6_001,
  portlessProxy: 1_355,
  studio: 5_001,
  studioBridge: 55_001,
  web: 7_001,
} as const
const TEST_SERVICES = {
  api: { basePort: 4_000, hostnameSuffix: "localhost", name: "api", portRange: 1_000 },
  app: { basePort: 3_000, hostnameSuffix: "localhost", name: "app", portRange: 1_000 },
  email: { basePort: 6_000, hostnameSuffix: "localhost", name: "email", portRange: 1_000 },
  studio: { basePort: 5_000, hostnameSuffix: "localhost", name: "studio", portRange: 1_000 },
  web: { basePort: 7_000, hostnameSuffix: "localhost", name: "web", portRange: 1_000 },
} as const

describe("buildPostgresDatabaseName", () => {
  it("uses postgres-safe identifiers", () => {
    expect(
      buildPostgresDatabaseName({
        prefix: "harness-template",
        workspaceSlug: "codex/add-runtime",
      })
    ).toBe("harness_template_codex_add_runtime")
  })

  it("keeps long database names within the postgres identifier limit", () => {
    const name = buildPostgresDatabaseName({
      prefix: "harness",
      workspaceSlug: "a".repeat(100),
    })

    expect(name.length).toBeLessThanOrEqual(63)
    expect(name).toMatch(/_[a-f0-9]{8}$/)
  })
})

describe("buildStablePort", () => {
  it("derives a stable port within the configured range", () => {
    const port = buildStablePort({
      basePort: 3000,
      portRange: 1000,
      seed: "codex-harness-web",
    })

    expect(port).toBeGreaterThanOrEqual(3000)
    expect(port).toBeLessThan(4000)
    expect(port).toBe(
      buildStablePort({
        basePort: 3000,
        portRange: 1000,
        seed: "codex-harness-web",
      })
    )
  })
})

describe("buildHarnessResourcePortSeeds", () => {
  it("derives legacy-compatible seeds from normalized configured service names", () => {
    const sharedConfig = {
      basePort: 3_000,
      hostnameSuffix: "localhost",
      portRange: 1_000,
    }

    expect(
      buildHarnessResourcePortSeeds({
        api: { ...sharedConfig, name: "Backend API" },
        app: { ...sharedConfig, name: "Product App" },
        email: { ...sharedConfig, name: "Email Preview" },
        studio: { ...sharedConfig, name: "DB Studio" },
        web: { ...sharedConfig, name: "Marketing Web" },
        workspaceSlug: "agent-one",
      })
    ).toEqual({
      api: "backend-api.agent-one",
      app: "product-app.agent-one",
      email: "email-preview.agent-one",
      portlessProxy: "portless-proxy.agent-one",
      studio: "db-studio.agent-one",
      studioBridge: "db-studio.agent-one:drizzle-bridge",
      web: "marketing-web.agent-one",
    })
  })
})

describe("buildHarnessResources", () => {
  it("derives postgres, app, and browser resources from the workspace slug", () => {
    const resources = buildHarnessResources({
      api: {
        basePort: 4000,
        hostnameSuffix: "localhost",
        name: "api",
        portRange: 1000,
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
      baseDatabaseUrl: "postgres://postgres:secret@localhost:5432/postgres",
      databasePrefix: "harness",
      leasedPorts: LEASED_PORTS,
      portlessProtocol: "http",
      privateSeed: PRIVATE_SEED,
      stateDir: "/repo/.harness",
      workspaceSlug: "codex-harness",
    })

    expect(resources.databaseName).toBe("harness_codex_harness")
    expect(resources.databaseUrl).toBe(
      "postgres://postgres:secret@localhost:5432/harness_codex_harness"
    )
    expect(resources.appServiceName).toBe("app.codex-harness")
    expect(resources.appHost).toBe("app.codex-harness.localhost")
    expect(resources.appUrl).toBe("http://app.codex-harness.localhost:1355")
    expect(resources.appDirectUrl).toMatch(/^http:\/\/127\.0\.0\.1:3\d{3}$/)
    expect(resources.appPort).toBe(LEASED_PORTS.app)
    expect(resources.webServiceName).toBe("web.codex-harness")
    expect(resources.webHost).toBe("web.codex-harness.localhost")
    expect(resources.webUrl).toBe("http://web.codex-harness.localhost:1355")
    expect(resources.webDirectUrl).toMatch(/^http:\/\/127\.0\.0\.1:7\d{3}$/)
    expect(resources.apiServiceName).toBe("api.codex-harness")
    expect(resources.apiHost).toBe("api.codex-harness.localhost")
    expect(resources.apiUrl).toBe("http://api.codex-harness.localhost:1355")
    expect(resources.apiDirectUrl).toMatch(/^http:\/\/127\.0\.0\.1:4\d{3}$/)
    expect(resources.apiPort).toBe(LEASED_PORTS.api)
    expect(resources.emailServiceName).toBe("email.codex-harness")
    expect(resources.emailHost).toBe("email.codex-harness.localhost")
    expect(resources.emailUrl).toBe("http://email.codex-harness.localhost:1355")
    expect(resources.emailDirectUrl).toMatch(/^http:\/\/127\.0\.0\.1:6\d{3}$/)
    expect(resources.ingressRateLimitIdentitySecret).toMatch(/^[a-f0-9]{64}$/)
    expect(resources.ingressRateLimitIdentitySecret).not.toBe(resources.betterAuthSecret)
    expect(resources.studioServiceName).toBe("studio.codex-harness")
    expect(resources.studioUrl).toBe("http://studio.codex-harness.localhost:1355")
    expect(resources.studioDirectUrl).toMatch(/^http:\/\/127\.0\.0\.1:5\d{3}$/)
    expect(resources.studioBridgeDirectUrl).toMatch(/^http:\/\/127\.0\.0\.1:55\d{3}$/)
    expect(resources.studioDrizzleUrl).toBe(
      `https://local.drizzle.studio?port=${resources.studioBridgePort}`
    )
    expect(resources.studioBridgePort).not.toBe(resources.studioPort)
    expect(resources.studioBridgePort).toBe(LEASED_PORTS.studioBridge)
    expect(resources.betterAuthSecret).toMatch(/^[a-f0-9]{64}$/)
    expect(resources.betterAuthUrl).toBe(resources.apiUrl)
    expect(resources.portlessProxyPort).toBe(LEASED_PORTS.portlessProxy)
    expect(resources.portlessProtocol).toBe("http")
    expect(resources.portlessStateDir).toBe("/repo/.harness/portless")
    expect(resources.browserProfilePath).toBe("/repo/.harness/browser/http/codex-harness")
    expect(resources.services.api).toMatchObject({
      directUrl: resources.apiDirectUrl,
      host: resources.apiHost,
      name: "api",
      port: resources.apiPort,
      serviceName: resources.apiServiceName,
      url: resources.apiUrl,
    })
  })

  it("applies an HTTPS opt-in to every canonical URL and isolates browser state", () => {
    const resources = buildHarnessResources({
      ...TEST_SERVICES,
      baseDatabaseUrl: "postgres://postgres:secret@localhost:5432/postgres",
      databasePrefix: "harness",
      leasedPorts: LEASED_PORTS,
      portlessProtocol: "https",
      privateSeed: PRIVATE_SEED,
      stateDir: "/repo/.harness",
      workspaceSlug: "codex-harness",
    })

    expect(
      Object.values(resources.services).map((service) => new URL(service.url).protocol)
    ).toEqual(["https:", "https:", "https:", "https:", "https:"])
    expect(resources.portlessProtocol).toBe("https")
    expect(resources.browserProfilePath).toBe("/repo/.harness/browser/https/codex-harness")
  })

  it("keeps portless hostname labels within DNS limits", () => {
    const resources = buildHarnessResources({
      api: {
        basePort: 4000,
        hostnameSuffix: "localhost",
        name: "api",
        portRange: 1000,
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
      baseDatabaseUrl: "postgres://postgres:secret@localhost:5432/postgres",
      databasePrefix: "harness",
      leasedPorts: LEASED_PORTS,
      portlessProtocol: "http",
      privateSeed: PRIVATE_SEED,
      stateDir: "/repo/.harness",
      workspaceSlug: "agent-" + "a".repeat(100),
    })
    const workspaceLabel = resources.appServiceName.split(".").at(1)

    expect(workspaceLabel).toBeDefined()
    expect(workspaceLabel?.length).toBeLessThanOrEqual(63)
    expect(workspaceLabel).toMatch(/-[a-f0-9]{8}$/)
  })

  it("derives stable purpose-separated secrets from private seed material", () => {
    const baseOptions: Omit<Parameters<typeof buildHarnessResources>[0], "privateSeed"> = {
      api: {
        basePort: 4000,
        hostnameSuffix: "localhost",
        name: "api",
        portRange: 1000,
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
      baseDatabaseUrl: "postgres://postgres:secret@localhost:5432/postgres",
      databasePrefix: "harness",
      leasedPorts: LEASED_PORTS,
      portlessProtocol: "http",
      stateDir: "/repo/.harness",
      workspaceSlug: "codex-harness",
    }
    const first = buildHarnessResources({
      ...baseOptions,
      privateSeed: PRIVATE_SEED,
    })
    const repeated = buildHarnessResources({
      ...baseOptions,
      privateSeed: PRIVATE_SEED,
    })
    const independent = buildHarnessResources({
      ...baseOptions,
      privateSeed: "b".repeat(64),
    })

    expect(first.betterAuthSecret).toBe(repeated.betterAuthSecret)
    expect(first.ingressRateLimitIdentitySecret).toBe(repeated.ingressRateLimitIdentitySecret)
    expect(first.betterAuthSecret).not.toBe(first.ingressRateLimitIdentitySecret)
    expect(first.betterAuthSecret).not.toBe(independent.betterAuthSecret)
    expect(first.ingressRateLimitIdentitySecret).not.toBe(
      independent.ingressRateLimitIdentitySecret
    )
  })
})
