import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

import { checkRuntimeFreeEntrypoints } from "../../../scripts/runtime-free-entrypoints.mjs"

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url))
const sourceScriptPath = path.join(repoRoot, "scripts/check-architecture-contract.mjs")
const runtimeFreeScriptPath = path.join(repoRoot, "scripts/runtime-free-entrypoints.mjs")

describe("architecture contract checker", () => {
  it("ignores transient harness browser profile state", () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-architecture-check-"))

    try {
      const scriptPath = path.join(tempRoot, "scripts/check-architecture-contract.mjs")
      const runtimeFreePath = path.join(tempRoot, "scripts/runtime-free-entrypoints.mjs")
      const packageDirectory = path.join(tempRoot, "packages/demo")
      const browserProfileDirectory = path.join(tempRoot, ".harness/browser/profile")

      fs.mkdirSync(path.dirname(scriptPath), { recursive: true })
      fs.mkdirSync(path.join(packageDirectory, "src"), { recursive: true })
      fs.mkdirSync(browserProfileDirectory, { recursive: true })
      fs.copyFileSync(sourceScriptPath, scriptPath)
      fs.copyFileSync(runtimeFreeScriptPath, runtimeFreePath)
      fs.writeFileSync(
        path.join(packageDirectory, "package.json"),
        JSON.stringify({ name: "demo", private: true })
      )
      fs.writeFileSync(path.join(packageDirectory, "src/index.ts"), "export const demo = true\n")
      fs.symlinkSync(
        "__missing_chrome_profile_file__",
        path.join(browserProfileDirectory, "RunningChromeVersion")
      )

      const result = spawnSync(process.execPath, [scriptPath], {
        cwd: tempRoot,
        encoding: "utf8",
      })

      expect(result.status).toBe(0)
      expect(result.stderr).toBe("")
      expect(result.stdout).toContain("Architecture contract check passed.")
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("cold-imports a runtime-free export across source, production, and env modes", () => {
    const tempRoot = createEntrypointFixture({ eagerRuntimeImport: false })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(4)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("reports a newly eager runtime-adapter import with exact machine diagnostics", () => {
    const tempRoot = createEntrypointFixture({ eagerRuntimeImport: true })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(4)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/runtime.mjs",
            entrypoint: ".",
            environment: "absent-env",
            mode: "source",
            package: "@fixture/contract",
            workspace: "packages/contract",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/runtime.mjs",
            entrypoint: ".",
            environment: "malformed-unrelated-env",
            mode: "production",
            package: "@fixture/contract",
            workspace: "packages/contract",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })
})

function createEntrypointFixture(input: { readonly eagerRuntimeImport: boolean }): string {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "runtime-free-entrypoint-"))
  const packageDirectory = path.join(tempRoot, "packages/contract")
  const coreSource = input.eagerRuntimeImport
    ? 'import "./runtime.mjs"\nexport const contract = true\n'
    : "export const contract = true\n"

  fs.mkdirSync(path.join(packageDirectory, "src"), { recursive: true })
  fs.mkdirSync(path.join(packageDirectory, "dist"), { recursive: true })
  fs.writeFileSync(
    path.join(tempRoot, "repository.classification.json"),
    JSON.stringify({
      schemaVersion: 1,
      workspaces: [
        {
          publicEntrypoints: {
            providerDependencies: ["provider-sdk"],
            runtimeAdapters: ["./runtime"],
            runtimeFree: ["."],
          },
          workspace: "packages/contract",
        },
      ],
    })
  )
  fs.writeFileSync(
    path.join(packageDirectory, "package.json"),
    JSON.stringify({
      exports: {
        ".": {
          default: "./src/core.mjs",
          production: { default: "./dist/core.mjs" },
        },
        "./runtime": {
          default: "./src/runtime.mjs",
          production: { default: "./dist/runtime.mjs" },
        },
      },
      name: "@fixture/contract",
      type: "module",
    })
  )
  fs.writeFileSync(path.join(packageDirectory, "src/core.mjs"), coreSource)
  fs.writeFileSync(path.join(packageDirectory, "src/runtime.mjs"), "export const runtime = true\n")
  fs.writeFileSync(path.join(packageDirectory, "dist/core.mjs"), coreSource)
  fs.writeFileSync(path.join(packageDirectory, "dist/runtime.mjs"), "export const runtime = true\n")

  return tempRoot
}
