import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { readHarnessRuntimeEnv } from "./runtime-env.js"

function contextFor(filePath: string) {
  return {
    paths: {
      resolvedEnv: filePath,
    },
  }
}

describe("readHarnessRuntimeEnv", () => {
  it("fails loudly when runtime setup has not been run", () => {
    const filePath = path.join(os.tmpdir(), "missing-harness-runtime.env")

    expect(() => readHarnessRuntimeEnv(contextFor(filePath))).toThrow(/Run `pnpm runtime:setup`/)
  })

  it("fails loudly when the runtime env file is incomplete", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "harness-env-test-"))
    const filePath = path.join(dir, "resolved.env")

    fs.writeFileSync(filePath, "DATABASE_URL=postgres://localhost/example\n")

    expect(() => readHarnessRuntimeEnv(contextFor(filePath))).toThrow(/Missing: BETTER_AUTH_SECRET/)
  })

  it("returns the parsed runtime env when required keys exist", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "harness-env-test-"))
    const filePath = path.join(dir, "resolved.env")

    fs.writeFileSync(
      filePath,
      [
        "BETTER_AUTH_SECRET=00000000000000000000000000000000",
        "BETTER_AUTH_URL=https://api.agent-one.localhost",
        "DATABASE_URL=postgres://localhost/example",
        "HARNESS_API_DIRECT_URL=http://127.0.0.1:4100",
        "HARNESS_API_HOST=api.agent-one.localhost",
        "HARNESS_API_PORT=4100",
        "HARNESS_API_SERVICE_NAME=api.agent-one",
        "HARNESS_API_URL=https://api.agent-one.localhost",
        "HARNESS_APP_DIRECT_URL=http://127.0.0.1:3100",
        "HARNESS_APP_HOST=web.agent-one.localhost",
        "HARNESS_APP_PORT=3100",
        "HARNESS_APP_SERVICE_NAME=web.agent-one",
        "HARNESS_APP_URL=https://web.agent-one.localhost",
        "HARNESS_BROWSER_PROFILE=/tmp/harness/browser/agent-one",
        "HARNESS_DATABASE_NAME=harness_agent_one",
        "HARNESS_EMAIL_DIRECT_URL=http://127.0.0.1:6100",
        "HARNESS_EMAIL_HOST=email.agent-one.localhost",
        "HARNESS_EMAIL_PORT=6100",
        "HARNESS_EMAIL_SERVICE_NAME=email.agent-one",
        "HARNESS_EMAIL_URL=https://email.agent-one.localhost",
        "HARNESS_STUDIO_DIRECT_URL=http://127.0.0.1:5100",
        "HARNESS_STUDIO_HOST=studio.agent-one.localhost",
        "HARNESS_STUDIO_PORT=5100",
        "HARNESS_STUDIO_SERVICE_NAME=studio.agent-one",
        "HARNESS_STUDIO_URL=https://studio.agent-one.localhost",
        "HARNESS_STATE_DIR=/tmp/harness",
        "HARNESS_WORKSPACE=agent-one",
        "NEXT_PUBLIC_API_URL=https://api.agent-one.localhost",
        "NEXT_PUBLIC_WEB_URL=https://web.agent-one.localhost",
      ].join("\n")
    )

    expect(readHarnessRuntimeEnv(contextFor(filePath))).toEqual({
      BETTER_AUTH_SECRET: "00000000000000000000000000000000",
      BETTER_AUTH_URL: "https://api.agent-one.localhost",
      DATABASE_URL: "postgres://localhost/example",
      HARNESS_API_DIRECT_URL: "http://127.0.0.1:4100",
      HARNESS_API_HOST: "api.agent-one.localhost",
      HARNESS_API_PORT: "4100",
      HARNESS_API_SERVICE_NAME: "api.agent-one",
      HARNESS_API_URL: "https://api.agent-one.localhost",
      HARNESS_APP_DIRECT_URL: "http://127.0.0.1:3100",
      HARNESS_APP_HOST: "web.agent-one.localhost",
      HARNESS_APP_PORT: "3100",
      HARNESS_APP_SERVICE_NAME: "web.agent-one",
      HARNESS_APP_URL: "https://web.agent-one.localhost",
      HARNESS_BROWSER_PROFILE: "/tmp/harness/browser/agent-one",
      HARNESS_DATABASE_NAME: "harness_agent_one",
      HARNESS_EMAIL_DIRECT_URL: "http://127.0.0.1:6100",
      HARNESS_EMAIL_HOST: "email.agent-one.localhost",
      HARNESS_EMAIL_PORT: "6100",
      HARNESS_EMAIL_SERVICE_NAME: "email.agent-one",
      HARNESS_EMAIL_URL: "https://email.agent-one.localhost",
      HARNESS_STUDIO_DIRECT_URL: "http://127.0.0.1:5100",
      HARNESS_STUDIO_HOST: "studio.agent-one.localhost",
      HARNESS_STUDIO_PORT: "5100",
      HARNESS_STUDIO_SERVICE_NAME: "studio.agent-one",
      HARNESS_STUDIO_URL: "https://studio.agent-one.localhost",
      HARNESS_STATE_DIR: "/tmp/harness",
      HARNESS_WORKSPACE: "agent-one",
      NEXT_PUBLIC_API_URL: "https://api.agent-one.localhost",
      NEXT_PUBLIC_WEB_URL: "https://web.agent-one.localhost",
    })
  })

  it("rejects non-postgres database URLs", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "harness-env-test-"))
    const filePath = path.join(dir, "resolved.env")

    fs.writeFileSync(
      filePath,
      [
        "BETTER_AUTH_SECRET=00000000000000000000000000000000",
        "BETTER_AUTH_URL=https://api.agent-one.localhost",
        "DATABASE_URL=https://example.com",
        "HARNESS_API_DIRECT_URL=http://127.0.0.1:4100",
        "HARNESS_API_HOST=api.agent-one.localhost",
        "HARNESS_API_PORT=4100",
        "HARNESS_API_SERVICE_NAME=api.agent-one",
        "HARNESS_API_URL=https://api.agent-one.localhost",
        "HARNESS_APP_DIRECT_URL=http://127.0.0.1:3100",
        "HARNESS_APP_HOST=web.agent-one.localhost",
        "HARNESS_APP_PORT=3100",
        "HARNESS_APP_SERVICE_NAME=web.agent-one",
        "HARNESS_APP_URL=https://web.agent-one.localhost",
        "HARNESS_BROWSER_PROFILE=/tmp/harness/browser/agent-one",
        "HARNESS_DATABASE_NAME=harness_agent_one",
        "HARNESS_EMAIL_DIRECT_URL=http://127.0.0.1:6100",
        "HARNESS_EMAIL_HOST=email.agent-one.localhost",
        "HARNESS_EMAIL_PORT=6100",
        "HARNESS_EMAIL_SERVICE_NAME=email.agent-one",
        "HARNESS_EMAIL_URL=https://email.agent-one.localhost",
        "HARNESS_STUDIO_DIRECT_URL=http://127.0.0.1:5100",
        "HARNESS_STUDIO_HOST=studio.agent-one.localhost",
        "HARNESS_STUDIO_PORT=5100",
        "HARNESS_STUDIO_SERVICE_NAME=studio.agent-one",
        "HARNESS_STUDIO_URL=https://studio.agent-one.localhost",
        "HARNESS_STATE_DIR=/tmp/harness",
        "HARNESS_WORKSPACE=agent-one",
        "NEXT_PUBLIC_API_URL=https://api.agent-one.localhost",
        "NEXT_PUBLIC_WEB_URL=https://web.agent-one.localhost",
      ].join("\n")
    )

    expect(() => readHarnessRuntimeEnv(contextFor(filePath))).toThrow(
      /Expected a Postgres connection string/
    )
  })
})
