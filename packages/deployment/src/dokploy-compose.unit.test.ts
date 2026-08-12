import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { parseDocument } from "yaml"
import { describe, expect, it } from "vitest"

const composePath = fileURLToPath(new URL("../../../deploy/dokploy/compose.yml", import.meta.url))
const composeTestPath = fileURLToPath(
  new URL("../../../deploy/dokploy/compose.test.yml", import.meta.url)
)
const envExamplePath = fileURLToPath(
  new URL("../../../deploy/dokploy/.env.example", import.meta.url)
)
const dockerfilePath = fileURLToPath(new URL("../../../Dockerfile", import.meta.url))
const packagePath = fileURLToPath(new URL("../../../package.json", import.meta.url))

const composeSource = readFileSync(composePath, "utf8")
const composeTestSource = readFileSync(composeTestPath, "utf8")
const composeDocument = parseYamlDocument(composeSource)
const compose = requireRecord(composeDocument, "Compose document")
const services = requireRecord(compose.services, "Compose services")

function parseYamlDocument(source: string): unknown {
  const document = parseDocument(source, { merge: true })
  const [error] = document.errors

  if (error) {
    throw error
  }

  const value: unknown = document.toJS()
  return value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new TypeError(`${label} must be an object.`)
  }

  return value
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new TypeError(`${label} must be a string.`)
  }

  return value
}

function requireStringArray(value: unknown, label: string): Array<string> {
  if (!Array.isArray(value) || !value.every((entry) => typeof entry === "string")) {
    throw new TypeError(`${label} must be an array of strings.`)
  }

  return value
}

function service(name: string): Record<string, unknown> {
  return requireRecord(services[name], `${name} service`)
}

function environment(name: string): Record<string, unknown> {
  return requireRecord(service(name).environment, `${name} environment`)
}

function build(name: string): Record<string, unknown> {
  return requireRecord(service(name).build, `${name} build`)
}

function parseEnvExample(source: string): Record<string, string> {
  return Object.fromEntries(
    source
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith("#"))
      .map((line) => {
        const separator = line.indexOf("=")

        if (separator <= 0) {
          throw new TypeError(`Invalid example environment line: ${line}`)
        }

        return [line.slice(0, separator), line.slice(separator + 1)]
      })
  )
}

describe("Dokploy Compose topology", () => {
  it("rejects recoverable YAML parse errors before checking topology", () => {
    expect(() => parseYamlDocument("services:\n  api: {}\n  api: {}\n")).toThrow(
      "Map keys must be unique"
    )
  })

  it("contains only the revision-scoped application jobs", () => {
    expect(Object.keys(services).sort()).toEqual(["api", "app", "migration", "web"])

    for (const name of Object.keys(services)) {
      const candidate = service(name)

      expect(candidate).not.toHaveProperty("container_name")
      expect(requireStringArray(candidate.networks, `${name} networks`)).toEqual([
        "dokploy-network",
      ])
    }

    expect(requireRecord(compose.networks, "Compose networks")).toEqual({
      "dokploy-network": { external: true },
    })
  })

  it("builds and identifies every job from one required Git revision", () => {
    for (const name of ["migration", "api", "app", "web"]) {
      expect(build(name)).toMatchObject({
        context: "../..",
        dockerfile: "Dockerfile",
        target: name,
      })
      expect(requireString(service(name).image, `${name} image`)).toContain("${OCI_REVISION:?")
      expect(requireRecord(build(name).args, `${name} build arguments`).OCI_REVISION).toBe(
        "${OCI_REVISION:?Set OCI_REVISION to the full Git SHA}"
      )
    }
  })

  it("gates API and app startup on migration success and API health", () => {
    expect(service("migration")).toMatchObject({
      command: ["node", "packages/db/scripts/migrate.mjs"],
      restart: "no",
    })
    expect(service("api").depends_on).toEqual({
      migration: { condition: "service_completed_successfully" },
    })
    expect(service("app").depends_on).toEqual({
      api: { condition: "service_healthy" },
    })
    expect(service("api")).toHaveProperty("healthcheck")
    expect(service("app")).toHaveProperty("healthcheck")
    expect(service("web")).toHaveProperty("healthcheck")

    for (const name of ["api", "app", "web"]) {
      expect(service(name).restart).toBe("unless-stopped")
    }
  })

  it("publishes only HTTP services on an explicit trusted interface", () => {
    expect(service("migration")).not.toHaveProperty("ports")
    expect(requireStringArray(service("app").ports, "app ports")).toEqual([
      "${STAGING_BIND_ADDRESS:?Set STAGING_BIND_ADDRESS to the LAN or VPN interface}:4100:4100",
    ])
    expect(requireStringArray(service("api").ports, "api ports")).toEqual([
      "${STAGING_BIND_ADDRESS:?Set STAGING_BIND_ADDRESS to the LAN or VPN interface}:4101:4101",
    ])
    expect(requireStringArray(service("web").ports, "web ports")).toEqual([
      "${STAGING_BIND_ADDRESS:?Set STAGING_BIND_ADDRESS to the LAN or VPN interface}:4102:4102",
    ])
    expect(composeSource).not.toMatch(/postgres:\d+|5432:5432|0\.0\.0\.0:/)
  })

  it("keeps secrets at runtime and shares only the intended ingress secret", () => {
    const migrationEnvironment = environment("migration")
    const apiEnvironment = environment("api")
    const appEnvironment = environment("app")

    expect(migrationEnvironment.DATABASE_URL).toContain("${DATABASE_URL:?")
    expect(apiEnvironment.DATABASE_URL).toBe(migrationEnvironment.DATABASE_URL)
    expect(apiEnvironment.BETTER_AUTH_SECRET).toContain("${BETTER_AUTH_SECRET:?")
    expect(apiEnvironment.INGRESS_RATE_LIMIT_IDENTITY_SECRET).toBe(
      appEnvironment.INGRESS_RATE_LIMIT_IDENTITY_SECRET
    )

    for (const name of ["migration", "api", "app", "web"]) {
      const argumentsRecord = requireRecord(build(name).args, `${name} build arguments`)

      expect(argumentsRecord).not.toHaveProperty("DATABASE_URL")
      expect(argumentsRecord).not.toHaveProperty("BETTER_AUTH_SECRET")
      expect(argumentsRecord).not.toHaveProperty("INGRESS_RATE_LIMIT_IDENTITY_SECRET")
    }
  })

  it("fails interpolation when a required URL, database, or auth value is absent", () => {
    const apiEnvironment = environment("api")

    expect(apiEnvironment).toMatchObject({
      BETTER_AUTH_SECRET: "${BETTER_AUTH_SECRET:?Set BETTER_AUTH_SECRET}",
      BETTER_AUTH_URL: "${BETTER_AUTH_URL:?Set BETTER_AUTH_URL}",
      DATABASE_URL:
        "${DATABASE_URL:?Set DATABASE_URL to the Dokploy database internal connection URL}",
      INGRESS_RATE_LIMIT_IDENTITY_SECRET:
        "${INGRESS_RATE_LIMIT_IDENTITY_SECRET:?Set INGRESS_RATE_LIMIT_IDENTITY_SECRET}",
      NEXT_PUBLIC_API_URL: "${NEXT_PUBLIC_API_URL:?Set NEXT_PUBLIC_API_URL}",
      NEXT_PUBLIC_APP_URL: "${NEXT_PUBLIC_APP_URL:?Set NEXT_PUBLIC_APP_URL}",
      NEXT_PUBLIC_WEB_URL: "${NEXT_PUBLIC_WEB_URL:?Set NEXT_PUBLIC_WEB_URL}",
    })
  })
})

