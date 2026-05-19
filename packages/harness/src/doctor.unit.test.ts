import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { resolveHarnessContext } from "./context.js"
import {
  classifyPostgresError,
  createDoctorReport,
  type PostgresConnectionReport,
  type TcpPortReport,
  type ToolChecker,
} from "./doctor.js"
import { writeHarnessRuntimeFiles } from "./setup.js"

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
    })

    writeHarnessRuntimeFiles(context)

    const report = await createDoctorReport(context, {
      checkTcpPort: async () => closedPort,
      checkPostgres: async () => ({
        error: "database does not exist",
        reachable: false,
        status: "missing-database",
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
      reachable: false,
      status: "missing-database",
      urlValid: true,
    })
    expect(report.services.api).toMatchObject({
      listening: false,
      status: "closed",
    })
    expect(report.tools.d3k).toMatchObject({
      available: true,
      command: "pnpm exec d3k --version",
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
    })

    writeHarnessRuntimeFiles(context)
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
      checkTool,
    })

    expect(report.ok).toBe(false)
    expect(report.runtimeEnv.mismatchedKeys).toContain("HARNESS_WORKSPACE")
    expect(report.manifest.mismatchedKeys).toContain("workspace.slug")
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
