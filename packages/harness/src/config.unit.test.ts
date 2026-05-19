import { describe, expect, it } from "vitest"

import { resolveHarnessConfig } from "./config.js"

describe("resolveHarnessConfig", () => {
  it("fails loudly when service names collide after normalization", () => {
    expect(() =>
      resolveHarnessConfig({
        api: {
          name: "service",
        },
        app: {
          name: "Service",
        },
      })
    ).toThrow(/app\.name resolves to "service"/)
  })

  it("fails loudly when service port ranges overlap", () => {
    expect(() =>
      resolveHarnessConfig({
        api: {
          basePort: 4000,
          portRange: 100,
        },
        app: {
          basePort: 4050,
          portRange: 100,
        },
      })
    ).toThrow(/api port range 4000-4099 overlaps app port range 4050-4149/)
  })

  it("fails loudly when env var names are invalid", () => {
    expect(() =>
      resolveHarnessConfig({
        postgres: {
          baseUrlEnvVar: "HARNESS-POSTGRES-URL",
        },
      })
    ).toThrow(/postgres\.baseUrlEnvVar must be a valid environment variable name/)
  })
})
