import { describe, expect, it } from "vitest"

import { createLoggerConfig } from "./config.js"
import { createLoggerEnv } from "./env.js"

describe("createLoggerConfig", () => {
  it("creates console-first config by default", () => {
    const config = createLoggerConfig({
      env: createLoggerEnv({}),
    })

    expect(config).toMatchObject({
      env: {
        environment: "development",
        service: "harness-template",
      },
      minLevel: "info",
      redact: true,
      silent: false,
    })
    expect(config.drain).toBeUndefined()
  })

  it("can silence console output for disabled local logging", () => {
    const config = createLoggerConfig({
      env: createLoggerEnv({
        LOGGER_DRAIN: "none",
        LOGGER_ENVIRONMENT: "test",
        LOGGER_LEVEL: "warn",
        LOGGER_SERVICE_NAME: "api",
      }),
    })

    expect(config).toMatchObject({
      env: {
        environment: "test",
        service: "api",
      },
      minLevel: "warn",
      redact: true,
      silent: true,
    })
    expect(config.drain).toBeUndefined()
  })

  it("creates a file-system drain when requested", () => {
    const config = createLoggerConfig({
      env: createLoggerEnv({
        LOGGER_DRAIN: "fs",
        LOGGER_FS_DIRECTORY: ".evlog/test-logs",
      }),
      drainOptions: {
        pipeline: false,
      },
    })

    expect(config.silent).toBe(false)
    expect(config.drain).toEqual(expect.any(Function))
  })

  it("creates a PostHog Logs drain when explicitly requested", () => {
    const config = createLoggerConfig({
      env: createLoggerEnv({
        LOGGER_DRAIN: "posthog",
        POSTHOG_LOGS_API_KEY: "phc_test",
      }),
      drainOptions: {
        pipeline: false,
      },
    })

    expect(config.silent).toBe(false)
    expect(config.drain).toEqual(expect.any(Function))
  })
})
