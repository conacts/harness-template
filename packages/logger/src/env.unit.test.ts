import { describe, expect, it } from "vitest"

import { createLoggerEnv } from "./env.js"

describe("createLoggerEnv", () => {
  it("uses deterministic defaults", () => {
    expect(createLoggerEnv({})).toMatchObject({
      LOGGER_DRAIN: "console",
      LOGGER_ENVIRONMENT: "development",
      LOGGER_FS_DIRECTORY: ".evlog/logs",
      LOGGER_LEVEL: "info",
      LOGGER_SERVICE_NAME: "harness-template",
      POSTHOG_LOGS_HOST: "https://us.i.posthog.com",
    })
  })

  it("accepts file-system logging configuration", () => {
    expect(
      createLoggerEnv({
        LOGGER_DRAIN: "fs",
        LOGGER_ENVIRONMENT: "preview",
        LOGGER_FS_DIRECTORY: ".harness/logs/evlog",
        LOGGER_LEVEL: "debug",
        LOGGER_SERVICE_NAME: "api",
      })
    ).toMatchObject({
      LOGGER_DRAIN: "fs",
      LOGGER_ENVIRONMENT: "preview",
      LOGGER_FS_DIRECTORY: ".harness/logs/evlog",
      LOGGER_LEVEL: "debug",
      LOGGER_SERVICE_NAME: "api",
    })
  })

  it("derives environment from host-provided variables", () => {
    expect(
      createLoggerEnv({
        NODE_ENV: "test",
      })
    ).toMatchObject({
      LOGGER_ENVIRONMENT: "test",
    })
    expect(
      createLoggerEnv({
        NODE_ENV: "test",
        VERCEL_ENV: "preview",
      })
    ).toMatchObject({
      LOGGER_ENVIRONMENT: "preview",
    })
  })

  it("rejects unknown drain modes", () => {
    expect(() =>
      createLoggerEnv({
        LOGGER_DRAIN: "unknown",
      })
    ).toThrow(/Invalid logger environment/)
  })

  it("accepts PostHog Logs drain configuration", () => {
    expect(
      createLoggerEnv({
        LOGGER_DRAIN: "posthog",
        POSTHOG_LOGS_API_KEY: "phc_test",
        POSTHOG_LOGS_HOST: "https://eu.i.posthog.com",
      })
    ).toMatchObject({
      LOGGER_DRAIN: "posthog",
      POSTHOG_LOGS_API_KEY: "phc_test",
      POSTHOG_LOGS_HOST: "https://eu.i.posthog.com",
    })
  })

  it("requires an explicit PostHog Logs API key for PostHog drains", () => {
    expect(() =>
      createLoggerEnv({
        LOGGER_DRAIN: "posthog",
      })
    ).toThrow(/POSTHOG_LOGS_API_KEY/)
  })

  it("rejects personal PostHog API keys for the logs API key", () => {
    expect(() =>
      createLoggerEnv({
        LOGGER_DRAIN: "posthog",
        POSTHOG_LOGS_API_KEY: "phx_test",
      })
    ).toThrow(/phc_/)
  })
})
