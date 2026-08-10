import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { Effect } from "effect"

import { loadHarnessConfigEffect, resolveHarnessConfig } from "./config.js"
import { HarnessConfigLoadError } from "./errors.js"

describe("resolveHarnessConfig", () => {
  it("defaults Portless to an unprivileged per-worktree proxy range", () => {
    expect(resolveHarnessConfig().portless).toEqual({
      portRange: 1000,
      protocol: "http",
      proxyPort: 1355,
    })
  })

  it("supports one global HTTPS opt-in", () => {
    expect(
      resolveHarnessConfig({
        portless: {
          protocol: "https",
        },
      }).portless.protocol
    ).toBe("https")
  })

  it("fails loudly when the portless proxy port is invalid", () => {
    expect(() => resolveHarnessConfig({ portless: { proxyPort: 70_000 } })).toThrow(
      /portless\.proxyPort must be a TCP port between 1 and 65535/
    )
  })

  it("fails loudly when the Portless proxy range overlaps a direct service range", () => {
    expect(() =>
      resolveHarnessConfig({
        app: {
          basePort: 1355,
          portRange: 10,
        },
      })
    ).toThrow(/portless\.proxy port range 1355-2354 overlaps app port range 1355-1364/)
  })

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

  it.each([".", "nested/..", "../shared-state", "/tmp/harness-state"])(
    "rejects a state directory that is not a strict repository descendant: %s",
    (stateDir) => {
      expect(() =>
        resolveHarnessConfig({
          paths: {
            stateDir,
          },
        })
      ).toThrow(
        /paths\.stateDir must be a repository-relative path to a strict descendant directory/
      )
    }
  )

  it("loads config through an Effect boundary", async () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-config-"))
    fs.writeFileSync(
      path.join(repoRoot, "harness.config.ts"),
      "export default { projectName: 'example', api: { name: 'backend' } };\n"
    )

    const config = await Effect.runPromise(loadHarnessConfigEffect({ cwd: repoRoot }))

    expect(config).toMatchObject({
      api: {
        name: "backend",
      },
      projectName: "example",
    })
  })

  it("wraps invalid config modules in a typed Effect failure", async () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-config-"))
    fs.writeFileSync(path.join(repoRoot, "harness.config.ts"), "export default 'invalid';\n")

    const loadingConfig = Effect.runPromise(loadHarnessConfigEffect({ cwd: repoRoot }))

    await expect(loadingConfig).rejects.toBeInstanceOf(HarnessConfigLoadError)
    await expect(loadingConfig).rejects.toThrow("Loading harness config failed.")
    await expect(loadingConfig).rejects.toThrow("Harness config default export must be an object")
  })

  it("rejects legacy per-service protocol settings with migration guidance", async () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-config-"))
    fs.writeFileSync(
      path.join(repoRoot, "harness.config.ts"),
      "export default { app: { protocol: 'https' } };\n"
    )

    await expect(Effect.runPromise(loadHarnessConfigEffect({ cwd: repoRoot }))).rejects.toThrow(
      "app.protocol has moved to the global portless.protocol setting"
    )
  })
})
