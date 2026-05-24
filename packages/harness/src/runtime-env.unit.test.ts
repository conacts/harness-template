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
  AGENT_RUNTIME_SERVICE_TOKEN: "0000000000000000000000000000000000000000",
  AGENT_RUNTIME_URL: "https://ai.agent-one.localhost",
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
  HARNESS_AI_DIRECT_URL: "http://127.0.0.1:7100",
  HARNESS_AI_HOST: "ai.agent-one.localhost",
  HARNESS_AI_PORT: "7100",
  HARNESS_AI_SERVICE_NAME: "ai.agent-one",
  HARNESS_AI_URL: "https://ai.agent-one.localhost",
  HARNESS_STATE_DIR: "/tmp/harness",
  HARNESS_STUDIO_DIRECT_URL: "http://127.0.0.1:5100",
  HARNESS_STUDIO_HOST: "studio.agent-one.localhost",
  HARNESS_STUDIO_PORT: "5100",
  HARNESS_STUDIO_SERVICE_NAME: "studio.agent-one",
  HARNESS_STUDIO_URL: "https://studio.agent-one.localhost",
  HARNESS_WORKSPACE: "agent-one",
  NEXT_PUBLIC_API_URL: "https://api.agent-one.localhost",
  NEXT_PUBLIC_WEB_URL: "https://web.agent-one.localhost",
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

      yield* Effect.sync(() =>
        fs.writeFileSync(filePath, "DATABASE_URL=postgres://localhost/example\n")
      )

      const error = yield* Effect.flip(readHarnessRuntimeEnvEffect(contextFor(filePath)))

      assert.instanceOf(error, HarnessRuntimeEnvIncompleteError)
      assert.include(error.missingKeys, "BETTER_AUTH_SECRET")
      assert.include(error.message, "BETTER_AUTH_SECRET")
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
