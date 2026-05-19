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

    expect(() => readHarnessRuntimeEnv(contextFor(filePath))).toThrow(
      /Run `pnpm runtime:setup`/
    )
  })

  it("fails loudly when the runtime env file is incomplete", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "harness-env-test-"))
    const filePath = path.join(dir, "resolved.env")

    fs.writeFileSync(filePath, "DATABASE_URL=postgres://localhost/example\n")

    expect(() => readHarnessRuntimeEnv(contextFor(filePath))).toThrow(
      /Missing: BETTER_AUTH_SECRET/
    )
  })

  it("returns the parsed runtime env when required keys exist", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "harness-env-test-"))
    const filePath = path.join(dir, "resolved.env")

    fs.writeFileSync(
      filePath,
      [
        "BETTER_AUTH_SECRET=00000000000000000000000000000000",
        "BETTER_AUTH_URL=http://agent-one-api.localhost:4100",
        "DATABASE_URL=postgres://localhost/example",
        "HARNESS_API_PORT=4100",
        "HARNESS_API_SERVICE_NAME=agent-one-api",
        "HARNESS_API_URL=http://agent-one-api.localhost:4100",
        "HARNESS_APP_PORT=3100",
        "HARNESS_APP_SERVICE_NAME=agent-one-web",
        "HARNESS_APP_URL=http://agent-one-web.localhost:3100",
        "HARNESS_BROWSER_PROFILE=/tmp/harness/browser/agent-one",
        "HARNESS_DATABASE_NAME=harness_agent_one",
        "HARNESS_STATE_DIR=/tmp/harness",
        "HARNESS_WORKSPACE=agent-one",
        "PORT=3100",
      ].join("\n")
    )

    expect(readHarnessRuntimeEnv(contextFor(filePath))).toEqual({
      BETTER_AUTH_SECRET: "00000000000000000000000000000000",
      BETTER_AUTH_URL: "http://agent-one-api.localhost:4100",
      DATABASE_URL: "postgres://localhost/example",
      HARNESS_API_PORT: "4100",
      HARNESS_API_SERVICE_NAME: "agent-one-api",
      HARNESS_API_URL: "http://agent-one-api.localhost:4100",
      HARNESS_APP_PORT: "3100",
      HARNESS_APP_SERVICE_NAME: "agent-one-web",
      HARNESS_APP_URL: "http://agent-one-web.localhost:3100",
      HARNESS_BROWSER_PROFILE: "/tmp/harness/browser/agent-one",
      HARNESS_DATABASE_NAME: "harness_agent_one",
      HARNESS_STATE_DIR: "/tmp/harness",
      HARNESS_WORKSPACE: "agent-one",
      PORT: "3100",
    })
  })

  it("rejects non-postgres database URLs", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "harness-env-test-"))
    const filePath = path.join(dir, "resolved.env")

    fs.writeFileSync(
      filePath,
      [
        "BETTER_AUTH_SECRET=00000000000000000000000000000000",
        "BETTER_AUTH_URL=http://agent-one-api.localhost:4100",
        "DATABASE_URL=https://example.com",
        "HARNESS_API_PORT=4100",
        "HARNESS_API_SERVICE_NAME=agent-one-api",
        "HARNESS_API_URL=http://agent-one-api.localhost:4100",
        "HARNESS_APP_PORT=3100",
        "HARNESS_APP_SERVICE_NAME=agent-one-web",
        "HARNESS_APP_URL=http://agent-one-web.localhost:3100",
        "HARNESS_BROWSER_PROFILE=/tmp/harness/browser/agent-one",
        "HARNESS_DATABASE_NAME=harness_agent_one",
        "HARNESS_STATE_DIR=/tmp/harness",
        "HARNESS_WORKSPACE=agent-one",
        "PORT=3100",
      ].join("\n")
    )

    expect(() => readHarnessRuntimeEnv(contextFor(filePath))).toThrow(
      /Expected a Postgres connection string/
    )
  })
})