describe("Dokploy deployment fixtures", () => {
  it("scopes verifier images to the run-specific origins compiled into them", () => {
    for (const name of ["migration", "api", "app", "web"]) {
      expect(composeTestSource).toContain(
        `image: "harness-template-${name}:\${OCI_REVISION:?Set OCI_REVISION to the full Git SHA}-\${DOKPLOY_VERIFY_RUN_ID:?Set DOKPLOY_VERIFY_RUN_ID}"`
      )
    }
  })

  it("replaces stable staging ports with verifier-owned loopback bindings", () => {
    expect(composeTestSource.match(/ports: !override/g)).toHaveLength(3)
    expect(composeTestSource).toContain(
      '"127.0.0.1:${DOKPLOY_VERIFY_APP_PORT:?Set DOKPLOY_VERIFY_APP_PORT}:4100"'
    )
    expect(composeTestSource).toContain(
      '"127.0.0.1:${DOKPLOY_VERIFY_API_PORT:?Set DOKPLOY_VERIFY_API_PORT}:4101"'
    )
    expect(composeTestSource).toContain(
      '"127.0.0.1:${DOKPLOY_VERIFY_WEB_PORT:?Set DOKPLOY_VERIFY_WEB_PORT}:4102"'
    )
  })

  it("gives the verifier app a container-reachable API origin", () => {
    expect(composeTestSource.match(/NEXT_PUBLIC_API_URL: http:\/\/api:4101/g)).toHaveLength(2)
  })

  it("documents every required environment value without live credentials", () => {
    const example = parseEnvExample(readFileSync(envExamplePath, "utf8"))

    expect(Object.keys(example).sort()).toEqual(
      [
        "AI_MODE",
        "BETTER_AUTH_SECRET",
        "BETTER_AUTH_URL",
        "DATABASE_URL",
        "EMAIL_DELIVERY_MODE",
        "INGRESS_RATE_LIMIT_IDENTITY_SECRET",
        "NEXT_PUBLIC_API_URL",
        "NEXT_PUBLIC_APP_URL",
        "NEXT_PUBLIC_WEB_URL",
        "OCI_CREATED",
        "OCI_REVISION",
        "OCI_SOURCE",
        "OCI_VERSION",
        "STAGING_BIND_ADDRESS",
      ].sort()
    )
    expect(example.DATABASE_URL).toContain("@harness-staging-db:5432/")
    expect(example.DATABASE_URL).toContain("replace-me")
    expect(example.BETTER_AUTH_SECRET).toMatch(/^replace-/)
    expect(example.INGRESS_RATE_LIMIT_IDENTITY_SECRET).toMatch(/^replace-/)
    expect(example.STAGING_BIND_ADDRESS).not.toBe("0.0.0.0")
  })

  it("keeps the migration image and operator check in the command surface", () => {
    const dockerfile = readFileSync(dockerfilePath, "utf8")
    const packageDocument: unknown = JSON.parse(readFileSync(packagePath, "utf8"))
    const packageJson = requireRecord(packageDocument, "root package")
    const scripts = requireRecord(packageJson.scripts, "root package scripts")

    expect(dockerfile).toContain("FROM migration-dependencies AS migration")
    expect(dockerfile).toContain('CMD ["node", "packages/db/scripts/migrate.mjs"]')
    expect(scripts["container:build:migration"]).toContain("--target migration")
    expect(scripts["deployment:compose:check"]).toContain(
      "deploy/dokploy/compose.yml config --quiet"
    )
    expect(scripts["deployment:compose:test"]).toBe(
      "pnpm --dir packages/harness exec node --import tsx ../../scripts/verify-dokploy-compose.ts"
    )
  })
})
