import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { resolveHarnessContext } from "./context.js"
import { writeHarnessRuntimeFilesOrThrow } from "./setup.js"

describe("writeHarnessRuntimeFiles", () => {
  it("writes ignored runtime files for the derived workspace", async () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-test-"))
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
    const result = writeHarnessRuntimeFilesOrThrow(context)

    expect(result.workspace.slug).toBe("agent-one")
    expect(fs.existsSync(result.paths.resolvedEnv)).toBe(true)
    expect(fs.existsSync(result.paths.workspaceEnv)).toBe(true)
    expect(fs.existsSync(result.paths.workspaceJson)).toBe(true)
    expect(fs.existsSync(result.paths.browserProfile)).toBe(true)
    expect(fs.readFileSync(result.paths.resolvedEnv, "utf8")).toContain(
      "BETTER_AUTH_URL=https://api.agent-one.localhost"
    )
    expect(fs.readFileSync(result.paths.resolvedEnv, "utf8")).toContain(
      "DATABASE_URL=postgres://postgres:postgres@localhost:5432/example_agent_one"
    )
    expect(fs.readFileSync(result.paths.resolvedEnv, "utf8")).toContain(
      "HARNESS_API_SERVICE_NAME=api.agent-one"
    )
    expect(fs.readFileSync(result.paths.resolvedEnv, "utf8")).toContain(
      "HARNESS_APP_URL=https://web.agent-one.localhost"
    )
    expect(fs.readFileSync(result.paths.resolvedEnv, "utf8")).toContain(
      "NEXT_PUBLIC_API_URL=https://api.agent-one.localhost"
    )
    expect(fs.readFileSync(result.paths.resolvedEnv, "utf8")).toContain(
      "NEXT_PUBLIC_WEB_URL=https://web.agent-one.localhost"
    )
    expect(fs.readFileSync(result.paths.resolvedEnv, "utf8")).toContain(
      "HARNESS_EMAIL_URL=https://email.agent-one.localhost"
    )
    expect(fs.readFileSync(result.paths.resolvedEnv, "utf8")).toContain(
      "HARNESS_STUDIO_URL=https://studio.agent-one.localhost"
    )
    expect(fs.readFileSync(result.paths.workspaceJson, "utf8")).toContain(
      '"betterAuthSecret": "redacted"'
    )
    expect(fs.readFileSync(result.paths.workspaceJson, "utf8")).toContain(
      "postgres://postgres:redacted@localhost:5432/example_agent_one"
    )
    expect(fs.readFileSync(result.paths.workspaceJson, "utf8")).toContain('"ignoredLocalKeys": []')
  })

  it("only loads harness bootstrap keys from root .env.local", async () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-test-"))
    fs.writeFileSync(
      path.join(repoRoot, "harness.config.ts"),
      "export default { projectName: 'example', postgres: { databasePrefix: 'example' } };\n"
    )
    fs.writeFileSync(
      path.join(repoRoot, ".env.local"),
      [
        "HARNESS_POSTGRES_URL=postgres://postgres:postgres@localhost:5433/postgres",
        "HARNESS_WORKSPACE=agent-one",
        "RESEND_API_KEY=re_secret",
        "NEXT_PUBLIC_API_URL=https://wrong.example.com",
      ].join("\n")
    )

    const context = await resolveHarnessContext({
      cwd: repoRoot,
      env: {},
    })
    const result = writeHarnessRuntimeFilesOrThrow(context)
    const resolvedEnv = fs.readFileSync(result.paths.resolvedEnv, "utf8")

    expect(result.ignoredLocalEnvKeys).toEqual(["NEXT_PUBLIC_API_URL", "RESEND_API_KEY"])
    expect(context.env.local).toEqual({
      HARNESS_POSTGRES_URL: "postgres://postgres:postgres@localhost:5433/postgres",
      HARNESS_WORKSPACE: "agent-one",
    })
    expect(resolvedEnv).toContain(
      "DATABASE_URL=postgres://postgres:postgres@localhost:5433/example_agent_one"
    )
    expect(resolvedEnv).toContain("NEXT_PUBLIC_API_URL=https://api.agent-one.localhost")
    expect(resolvedEnv).not.toContain("RESEND_API_KEY")
    expect(fs.readFileSync(result.paths.workspaceJson, "utf8")).toContain('"ignoredLocalKeys": [')
  })
})
