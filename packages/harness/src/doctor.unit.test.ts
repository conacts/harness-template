import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { resolveHarnessContext } from "./context.js"
import {
  checkDrizzleMigrations,
  checkPostgresConnection,
  classifyPostgresError,
  createDoctorReport,
  type MigrationDoctorReport,
  type PostgresConnectionReport,
  type TcpPortReport,
  type ToolChecker,
} from "./doctor.js"
import { writeHarnessRuntimeFilesOrThrow } from "./setup.js"

const connectedPostgres: PostgresConnectionReport = {
  error: null,
  reachable: true,
  status: "connected",
}

const closedPort: TcpPortReport = {
  error: null,
  listening: false,
  status: "closed",
}

const listeningPort: TcpPortReport = {
  error: null,
  listening: true,
  status: "listening",
}

const currentMigrations: MigrationDoctorReport = {
  appliedCount: 2,
  current: true,
  error: null,
  expectedCount: 2,
  latestAppliedAt: 1779160557986,
  latestExpectedAt: 1779160557986,
  status: "current",
}

const checkTool: ToolChecker = (spec) => ({
  available: true,
  command: spec.displayCommand,
  error: null,
  version: "test",
})

describe("createDoctorReport", () => {
  it("includes database connectivity in readiness", async () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-doctor-"))
    fs.writeFileSync(
      path.join(repoRoot, "harness.config.ts"),
      "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
    )
    const context = await resolveHarnessContext({
      cwd: repoRoot,
      env: {
        HARNESS_WORKSPACE: "agent-one",
      },
      resourceRegistryPath: testResourceRegistryPath(repoRoot),
    })

    writeHarnessRuntimeFilesOrThrow(context)

    const report = await createDoctorReport(context, {
      checkTcpPort: async () => closedPort,
      checkPostgres: async () => ({
        error: "database does not exist",
        reachable: false,
        status: "missing-database",
      }),
      checkMigrations: async () => ({
        ...currentMigrations,
        current: false,
        status: "unreachable",
      }),
      checkTool,
    })

    expect(report.ok).toBe(false)
    expect(report.runtimeEnv).toMatchObject({
      exists: true,
      missingKeys: [],
      mismatchedKeys: [],
      valid: true,
    })
    expect(report.manifest).toMatchObject({
      exists: true,
      matchesCurrentContext: true,
      validJson: true,
    })
    expect(report.postgres).toMatchObject({
      databaseName: "example_agent_one",
      recommendedFix: ["Run `pnpm db:setup` to create the current worktree database."],
      reachable: false,
      status: "missing-database",
      urlValid: true,
    })
    expect(report.migrations).toMatchObject({
      current: false,
      status: "unreachable",
    })
    expect(report.services.api).toMatchObject({
      listening: false,
      status: "closed",
    })
    expect(report.tools.portless).toMatchObject({
      available: true,
      command: "pnpm exec portless --version",
    })
  })

  it("reports stale generated runtime files", async () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-doctor-"))
    fs.writeFileSync(
      path.join(repoRoot, "harness.config.ts"),
      "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
    )
    const context = await resolveHarnessContext({
      cwd: repoRoot,
      env: {
        HARNESS_WORKSPACE: "agent-one",
      },
      resourceRegistryPath: testResourceRegistryPath(repoRoot),
    })

    writeHarnessRuntimeFilesOrThrow(context)
    fs.writeFileSync(
      context.paths.resolvedEnv,
      fs
        .readFileSync(context.paths.resolvedEnv, "utf8")
        .replace("HARNESS_WORKSPACE=agent-one", "HARNESS_WORKSPACE=agent-two")
    )
    fs.writeFileSync(
      context.paths.workspaceJson,
      fs
        .readFileSync(context.paths.workspaceJson, "utf8")
        .replace('"slug": "agent-one"', '"slug": "agent-two"')
    )

    const report = await createDoctorReport(context, {
      checkTcpPort: async () => closedPort,
      checkPostgres: async () => connectedPostgres,
      checkMigrations: async () => currentMigrations,
      checkTool,
    })

    expect(report.ok).toBe(false)
    expect(report.runtimeEnv.mismatchedKeys).toContain("HARNESS_WORKSPACE")
    expect(report.manifest.mismatchedKeys).toContain("workspace.slug")
  })

  it("reports root .env.local keys ignored by the harness", async () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-doctor-"))
    fs.writeFileSync(
      path.join(repoRoot, "harness.config.ts"),
      "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
    )
    fs.writeFileSync(
      path.join(repoRoot, ".env.local"),
      ["HARNESS_WORKSPACE=agent-one", "RESEND_API_KEY=re_secret"].join("\n")
    )
    const context = await resolveHarnessContext({
      cwd: repoRoot,
      env: {},
      resourceRegistryPath: testResourceRegistryPath(repoRoot),
    })

    writeHarnessRuntimeFilesOrThrow(context)

    const report = await createDoctorReport(context, {
      checkTcpPort: async () => closedPort,
      checkPostgres: async () => connectedPostgres,
      checkMigrations: async () => currentMigrations,
      checkTool,
    })

    expect(report.localEnv).toMatchObject({
      exists: true,
      ignoredKeys: ["RESEND_API_KEY"],
      loadedKeys: ["HARNESS_WORKSPACE"],
      sourcePath: path.join(fs.realpathSync(repoRoot), ".env.local"),
    })
    expect(report.runtimeEnv.mismatchedKeys).not.toContain("RESEND_API_KEY")
  })

  it("recommends local Postgres fixes when the database is unreachable", async () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-doctor-"))
    fs.writeFileSync(
      path.join(repoRoot, "harness.config.ts"),
      "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
    )
    const context = await resolveHarnessContext({
      cwd: repoRoot,
      env: {
        HARNESS_WORKSPACE: "agent-one",
      },
      resourceRegistryPath: testResourceRegistryPath(repoRoot),
    })

    writeHarnessRuntimeFilesOrThrow(context)

    const report = await createDoctorReport(context, {
      checkTcpPort: async () => closedPort,
      checkPostgres: async () => ({
        error: "connect ECONNREFUSED 127.0.0.1:5432",
        reachable: false,
        status: "unreachable",
      }),
      checkMigrations: async () => ({
        ...currentMigrations,
        current: false,
        status: "unreachable",
      }),
      checkTool,
    })

    expect(report.ok).toBe(false)
    expect(report.localEnv.exists).toBe(false)
    expect(report.postgres.recommendedFix).toEqual([
      "Ensure Docker or your local Postgres service is running.",
      "Check whether Postgres is listening on another local port.",
      "Run `pnpm harness bootstrap-env` before first setup to create the private root .env.local.",
      "If the host or port differs, set HARNESS_POSTGRES_URL in root .env.local.",
      "Then run `pnpm runtime:setup && pnpm db:setup`.",
    ])
  })

  it("includes migration readiness in the top-level status", async () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-doctor-"))
    fs.writeFileSync(
      path.join(repoRoot, "harness.config.ts"),
      "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
    )
    const context = await resolveHarnessContext({
      cwd: repoRoot,
      env: {
        HARNESS_WORKSPACE: "agent-one",
      },
      resourceRegistryPath: testResourceRegistryPath(repoRoot),
    })

    writeHarnessRuntimeFilesOrThrow(context)

    const report = await createDoctorReport(context, {
      checkTcpPort: async () => closedPort,
      checkPostgres: async () => connectedPostgres,
      checkMigrations: async () => ({
        appliedCount: 1,
        current: false,
        error: null,
        expectedCount: 2,
        latestAppliedAt: 1779150349603,
        latestExpectedAt: 1779160557986,
        status: "pending",
      }),
      checkTool,
    })

    expect(report.ok).toBe(false)
    expect(report.migrations).toMatchObject({
      appliedCount: 1,
      current: false,
      expectedCount: 2,
      status: "pending",
    })
  })

  it("reports portless proxy and stale current-worktree routes", async () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-doctor-"))

    fs.writeFileSync(
      path.join(repoRoot, "harness.config.ts"),
      "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
    )
    const context = await resolveHarnessContext({
      cwd: repoRoot,
      env: {
        HARNESS_WORKSPACE: "agent-one",
      },
      resourceRegistryPath: testResourceRegistryPath(repoRoot),
    })

    writeHarnessRuntimeFilesOrThrow(context)
    fs.mkdirSync(context.resources.portlessStateDir, { recursive: true })
    fs.writeFileSync(path.join(context.resources.portlessStateDir, "proxy.pid"), `${process.pid}`)
    fs.writeFileSync(
      path.join(context.resources.portlessStateDir, "proxy.port"),
      String(context.resources.portlessProxyPort)
    )
    fs.writeFileSync(
      path.join(context.resources.portlessStateDir, "routes.json"),
      `${JSON.stringify(
        [
          {
            hostname: context.resources.apiHost,
            pid: process.pid,
            port: 4444,
          },
        ],
        null,
        2
      )}\n`
    )

    const report = await createDoctorReport(context, {
      checkTcpPort: async ({ port }) =>
        port === context.resources.portlessProxyPort ? listeningPort : closedPort,
      checkPostgres: async () => connectedPostgres,
      checkMigrations: async () => currentMigrations,
      checkTool,
    })

    expect(report.ok).toBe(true)
    expect(report.portless.proxy).toMatchObject({
      expectedPort: context.resources.portlessProxyPort,
      expectedTls: false,
      port: context.resources.portlessProxyPort,
      portMatches: true,
      running: true,
      status: "running",
      tls: false,
      tlsMatches: true,
    })
    expect(report.portless.routes.api).toMatchObject({
      hostname: context.resources.apiHost,
      port: 4444,
      registered: true,
      stale: true,
      status: "stale",
    })
    expect(report.portless.routes.app).toMatchObject({
      registered: false,
      status: "not-registered",
    })
    expect(report.portless.serviceUrls.api).toMatchObject({
      reachable: false,
      status: "stale-route",
    })

    fs.writeFileSync(path.join(context.resources.portlessStateDir, "proxy.tls"), "1")
    const mismatchedReport = await createDoctorReport(context, {
      checkTcpPort: async ({ port }) =>
        port === context.resources.portlessProxyPort ? listeningPort : closedPort,
      checkPostgres: async () => connectedPostgres,
      checkMigrations: async () => currentMigrations,
      checkTool,
    })

    expect(mismatchedReport.portless.proxy).toMatchObject({
      expectedTls: false,
      status: "misconfigured",
      tls: true,
      tlsMatches: false,
    })
    expect(mismatchedReport.portless.proxy.error).toContain("configured for HTTPS; expected HTTP")
  })
})

describe("classifyPostgresError", () => {
  it("classifies missing databases", () => {
    expect(classifyPostgresError({ code: "3D000" })).toBe("missing-database")
  })

  it("classifies refused connections", () => {
    expect(classifyPostgresError({ code: "ECONNREFUSED" })).toBe("unreachable")
  })
})

describe("Postgres doctor checks", () => {
  it("rejects remote Postgres URLs before connection checks", async () => {
    const report = await checkPostgresConnection(
      "postgres://postgres:postgres@example.neon.tech/postgres"
    )

    expect(report).toMatchObject({
      reachable: false,
      status: "invalid-url",
    })
    expect(report.error).toContain("host must be local")
  })

  it("rejects remote Postgres URLs before migration queries", async () => {
    const report = await checkDrizzleMigrations({
      databaseUrl: "postgres://postgres:postgres@example.neon.tech/postgres",
      repoRoot: path.resolve(process.cwd(), "../.."),
    })

    expect(report).toMatchObject({
      current: false,
      status: "unreachable",
    })
    expect(report.error).toContain("host must be local")
  })
})

function testResourceRegistryPath(repoRoot: string): string {
  return path.join(repoRoot, ".test-machine", "resource-leases.json")
}
