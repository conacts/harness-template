import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { type EnvRecord, stringifyEnvFile } from "./env.js"
import {
  HarnessRuntimeEnvIncompleteError,
  HarnessRuntimeEnvInvalidError,
  HarnessRuntimeEnvMissingError,
} from "./errors.js"
import { readHarnessRuntimeEnv, readHarnessRuntimeEnvEffect } from "./runtime-env.js"

const VALID_RUNTIME_ENV: EnvRecord = {
  BETTER_AUTH_SECRET: "00000000000000000000000000000000",
  BETTER_AUTH_URL: "https://api.agent-one.localhost:1355",
  DATABASE_URL: "postgres://localhost/example",
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4100",
  HARNESS_API_HOST: "api.agent-one.localhost",
  HARNESS_API_PORT: "4100",
  HARNESS_API_SERVICE_NAME: "api.agent-one",
  HARNESS_API_URL: "https://api.agent-one.localhost:1355",
  HARNESS_APP_DIRECT_URL: "http://127.0.0.1:3100",
  HARNESS_APP_HOST: "app.agent-one.localhost",
  HARNESS_APP_PORT: "3100",
  HARNESS_APP_SERVICE_NAME: "app.agent-one",
  HARNESS_APP_URL: "https://app.agent-one.localhost:1355",
  HARNESS_BROWSER_PROFILE: "/tmp/harness/browser/agent-one",
  HARNESS_DATABASE_NAME: "harness_agent_one",
  HARNESS_EMAIL_DIRECT_URL: "http://127.0.0.1:6100",
  HARNESS_EMAIL_HOST: "email.agent-one.localhost",
  HARNESS_EMAIL_PORT: "6100",
  HARNESS_EMAIL_SERVICE_NAME: "email.agent-one",
  HARNESS_EMAIL_URL: "https://email.agent-one.localhost:1355",
  HARNESS_PORTLESS_PROXY_PORT: "1355",
  PORTLESS_HTTPS: "1",
  PORTLESS_STATE_DIR: "/tmp/harness/portless",
  HARNESS_STUDIO_BRIDGE_DIRECT_URL: "http://127.0.0.1:55100",
  HARNESS_STUDIO_BRIDGE_PORT: "55100",
  HARNESS_STATE_DIR: "/tmp/harness",
  HARNESS_STUDIO_DIRECT_URL: "http://127.0.0.1:5100",
  HARNESS_STUDIO_DRIZZLE_URL: "https://local.drizzle.studio?port=55100",
  HARNESS_STUDIO_HOST: "studio.agent-one.localhost",
  HARNESS_STUDIO_PORT: "5100",
  HARNESS_STUDIO_SERVICE_NAME: "studio.agent-one",
  HARNESS_STUDIO_URL: "https://studio.agent-one.localhost:1355",
  HARNESS_WEB_DIRECT_URL: "http://127.0.0.1:7100",
  HARNESS_WEB_HOST: "web.agent-one.localhost",
  HARNESS_WEB_PORT: "7100",
  HARNESS_WEB_SERVICE_NAME: "web.agent-one",
  HARNESS_WEB_URL: "https://web.agent-one.localhost:1355",
  HARNESS_WORKSPACE: "agent-one",
  INGRESS_RATE_LIMIT_IDENTITY_SECRET: "11111111111111111111111111111111",
  NEXT_PUBLIC_APP_URL: "https://app.agent-one.localhost:1355",
  NEXT_PUBLIC_API_URL: "https://api.agent-one.localhost:1355",
  NEXT_PUBLIC_WEB_URL: "https://web.agent-one.localhost:1355",
}

function contextFor(filePath: string) {
  return {
    paths: {
      resolvedEnv: filePath,
    },
  }
}

function writeRuntimeEnv(overrides: EnvRecord = {}): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "harness-env-test-"))
  const filePath = path.join(dir, "resolved.env")

  fs.writeFileSync(filePath, stringifyEnvFile({ ...VALID_RUNTIME_ENV, ...overrides }))

  return filePath
}

describe("readHarnessRuntimeEnv", () => {
  it.effect("fails loudly when runtime setup has not been run", () =>
    Effect.gen(function* () {
      const filePath = path.join(os.tmpdir(), "missing-harness-runtime.env")
      const error = yield* Effect.flip(readHarnessRuntimeEnvEffect(contextFor(filePath)))

      assert.instanceOf(error, HarnessRuntimeEnvMissingError)
      assert.include(error.message, "Run `pnpm runtime:setup`")
    })
  )

  it.effect("fails loudly when the runtime env file is incomplete", () =>
    Effect.gen(function* () {
      const dir = yield* Effect.sync(() =>
        fs.mkdtempSync(path.join(os.tmpdir(), "harness-env-test-"))
      )
      const filePath = path.join(dir, "resolved.env")

      yield* Effect.sync(() => {
        fs.writeFileSync(filePath, "DATABASE_URL=postgres://localhost/example\n")
      })

      const error = yield* Effect.flip(readHarnessRuntimeEnvEffect(contextFor(filePath)))

      assert.instanceOf(error, HarnessRuntimeEnvIncompleteError)
      assert.deepStrictEqual(error.missingKeys.slice(0, 1), ["BETTER_AUTH_SECRET"])
      assert.include(error.message, "Missing: BETTER_AUTH_SECRET")
    })
  )

  it.effect("returns the parsed runtime env when required keys exist", () =>
    Effect.gen(function* () {
      const filePath = yield* Effect.sync(() => writeRuntimeEnv())
      const env = yield* readHarnessRuntimeEnvEffect(contextFor(filePath))

      assert.deepStrictEqual(env, VALID_RUNTIME_ENV)
    })
  )

  it.effect("rejects non-postgres database URLs", () =>
    Effect.gen(function* () {
      const filePath = yield* Effect.sync(() =>
        writeRuntimeEnv({
          DATABASE_URL: "https://example.com",
        })
      )
      const error = yield* Effect.flip(readHarnessRuntimeEnvEffect(contextFor(filePath)))

      assert.instanceOf(error, HarnessRuntimeEnvInvalidError)
      assert.include(error.message, "Expected a Postgres connection string")
    })
  )

  it("keeps throwing compatibility wrappers", () => {
    const filePath = path.join(os.tmpdir(), "missing-harness-runtime.env")

    assert.throws(() => readHarnessRuntimeEnv(contextFor(filePath)), /Run `pnpm runtime:setup`/)
  })
})
