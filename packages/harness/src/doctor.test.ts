import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { resolveHarnessContext } from "./context.js"
import { classifyPostgresError, createDoctorReport } from "./doctor.js"
import { writeHarnessRuntimeFiles } from "./setup.js"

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
      checkPostgres: async () => ({
        error: "database does not exist",
        reachable: false,
        status: "missing-database",
      }),
    })

    expect(report.ok).toBe(false)
    expect(report.postgres).toMatchObject({
      databaseName: "example_agent_one",
      reachable: false,
      status: "missing-database",
      urlValid: true,
    })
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
