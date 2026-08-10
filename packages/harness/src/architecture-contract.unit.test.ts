import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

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
      fs.mkdirSync(path.join(tempRoot, "node_modules"))
      fs.mkdirSync(path.join(packageDirectory, "src"), { recursive: true })
      fs.mkdirSync(browserProfileDirectory, { recursive: true })
      fs.copyFileSync(sourceScriptPath, scriptPath)
      fs.copyFileSync(runtimeFreeScriptPath, runtimeFreePath)
      fs.symlinkSync(
        fs.realpathSync(path.join(repoRoot, "node_modules/typescript")),
        path.join(tempRoot, "node_modules/typescript"),
        "dir"
      )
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
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it.each(["import", "node"])(
    "resolves source and production targets through nested %s export conditions",
    (condition) => {
      const tempRoot = createEntrypointFixture({ eagerImport: "none" })
      const packageJsonPath = path.join(tempRoot, "packages/contract/package.json")

      try {
        const packageJson = readFixturePackageJson(packageJsonPath)

        fs.writeFileSync(
          packageJsonPath,
          JSON.stringify({
            ...packageJson,
            exports: {
              ...packageJson.exports,
              ".": {
                [condition]: {
                  production: "./dist/core.mjs",
                  default: "./src/core.mjs",
                },
              },
            },
          })
        )

        const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

        expect(report.failures).toEqual([])
        expect(report.probes).toBe(6)
      } finally {
        fs.rmSync(tempRoot, { force: true, recursive: true })
      }
    }
  )

  it("probes distinct CommonJS require export targets", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            ".": {
              import: {
                production: "./dist/core.mjs",
                default: "./src/core.mjs",
              },
              require: {
                production: "./dist/require-provider.cjs",
                default: "./src/require-provider.cjs",
              },
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "require-provider.cjs"),
          'require("provider-sdk")\nmodule.exports = { contract: true }\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(12)
      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            condition: "require",
            dependency: "provider-sdk",
            mode: "source",
          }),
          expect.objectContaining({
            condition: "require",
            dependency: "provider-sdk",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("probes nested combinations of custom export conditions", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            ".": {
              browser: {
                development: {
                  production: "./dist/conditional-runtime.mjs",
                  default: "./src/conditional-runtime.mjs",
                },
                production: "./dist/core.mjs",
                default: "./src/core.mjs",
              },
              production: "./dist/core.mjs",
              default: "./src/core.mjs",
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "conditional-runtime.mjs"),
          'import "provider-sdk"\nexport const contract = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(18)
      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            condition: "browser,development",
            dependency: "provider-sdk",
            mode: "source",
          }),
          expect.objectContaining({
            condition: "browser,development",
            dependency: "provider-sdk",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("probes the default fallback selected when Node addons are disabled", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            ".": {
              "node-addons": {
                production: "./dist/core.mjs",
                default: "./src/core.mjs",
              },
              default: {
                production: "./dist/no-addons.mjs",
                default: "./src/no-addons.mjs",
              },
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "no-addons.mjs"),
          'import "provider-sdk"\nexport const contract = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(12)
      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            condition: "no-addons",
            dependency: "provider-sdk",
            mode: "source",
          }),
          expect.objectContaining({
            condition: "no-addons",
            dependency: "provider-sdk",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("probes the default fallback selected when require-module is disabled", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            ".": {
              "module-sync": {
                production: "./dist/core.mjs",
                default: "./src/core.mjs",
              },
              default: {
                production: "./dist/no-require-module.mjs",
                default: "./src/no-require-module.mjs",
              },
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "no-require-module.mjs"),
          'import "provider-sdk"\nexport const contract = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(12)
      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            condition: "no-require-module",
            dependency: "provider-sdk",
            mode: "source",
          }),
          expect.objectContaining({
            condition: "no-require-module",
            dependency: "provider-sdk",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("probes user conditions declared by package import maps", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          imports: {
            ...(isUnknownRecord(packageJson.imports) ? packageJson.imports : {}),
            "#conditional": {
              browser: "provider-sdk",
              default: "./src/conditional-safe.mjs",
            },
          },
        })
      )
      fs.writeFileSync(
        path.join(packageDirectory, "src/conditional-safe.mjs"),
        "export const safe = true\n"
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "#conditional"\nexport const contract = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(12)
      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            condition: "browser",
            dependency: "provider-sdk",
            mode: "source",
          }),
          expect.objectContaining({
            condition: "browser",
            dependency: "provider-sdk",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("combines user conditions declared by separate package import mappings", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          imports: {
            "#one": {
              browser: {
                production: "./dist/browser.mjs",
                default: "./src/browser.mjs",
              },
              production: "./dist/safe.mjs",
              default: "./src/safe.mjs",
            },
            "#two": {
              development: "provider-sdk",
              production: "./dist/safe.mjs",
              default: "./src/safe.mjs",
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "#one"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "browser.mjs"),
          'import "#two"\nexport const browser = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "safe.mjs"),
          "export const safe = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(24)
      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            condition: "browser,development",
            dependency: "provider-sdk",
            mode: "source",
          }),
          expect.objectContaining({
            condition: "browser,development",
            dependency: "provider-sdk",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("combines conditions across conditional entrypoint and dependency targets", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const dependencyDirectory = path.join(tempRoot, "packages/conditional-dependency")
    const classificationPath = path.join(tempRoot, "repository.classification.json")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const classification = readFixtureClassification(classificationPath)
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        classificationPath,
        JSON.stringify({
          ...classification,
          workspaces: [
            ...classification.workspaces,
            { workspace: "packages/conditional-dependency" },
          ],
        })
      )
      fs.mkdirSync(dependencyDirectory)
      fs.writeFileSync(
        path.join(dependencyDirectory, "package.json"),
        JSON.stringify({
          exports: {
            ".": {
              development: "./provider.mjs",
              default: "./safe.mjs",
            },
          },
          name: "@fixture/conditional-dependency",
          type: "module",
        })
      )
      fs.writeFileSync(
        path.join(dependencyDirectory, "provider.mjs"),
        'import "provider-sdk"\nexport const provider = true\n'
      )
      fs.writeFileSync(path.join(dependencyDirectory, "safe.mjs"), "export const safe = true\n")
      fs.symlinkSync(
        dependencyDirectory,
        path.join(packageDirectory, "node_modules/@fixture/conditional-dependency"),
        "dir"
      )
      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            ".": {
              browser: {
                production: "./dist/browser-core.mjs",
                default: "./src/browser-core.mjs",
              },
              production: "./dist/core.mjs",
              default: "./src/core.mjs",
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "browser-core.mjs"),
          'import "@fixture/conditional-dependency"\nexport const contract = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(24)
      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            condition: "browser,development",
            dependency: "provider-sdk",
            mode: "source",
          }),
          expect.objectContaining({
            condition: "browser,development",
            dependency: "provider-sdk",
            mode: "production",
          }),
        ])
      )
      expect(report.failures.every((failure) => failure.condition === "browser,development")).toBe(
        true
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("combines conditions contributed by sibling workspace dependencies", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const browserDirectory = path.join(tempRoot, "packages/browser-dependency")
    const developmentDirectory = path.join(tempRoot, "packages/development-dependency")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const classification = readFixtureClassification(classificationPath)

      fs.writeFileSync(
        classificationPath,
        JSON.stringify({
          ...classification,
          workspaces: [
            ...classification.workspaces,
            { workspace: "packages/browser-dependency" },
            { workspace: "packages/development-dependency" },
          ],
        })
      )

      for (const [directory, name, condition] of [
        [browserDirectory, "@fixture/browser-dependency", "browser"],
        [developmentDirectory, "@fixture/development-dependency", "development"],
      ] as const) {
        fs.mkdirSync(directory)
        fs.writeFileSync(
          path.join(directory, "package.json"),
          JSON.stringify({
            exports: { ".": { [condition]: "./active.mjs", default: "./inactive.mjs" } },
            name,
            type: "module",
          })
        )
        fs.writeFileSync(path.join(directory, "active.mjs"), "export const active = true\n")
        fs.writeFileSync(path.join(directory, "inactive.mjs"), "export const active = false\n")
        fs.symlinkSync(directory, path.join(packageDirectory, `node_modules/${name}`), "dir")
      }

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import { active as browserActive } from "@fixture/browser-dependency"\nimport { active as developmentActive } from "@fixture/development-dependency"\nif (browserActive && developmentActive) {\n  await import("provider-sdk")\n}\nexport const contract = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(24)
      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            condition: "browser,development",
            dependency: "provider-sdk",
            mode: "source",
          }),
          expect.objectContaining({
            condition: "browser,development",
            dependency: "provider-sdk",
            mode: "production",
          }),
        ])
      )
      expect(report.failures.every((failure) => failure.condition === "browser,development")).toBe(
        true
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("discovers malformed probe keys read through runtimeEnv parameters", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const guardedEntrypoint = `
if (process.env.RUNTIME_ENV_PARAMETER_ONLY === "malformed-runtime-free-probe") {
  throw new Error("malformed runtimeEnv parameter value")
}
export const contract = true
`

    try {
      fs.writeFileSync(
        path.join(packageDirectory, "src/env.ts"),
        `
type RuntimeEnv = { readonly RUNTIME_ENV_PARAMETER_ONLY?: string }
export const readRuntimeEnv = (runtimeEnv: RuntimeEnv = process.env) =>
  runtimeEnv.RUNTIME_ENV_PARAMETER_ONLY
`
      )
      fs.writeFileSync(path.join(packageDirectory, "src/core.mjs"), guardedEntrypoint)
      fs.writeFileSync(path.join(packageDirectory, "dist/core.mjs"), guardedEntrypoint)

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(
        report.failures.map(({ code, environment, mode }) => ({ code, environment, mode }))
      ).toEqual([
        {
          code: "RUNTIME_FREE_COLD_IMPORT_FAILED",
          environment: "malformed-unrelated-env",
          mode: "source",
        },
        {
          code: "RUNTIME_FREE_COLD_IMPORT_FAILED",
          environment: "malformed-unrelated-env",
          mode: "production",
        },
      ])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("redacts cold-import process output from diagnostics", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const secret = "fixture-secret-token"

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          `process.stdout.write(${JSON.stringify(secret)})\nprocess.stderr.write(${JSON.stringify(secret)})\nthrow new Error(${JSON.stringify(secret)})\n`
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures.every(({ code }) => code === "RUNTIME_FREE_COLD_IMPORT_FAILED")).toBe(
        true
      )
      expect(
        report.failures.every(({ message }) =>
          /^[^:]+: Process exited with status 1\.$/.test(message)
        )
      ).toBe(true)
      expect(JSON.stringify(report)).not.toContain(secret)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("bounds a cold import that retains an event-loop handle", () => {
    const tempRoot = createEntrypointFixture({
      eagerImport: "development-persistent-handle",
    })
    const startedAt = Date.now()

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot, probeTimeoutMs: 1_000 })

      expect(Date.now() - startedAt).toBeLessThan(5_000)
      expect(report.failures).toEqual([
        expect.objectContaining({
          code: "RUNTIME_FREE_COLD_IMPORT_TIMED_OUT",
          dependency: null,
          entrypoint: ".",
          environment: "development-env",
          message: "Cold import exceeded the 1000 ms timeout.",
          mode: "source",
          package: "@fixture/contract",
          workspace: "packages/contract",
        }),
      ])
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  }, 10_000)

  it("forcibly bounds a cold import that ignores SIGTERM", () => {
    const tempRoot = createEntrypointFixture({
      eagerImport: "development-sigterm-resistant-handle",
    })
    const startedAt = Date.now()

    try {
      const result = spawnSync(
        process.execPath,
        [
          "--input-type=module",
          "--eval",
          `
            import { checkRuntimeFreeEntrypoints } from ${JSON.stringify(pathToFileURL(runtimeFreeScriptPath).href)}
            const report = checkRuntimeFreeEntrypoints({
              root: ${JSON.stringify(tempRoot)},
              probeTimeoutMs: 1_000,
            })
            const [failure] = report.failures
            process.stdout.write(JSON.stringify({
              code: failure?.code,
              dependency: failure?.dependency,
              entrypoint: failure?.entrypoint,
              environment: failure?.environment,
              failures: report.failures.length,
              message: failure?.message,
              mode: failure?.mode,
              package: failure?.package,
              workspace: failure?.workspace,
            }))
          `,
        ],
        {
          encoding: "utf8",
          killSignal: "SIGKILL",
          timeout: 5_000,
        }
      )

      if (result.status !== 0) {
        throw new Error(result.error?.message ?? result.stderr)
      }
      expect(Date.now() - startedAt).toBeLessThan(5_000)
      expect(result.stdout).toBe(
        JSON.stringify({
          code: "RUNTIME_FREE_COLD_IMPORT_TIMED_OUT",
          dependency: null,
          entrypoint: ".",
          environment: "development-env",
          failures: 1,
          message: "Cold import exceeded the 1000 ms timeout.",
          mode: "source",
          package: "@fixture/contract",
          workspace: "packages/contract",
        })
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  }, 10_000)

  it("reports a signal-terminated cold import", () => {
    const tempRoot = createEntrypointFixture({
      eagerImport: "development-signal-termination",
    })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([
        expect.objectContaining({
          code: "RUNTIME_FREE_COLD_IMPORT_TERMINATED",
          dependency: null,
          entrypoint: ".",
          environment: "development-env",
          message: "Cold import terminated by signal SIGTERM.",
          mode: "source",
          package: "@fixture/contract",
          workspace: "packages/contract",
        }),
      ])
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("rejects status-zero children that exit before the import completes", () => {
    const tempRoot = createEntrypointFixture({
      eagerImport: "zero-exit-before-import-completion",
    })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(
        report.failures.map(({ code, environment, message, mode }) => ({
          code,
          environment,
          message,
          mode,
        }))
      ).toEqual([
        {
          code: "RUNTIME_FREE_COLD_IMPORT_INCOMPLETE",
          environment: "absent-env",
          message:
            "Cold import process exited successfully before the entrypoint import completed.",
          mode: "source",
        },
        {
          code: "RUNTIME_FREE_COLD_IMPORT_INCOMPLETE",
          environment: "malformed-unrelated-env",
          message:
            "Cold import process exited successfully before the entrypoint import completed.",
          mode: "source",
        },
        {
          code: "RUNTIME_FREE_COLD_IMPORT_INCOMPLETE",
          environment: "development-env",
          message:
            "Cold import process exited successfully before the entrypoint import completed.",
          mode: "source",
        },
        {
          code: "RUNTIME_FREE_COLD_IMPORT_INCOMPLETE",
          environment: "test-env",
          message:
            "Cold import process exited successfully before the entrypoint import completed.",
          mode: "source",
        },
        {
          code: "RUNTIME_FREE_COLD_IMPORT_INCOMPLETE",
          environment: "absent-env",
          message:
            "Cold import process exited successfully before the entrypoint import completed.",
          mode: "production",
        },
        {
          code: "RUNTIME_FREE_COLD_IMPORT_INCOMPLETE",
          environment: "malformed-unrelated-env",
          message:
            "Cold import process exited successfully before the entrypoint import completed.",
          mode: "production",
        },
      ])
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("rebuilds existing production targets before probing them", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const fakeBin = path.join(tempRoot, "fake-bin")
    const buildInvocation = path.join(tempRoot, "build-invocation.json")
    const previousPath = process.env.PATH

    try {
      fs.writeFileSync(path.join(tempRoot, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n")
      fs.writeFileSync(
        path.join(tempRoot, "packages/contract/dist/core.mjs"),
        'import "./runtime.mjs"\nexport const contract = true\n'
      )
      fs.mkdirSync(fakeBin)
      fs.writeFileSync(
        path.join(fakeBin, "pnpm"),
        `#!/usr/bin/env node
const fs = require("node:fs")
const path = require("node:path")
const root = process.cwd()
fs.writeFileSync(path.join(root, "build-invocation.json"), JSON.stringify(process.argv.slice(2)))
fs.copyFileSync(
  path.join(root, "packages/contract/src/core.mjs"),
  path.join(root, "packages/contract/dist/core.mjs")
)
`
      )
      fs.chmodSync(path.join(fakeBin, "pnpm"), 0o755)
      process.env.PATH = `${fakeBin}${path.delimiter}${previousPath ?? ""}`

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(JSON.parse(fs.readFileSync(buildInvocation, "utf8"))).toEqual([
        "exec",
        "turbo",
        "build",
        "--filter=@fixture/contract",
        "--filter=@fixture/provider",
      ])
      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      if (previousPath === undefined) {
        delete process.env.PATH
      } else {
        process.env.PATH = previousPath
      }
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("rebuilds adapter-only workspaces before collecting production graphs", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const contractDirectory = path.join(tempRoot, "packages/contract")
    const fakeBin = path.join(tempRoot, "fake-bin")
    const buildInvocation = path.join(tempRoot, "build-invocation.json")
    const previousPath = process.env.PATH

    try {
      fs.writeFileSync(path.join(tempRoot, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n")
      fs.writeFileSync(
        path.join(contractDirectory, "dist/core.mjs"),
        'import "../../provider/dist/runtime-child.mjs"\nexport const contract = true\n'
      )
      fs.mkdirSync(fakeBin)
      fs.writeFileSync(
        path.join(fakeBin, "pnpm"),
        `#!/usr/bin/env node
const fs = require("node:fs")
const path = require("node:path")
const root = process.cwd()
const args = process.argv.slice(2)
fs.writeFileSync(path.join(root, "build-invocation.json"), JSON.stringify(args))
if (args.includes("--filter=@fixture/provider")) {
  fs.writeFileSync(
    path.join(root, "packages/provider/dist/runtime.mjs"),
    'import "./runtime-child.mjs"\\nexport const runtime = true\\n'
  )
  fs.writeFileSync(
    path.join(root, "packages/provider/dist/runtime-child.mjs"),
    "export const internal = true\\n"
  )
}
`
      )
      fs.chmodSync(path.join(fakeBin, "pnpm"), 0o755)
      process.env.PATH = `${fakeBin}${path.delimiter}${previousPath ?? ""}`

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(fs.existsSync(buildInvocation)).toBe(true)
      expect(JSON.parse(fs.readFileSync(buildInvocation, "utf8"))).toEqual([
        "exec",
        "turbo",
        "build",
        "--filter=@fixture/contract",
        "--filter=@fixture/provider",
      ])
      expect(report.failures).toHaveLength(2)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "../provider/dist/runtime-child.mjs",
            environment: "absent-env",
            mode: "production",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "../provider/dist/runtime-child.mjs",
            environment: "malformed-unrelated-env",
            mode: "production",
          }),
        ])
      )
    } finally {
      if (previousPath === undefined) {
        delete process.env.PATH
      } else {
        process.env.PATH = previousPath
      }
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("redacts captured build output from production-build diagnostics", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const fakeBin = path.join(tempRoot, "fake-bin")
    const previousPath = process.env.PATH
    const previousSecret = process.env.RUNTIME_FREE_BUILD_SECRET
    const secret = "build-secret-should-not-appear"

    try {
      fs.writeFileSync(path.join(tempRoot, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n")
      fs.mkdirSync(fakeBin)
      fs.writeFileSync(
        path.join(fakeBin, "pnpm"),
        `#!/usr/bin/env node
process.stdout.write(process.env.RUNTIME_FREE_BUILD_SECRET ?? "missing")
process.stderr.write(process.env.RUNTIME_FREE_BUILD_SECRET ?? "missing")
process.exit(23)
`
      )
      fs.chmodSync(path.join(fakeBin, "pnpm"), 0o755)
      process.env.PATH = `${fakeBin}${path.delimiter}${previousPath ?? ""}`
      process.env.RUNTIME_FREE_BUILD_SECRET = secret

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([
        expect.objectContaining({
          code: "RUNTIME_FREE_PRODUCTION_BUILD_FAILED",
          message: "Process exited with status 23.",
        }),
      ])
      expect(JSON.stringify(report)).not.toContain(secret)
    } finally {
      if (previousPath === undefined) {
        delete process.env.PATH
      } else {
        process.env.PATH = previousPath
      }
      if (previousSecret === undefined) {
        delete process.env.RUNTIME_FREE_BUILD_SECRET
      } else {
        process.env.RUNTIME_FREE_BUILD_SECRET = previousSecret
      }
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("reports a newly eager runtime-adapter import with exact machine diagnostics", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "local-runtime-adapter" })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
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

  it("reports an internal server module reached through a directory entrypoint", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        const serverDirectory = path.join(packageDirectory, mode, "server")

        fs.mkdirSync(serverDirectory)
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./server/index.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(path.join(serverDirectory, "index.mjs"), "export const server = true\n")
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/server/index.mjs",
            environment: "absent-env",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/server/index.mjs",
            environment: "malformed-unrelated-env",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("reports a denied runtime import even when the entrypoint catches it", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "caught-provider-dependency" })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "provider-sdk",
            environment: "absent-env",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "provider-sdk",
            environment: "malformed-unrelated-env",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("reports a provider reached through a package import alias", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "caught-provider-import-alias" })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "provider-sdk",
            environment: "absent-env",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "provider-sdk",
            environment: "malformed-unrelated-env",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("reports a workspace provider reached through a package import alias", () => {
    const tempRoot = createEntrypointFixture({
      eagerImport: "caught-workspace-provider-import-alias",
    })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "@fixture/workspace-provider",
            environment: "absent-env",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "@fixture/workspace-provider",
            environment: "malformed-unrelated-env",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("reports an absent denied provider before a caught resolution failure", () => {
    const tempRoot = createEntrypointFixture({
      eagerImport: "caught-missing-provider-dependency",
    })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "missing-provider",
            environment: "absent-env",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "missing-provider",
            environment: "malformed-unrelated-env",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("reports an unavailable classified public specifier before resolution", () => {
    const tempRoot = createEntrypointFixture({
      eagerImport: "caught-missing-runtime-adapter",
    })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "@fixture/provider/runtime",
            environment: "absent-env",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "@fixture/provider/runtime",
            environment: "malformed-unrelated-env",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("aggregates denied providers across participating workspaces", () => {
    const tempRoot = createEntrypointFixture({
      eagerImport: "cross-workspace-provider-dependency",
    })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "cross-provider-sdk",
            environment: "absent-env",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "cross-provider-sdk",
            environment: "malformed-unrelated-env",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("sets the production environment while preserving provider env probes", () => {
    const tempRoot = createEntrypointFixture({
      eagerImport: "production-caught-provider-dependency",
    })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(2)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "provider-sdk",
            environment: "absent-env",
            mode: "production",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "provider-sdk",
            environment: "malformed-unrelated-env",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("sets the development environment for source probes", () => {
    const tempRoot = createEntrypointFixture({
      eagerImport: "development-caught-provider-dependency",
    })

    try {
      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([
        expect.objectContaining({
          code: "RUNTIME_FREE_DEPENDENCY_EDGE",
          dependency: "provider-sdk",
          environment: "development-env",
          mode: "source",
        }),
      ])
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("sets the test environment for source probes", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const sourceCore = path.join(tempRoot, "packages/contract/src/core.mjs")

    try {
      fs.writeFileSync(
        sourceCore,
        'if (process.env.NODE_ENV === "test") {\n  try { await import("provider-sdk") } catch {}\n}\nexport const contract = true\n'
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([
        expect.objectContaining({
          code: "RUNTIME_FREE_DEPENDENCY_EDGE",
          dependency: "provider-sdk",
          environment: "test-env",
          mode: "source",
        }),
      ])
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("resolves condition-specific runtime-free export targets", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          exports: {
            ".": {
              production: {
                node: "./dist/node-core.mjs",
                default: "./dist/core.mjs",
              },
              node: "./src/node-core.mjs",
              default: "./src/core.mjs",
            },
            "./runtime": {
              production: { default: "./dist/runtime.mjs" },
              default: "./src/runtime.mjs",
            },
            "./framework": {
              production: { default: "./dist/framework.mjs" },
              default: "./src/framework.mjs",
            },
          },
          name: "@fixture/contract",
          type: "module",
        })
      )
      fs.writeFileSync(
        path.join(packageDirectory, "src/node-core.mjs"),
        'try { await import("provider-sdk") } catch {}\nexport const contract = true\n'
      )
      fs.writeFileSync(
        path.join(packageDirectory, "dist/node-core.mjs"),
        'try { await import("provider-sdk") } catch {}\nexport const contract = true\n'
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "provider-sdk",
            environment: "absent-env",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "provider-sdk",
            environment: "malformed-unrelated-env",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("resolves array-form runtime-free export targets", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          exports: {
            ".": [
              { browser: "./src/browser-only.mjs" },
              {
                production: [
                  { browser: "./dist/browser-only.mjs" },
                  { default: "./dist/core.mjs" },
                ],
                default: [{ browser: "./src/browser-only.mjs" }, "./src/core.mjs"],
              },
            ],
            "./runtime": {
              production: { default: "./dist/runtime.mjs" },
              default: "./src/runtime.mjs",
            },
            "./framework": {
              production: { default: "./dist/framework.mjs" },
              default: "./src/framework.mjs",
            },
          },
          name: "@fixture/contract",
          type: "module",
        })
      )
      fs.writeFileSync(
        path.join(packageDirectory, "src/browser-only.mjs"),
        "export const contract = true\n"
      )
      fs.writeFileSync(
        path.join(packageDirectory, "dist/browser-only.mjs"),
        "export const contract = true\n"
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(12)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("skips invalid outside-package and dot-segment export-array targets", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            ".": [
              "../outside-package.mjs",
              "./missing/../normalized-missing.mjs",
              {
                production: "./dist/core.mjs",
                default: "./src/core.mjs",
              },
            ],
          },
        })
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("rejects targets shared by runtime-free and runtime roles", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageJsonPath = path.join(tempRoot, "packages/contract/package.json")

    try {
      const packageJson: unknown = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"))

      if (
        typeof packageJson !== "object" ||
        packageJson === null ||
        !("exports" in packageJson) ||
        typeof packageJson.exports !== "object" ||
        packageJson.exports === null ||
        !("." in packageJson.exports)
      ) {
        throw new Error("Fixture package exports are missing.")
      }

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./runtime": packageJson.exports["."],
          },
        })
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(0)
      expect(report.failures).toEqual([
        expect.objectContaining({
          code: "PUBLIC_ENTRYPOINT_TARGET_ROLE_CONFLICT",
          dependency: "packages/contract/src/core.mjs",
          entrypoint: ".",
          mode: "source",
          package: "@fixture/contract",
          workspace: "packages/contract",
        }),
        expect.objectContaining({
          code: "PUBLIC_ENTRYPOINT_TARGET_ROLE_CONFLICT",
          dependency: "packages/contract/dist/core.mjs",
          entrypoint: ".",
          mode: "production",
          package: "@fixture/contract",
          workspace: "packages/contract",
        }),
      ])
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it.each([
    {
      eagerImport: "local-framework" as const,
      productionDependency: "dist/framework.mjs",
      sourceDependency: "src/framework.mjs",
    },
    {
      eagerImport: "cross-workspace-runtime-adapter" as const,
      productionDependency: "../provider/dist/runtime.mjs",
      sourceDependency: "../provider/src/runtime.mjs",
    },
  ])(
    "rejects a classified $eagerImport target",
    ({ eagerImport, productionDependency, sourceDependency }) => {
      const tempRoot = createEntrypointFixture({ eagerImport })

      try {
        const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

        expect(report.failures).toHaveLength(6)
        expect(report.failures).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              code: "RUNTIME_FREE_DEPENDENCY_EDGE",
              dependency: sourceDependency,
              entrypoint: ".",
              mode: "source",
              package: "@fixture/contract",
            }),
            expect.objectContaining({
              code: "RUNTIME_FREE_DEPENDENCY_EDGE",
              dependency: productionDependency,
              entrypoint: ".",
              mode: "production",
              package: "@fixture/contract",
            }),
          ])
        )
      } finally {
        fs.rmSync(tempRoot, { force: true, recursive: true })
      }
    }
  )

  it("rejects modules inside a classified runtime-adapter graph", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import "./runtime-internal.mjs"\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.mjs"),
          "export const internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/runtime-internal.mjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/runtime-internal.mjs",
            mode: "production",
          }),
        ])
      )

      const classificationPath = path.join(tempRoot, "repository.classification.json")
      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const exception = {
        dependency: "runtime-graph",
        entrypoint: ".",
        issue: "HAR-223",
        reason: "The fixture intentionally proves an issue-linked existing graph overlap.",
      }
      const exceptedClassification = classificationSource.replace(
        '"runtimeFree":["."]',
        `"exceptions":[${JSON.stringify(exception)}],"runtimeFree":["."]`
      )

      expect(exceptedClassification).not.toBe(classificationSource)
      fs.writeFileSync(classificationPath, exceptedClassification)

      const exceptedReport = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(exceptedReport.failures).toEqual([])
      expect(exceptedReport.exceptions).toContainEqual(
        expect.objectContaining({
          dependency: "runtime-graph",
          entrypoint: ".",
          issue: "HAR-223",
        })
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("scopes runtime-graph exceptions to the declaring workspace graph", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const contractDirectory = path.join(tempRoot, "packages/contract")
    const providerDirectory = path.join(tempRoot, "packages/provider")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(contractDirectory, mode, "core.mjs"),
          `import "../../provider/${mode}/runtime-internal.mjs"\nexport const contract = true\n`
        )
        fs.writeFileSync(
          path.join(providerDirectory, mode, "runtime.mjs"),
          'import "./runtime-internal.mjs"\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(providerDirectory, mode, "runtime-internal.mjs"),
          "export const internal = true\n"
        )
      }

      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const exception = {
        dependency: "runtime-graph",
        entrypoint: ".",
        issue: "HAR-223",
        reason: "The fixture permits only overlap with its own workspace runtime graph.",
      }
      const exceptedClassification = classificationSource.replace(
        '"runtimeFree":["."]',
        `"exceptions":[${JSON.stringify(exception)}],"runtimeFree":["."]`
      )

      expect(exceptedClassification).not.toBe(classificationSource)
      fs.writeFileSync(classificationPath, exceptedClassification)

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "../provider/src/runtime-internal.mjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "../provider/dist/runtime-internal.mjs",
            mode: "production",
          }),
        ])
      )
      expect(report.exceptions).toContainEqual(expect.objectContaining(exception))
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("rejects runtime-free targets inside a classified runtime-adapter graph", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const packageJsonSource = fs.readFileSync(packageJsonPath, "utf8")
      const extendedPackageJson = packageJsonSource.replace(
        '"./runtime":',
        '"./shared":{"production":{"default":"./dist/shared.mjs"},"default":"./src/shared.mjs"},"./runtime":'
      )
      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const extendedClassification = classificationSource.replace(
        '"runtimeFree":["."]',
        '"runtimeFree":[".","./shared"]'
      )

      expect(extendedPackageJson).not.toBe(packageJsonSource)
      expect(extendedClassification).not.toBe(classificationSource)
      fs.writeFileSync(packageJsonPath, extendedPackageJson)
      fs.writeFileSync(classificationPath, extendedClassification)

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'export * from "./shared.mjs"\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "shared.mjs"),
          "export const shared = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/shared.mjs",
            entrypoint: "./shared",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/shared.mjs",
            entrypoint: "./shared",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("expands wildcard runtime-adapter exports before walking their graphs", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const packageJsonSource = fs.readFileSync(packageJsonPath, "utf8")
      const wildcardPackageJson = packageJsonSource.replace(
        '"./runtime":{"production":{"default":"./dist/runtime.mjs"},"default":"./src/runtime.mjs"}',
        '"./runtime/*":{"production":{"default":"./dist/runtime/*.mjs"},"default":"./src/runtime/*.mjs"}'
      )
      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const wildcardClassification = classificationSource.replace(
        '"runtimeAdapters":["./runtime"]',
        '"runtimeAdapters":["./runtime/*"]'
      )

      expect(wildcardPackageJson).not.toBe(packageJsonSource)
      expect(wildcardClassification).not.toBe(classificationSource)
      fs.writeFileSync(packageJsonPath, wildcardPackageJson)
      fs.writeFileSync(classificationPath, wildcardClassification)

      for (const mode of ["src", "dist"]) {
        fs.mkdirSync(path.join(packageDirectory, mode, "runtime"), { recursive: true })
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime/item.mjs"),
          'import "../runtime-internal.mjs"\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.mjs"),
          "export const internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/runtime-internal.mjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/runtime-internal.mjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("canonicalizes URL suffixes before expanding wildcard targets", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)
      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const wildcardClassification = classificationSource
        .replace('"runtimeFree":["."]', '"runtimeFree":[".","./features/*"]')
        .replace('"runtimeAdapters":["./runtime"]', '"runtimeAdapters":["./runtime/*"]')

      expect(wildcardClassification).not.toBe(classificationSource)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./features/*": {
              production: { default: "./dist/features/*.mjs?runtime#production" },
              default: "./src/features/*.mjs?runtime#source",
            },
            "./runtime": undefined,
            "./runtime/*": {
              production: { default: "./dist/runtime/*.mjs?adapter#production" },
              default: "./src/runtime/*.mjs?adapter#source",
            },
          },
        })
      )
      fs.writeFileSync(classificationPath, wildcardClassification)

      for (const mode of ["src", "dist"]) {
        fs.mkdirSync(path.join(packageDirectory, mode, "features"), { recursive: true })
        fs.mkdirSync(path.join(packageDirectory, mode, "runtime"), { recursive: true })
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "features/unsafe.mjs"),
          'import "provider-sdk"\nexport const unsafe = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime/item.mjs"),
          'import "../runtime-internal.mjs"\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.mjs"),
          "export const internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(12)
      expect(report.failures).toHaveLength(12)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            dependency: "src/runtime-internal.mjs",
            entrypoint: ".",
            mode: "source",
          }),
          expect.objectContaining({
            dependency: "dist/runtime-internal.mjs",
            entrypoint: ".",
            mode: "production",
          }),
          expect.objectContaining({
            dependency: "provider-sdk",
            entrypoint: "./features/unsafe",
            mode: "source",
          }),
          expect.objectContaining({
            dependency: "provider-sdk",
            entrypoint: "./features/unsafe",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("expands wildcard runtime-free exports into concrete cold-import probes", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const packageJsonSource = fs.readFileSync(packageJsonPath, "utf8")
      const wildcardPackageJson = packageJsonSource.replace(
        '"./runtime":',
        '"./core/*":{"production":{"default":"./dist/core/*.mjs"},"default":"./src/core/*.mjs"},"./runtime":'
      )
      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const wildcardClassification = classificationSource.replace(
        '"runtimeFree":["."]',
        '"runtimeFree":[".","./core/*"]'
      )

      expect(wildcardPackageJson).not.toBe(packageJsonSource)
      expect(wildcardClassification).not.toBe(classificationSource)
      fs.writeFileSync(packageJsonPath, wildcardPackageJson)
      fs.writeFileSync(classificationPath, wildcardClassification)

      for (const mode of ["src", "dist"]) {
        fs.mkdirSync(path.join(packageDirectory, mode, "core"), { recursive: true })
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core/unsafe.mjs"),
          'import "provider-sdk"\nexport const unsafe = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(12)
      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "provider-sdk",
            entrypoint: "./core/unsafe",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "provider-sdk",
            entrypoint: "./core/unsafe",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("expands files exposed only by a non-default conditional wildcard target", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)
      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const wildcardClassification = classificationSource.replace(
        '"runtimeFree":["."]',
        '"runtimeFree":[".","./features/*"]'
      )

      expect(wildcardClassification).not.toBe(classificationSource)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./features/*": {
              browser: {
                production: "./dist/browser/*.mjs",
                default: "./src/browser/*.mjs",
              },
              production: "./dist/default/*.mjs",
              default: "./src/default/*.mjs",
            },
          },
        })
      )
      fs.writeFileSync(classificationPath, wildcardClassification)

      for (const mode of ["src", "dist"]) {
        fs.mkdirSync(path.join(packageDirectory, mode, "browser"), { recursive: true })
        fs.mkdirSync(path.join(packageDirectory, mode, "default"), { recursive: true })
        fs.writeFileSync(
          path.join(packageDirectory, mode, "browser/safe.mjs"),
          "export const safe = true\n"
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "browser/unsafe.mjs"),
          'import "provider-sdk"\nexport const unsafe = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "default/safe.mjs"),
          "export const safe = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            condition: "browser",
            dependency: "provider-sdk",
            entrypoint: "./features/unsafe",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            condition: "browser",
            dependency: "provider-sdk",
            entrypoint: "./features/unsafe",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("excludes null-blocked wildcard subpaths from public role checks and probes", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const packageJsonSource = fs.readFileSync(packageJsonPath, "utf8")
      const wildcardPackageJson = packageJsonSource.replace(
        '"./runtime":',
        '"./features/*":{"production":{"default":"./dist/features/*.mjs"},"default":"./src/features/*.mjs"},"./features/private/*":null,"./runtime":'
      )
      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const wildcardClassification = classificationSource.replace(
        '"runtimeFree":["."]',
        '"runtimeFree":[".","./features/*"]'
      )

      expect(wildcardPackageJson).not.toBe(packageJsonSource)
      expect(wildcardClassification).not.toBe(classificationSource)
      fs.writeFileSync(packageJsonPath, wildcardPackageJson)
      fs.writeFileSync(classificationPath, wildcardClassification)

      for (const mode of ["src", "dist"]) {
        fs.mkdirSync(path.join(packageDirectory, mode, "features/private"), { recursive: true })
        fs.writeFileSync(
          path.join(packageDirectory, mode, "features/public.mjs"),
          "export const feature = true\n"
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "features/private/secret.mjs"),
          'import "provider-sdk"\nexport const secret = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(12)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("excludes recursively null-only exact overrides from wildcard expansion", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)
      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const wildcardClassification = classificationSource.replace(
        '"runtimeFree":["."]',
        '"runtimeFree":[".","./features/*"]'
      )

      expect(wildcardClassification).not.toBe(classificationSource)
      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./features/*": {
              production: { default: "./dist/features/*.mjs" },
              default: "./src/features/*.mjs",
            },
            "./features/private": { node: null, default: [null, { browser: null }] },
          },
        })
      )
      fs.writeFileSync(classificationPath, wildcardClassification)

      for (const mode of ["src", "dist"]) {
        fs.mkdirSync(path.join(packageDirectory, mode, "features"), { recursive: true })
        fs.writeFileSync(
          path.join(packageDirectory, mode, "features/public.mjs"),
          "export const feature = true\n"
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "features/private.mjs"),
          'import "provider-sdk"\nexport const secret = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(12)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("excludes recursively null-only exports from public role checks", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./private": {
              node: null,
              default: [null, { browser: null }],
            },
          },
        })
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("stops conditional export resolution at an active null target", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./private": { node: null, default: "./src/private.mjs" },
          },
        })
      )
      fs.writeFileSync(
        path.join(packageDirectory, "src/private.mjs"),
        'import "provider-sdk"\nexport const privateValue = true\n'
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it.each([
    {
      loader: "block-comment-bearing static import",
      runtimeSource:
        'import { internal } from /* runtime edge */ "./runtime-internal.mjs"\nexport const runtime = true\n',
    },
    {
      loader: "line-comment-bearing static import",
      runtimeSource:
        'import { internal } from // Runtime edge.\n  "./runtime-internal.mjs"\nexport const runtime = true\n',
    },
    {
      loader: "comment-bearing star re-export",
      runtimeSource:
        'export /* runtime graph */ * /* internal edge */ from /* target */ "./runtime-internal.mjs"\n',
    },
    {
      loader: "line-comment-bearing named re-export",
      runtimeSource:
        'export // Runtime graph.\n  { internal } // Internal edge.\n  from // Target.\n  "./runtime-internal.mjs"\n',
    },
    {
      loader: "comment-bearing side-effect import",
      runtimeSource:
        'import /* runtime-only edge */ "./runtime-internal.mjs"\nexport const runtime = true\n',
    },
    {
      loader: "line-comment-bearing side-effect import",
      runtimeSource:
        'import // Runtime-only edge.\n  "./runtime-internal.mjs"\nexport const runtime = true\n',
    },
    {
      loader: "comment-bearing dynamic import",
      runtimeSource:
        'await import(/* webpackChunkName: "runtime" */ "./runtime-internal.mjs")\nexport const runtime = true\n',
    },
    {
      loader: "line-comment-bearing dynamic import",
      runtimeSource:
        'await import(\n  // Runtime-only edge.\n  "./runtime-internal.mjs"\n)\nexport const runtime = true\n',
    },
    {
      loader: "block comment before dynamic-import parentheses",
      runtimeSource:
        'await import /* runtime-only edge */ ("./runtime-internal.mjs")\nexport const runtime = true\n',
    },
    {
      loader: "line comment before require parentheses",
      runtimeSource:
        'require // Runtime-only edge.\n  ("./runtime-internal.mjs")\nexport const runtime = true\n',
    },
    {
      loader: "comment trivia inside require parentheses",
      runtimeSource:
        'require(/* runtime edge */ "./runtime-internal.mjs" /* runtime target */)\nexport const runtime = true\n',
    },
    {
      loader: "option-bearing dynamic import",
      runtimeSource:
        'await import("./runtime-internal.mjs", { with: {} })\nexport const runtime = true\n',
    },
    {
      loader: "trailing-comment dynamic import",
      runtimeSource:
        'await import("./runtime-internal.mjs" /* runtime child */)\nexport const runtime = true\n',
    },
    {
      loader: "template-literal dynamic import",
      runtimeSource: "await import(`./runtime-internal.mjs`)\nexport const runtime = true\n",
    },
    {
      loader: "template-literal require",
      runtimeSource: "require(`./runtime-internal.mjs`)\nexport const runtime = true\n",
    },
    {
      loader: "URL-suffixed static import",
      runtimeSource:
        'import "./runtime-internal.mjs?adapter#classified"\nexport const runtime = true\n',
    },
    {
      loader: "escaped static import",
      runtimeSource: 'import "./runtime-intern\\u0061l.mjs"\nexport const runtime = true\n',
    },
    {
      loader: "CommonJS module.require",
      runtimeSource: 'module.require("./runtime-internal.mjs")\nexports.runtime = true\n',
    },
    {
      loader: "computed CommonJS module require",
      runtimeSource: 'module["require"]("./runtime-internal.mjs")\nexports.runtime = true\n',
    },
  ])("rejects static $loader edges in a runtime graph", ({ runtimeSource }) => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(path.join(packageDirectory, mode, "runtime.mjs"), runtimeSource)
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.mjs"),
          "export const internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/runtime-internal.mjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/runtime-internal.mjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("resolves URL-bearing export targets before walking runtime graphs", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)
      const runtimeExport = packageJson.exports["./runtime"]

      if (!isUnknownRecord(runtimeExport)) {
        throw new Error("The fixture runtime export must be a conditional object.")
      }

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./runtime": {
              ...runtimeExport,
              production: "./dist/runtime.mjs?adapter#classified",
              default: "./src/runtime.mjs?adapter#classified",
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import "./runtime-internal.mjs"\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.mjs"),
          "export const internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            dependency: "src/runtime-internal.mjs",
            mode: "source",
          }),
          expect.objectContaining({
            dependency: "dist/runtime-internal.mjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("skips invalid adapter array targets before selecting graph roots", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")
    const sharedTarget = path.join(tempRoot, "packages/shared.mjs")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)
      const runtimeExport = packageJson.exports["./runtime"]

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./runtime": ["../shared.mjs", runtimeExport],
          },
        })
      )
      fs.writeFileSync(sharedTarget, "export const shared = true\n")

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "../../shared.mjs"\nexport const contract = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it.each([
    {
      format: "absolute filesystem paths",
      toSpecifier: (target: string) => target,
    },
    {
      format: "file URLs",
      toSpecifier: (target: string) => `${pathToFileURL(target).href}?edge#classified`,
    },
  ])("follows $format inside classified runtime graphs", ({ toSpecifier }) => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        const internalTarget = path.join(packageDirectory, mode, "runtime-internal.mjs")

        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          `import ${JSON.stringify(toSpecifier(internalTarget))}\nexport const runtime = true\n`
        )
        fs.writeFileSync(internalTarget, "export const internal = true\n")
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            dependency: "src/runtime-internal.mjs",
            mode: "source",
          }),
          expect.objectContaining({
            dependency: "dist/runtime-internal.mjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it.each([
    {
      loader: "bare require parameter",
      runtimeSource: 'export const load = (require) => require("./runtime-internal.mjs")\n',
    },
    {
      loader: "module.require parameter",
      runtimeSource: 'export const load = (module) => module.require("./runtime-internal.mjs")\n',
    },
    {
      loader: "createRequire alias parameter",
      runtimeSource:
        'import { createRequire } from "node:module"\nconst load = createRequire(import.meta.url)\nexport const invoke = (load) => load("./runtime-internal.mjs")\n',
    },
    {
      loader: "createRequire factory parameter",
      runtimeSource:
        'import { createRequire } from "node:module"\nexport const invoke = (createRequire) => {\n  const load = createRequire(import.meta.url)\n  return load("./runtime-internal.mjs")\n}\n',
    },
    {
      loader: "createRequire factory-object parameter",
      runtimeSource:
        'import module from "node:module"\nexport const invoke = (module) => {\n  const load = module.createRequire(import.meta.url)\n  return load("./runtime-internal.mjs")\n}\n',
    },
    {
      loader: "nested function-scoped var require",
      runtimeSource:
        'export function invoke(flag) {\n  if (flag) {\n    var require = () => undefined\n  }\n  return require("./runtime-internal.mjs")\n}\n',
    },
    {
      loader: "nested module-scoped var require",
      runtimeSource:
        'if (false) {\n  var require = () => undefined\n}\nrequire("./runtime-internal.mjs")\nexport const runtime = true\n',
    },
    {
      loader: "switch-case lexical require",
      runtimeSource:
        'export function invoke(mode) {\n  switch (mode) {\n    case "local":\n      const require = () => undefined\n      return require("./runtime-internal.mjs")\n    default:\n      return undefined\n  }\n}\n',
    },
  ])("ignores calls through a shadowed $loader", ({ runtimeSource }) => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(path.join(packageDirectory, mode, "runtime.mjs"), runtimeSource)
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.mjs"),
          "export const internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("does not treat an erased type-only import as a CommonJS loader shadow", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./runtime": {
              production: { default: "./dist/runtime.cts" },
              default: "./src/runtime.cts",
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.cjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.cts"),
          'import { type Loader as require } from "./types.js"\nrequire("./runtime-internal.cjs")\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "types.ts"),
          "export type Loader = (specifier: string) => unknown\n"
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.cjs"),
          "exports.internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            dependency: "src/runtime-internal.cjs",
            mode: "source",
          }),
          expect.objectContaining({
            dependency: "dist/runtime-internal.cjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it.each([
    {
      importForm: "named imports",
      runtimeSource:
        'import { createRequire } from "node:module"\nconst load = createRequire(import.meta.url)\nload("./runtime-internal.cjs")\nexport const runtime = true\n',
    },
    {
      importForm: "default imports",
      runtimeSource:
        'import module from "node:module"\nconst load = module.createRequire(import.meta.url)\nload("./runtime-internal.cjs")\nexport const runtime = true\n',
    },
    {
      importForm: "computed default imports",
      runtimeSource:
        'import module from "node:module"\nconst load = module["createRequire"](import.meta.url)\nload("./runtime-internal.cjs")\nexport const runtime = true\n',
    },
    {
      importForm: "CommonJS destructured bindings",
      runtimeSource:
        'const { createRequire } = require("node:module")\nconst load = createRequire(import.meta.url)\nload("./runtime-internal.cjs")\nexports.runtime = true\n',
    },
    {
      importForm: "CommonJS object bindings",
      runtimeSource:
        'const moduleApi = require("node:module")\nconst load = moduleApi.createRequire(import.meta.url)\nload("./runtime-internal.cjs")\nexports.runtime = true\n',
    },
    {
      importForm: "named imports with call trivia",
      runtimeSource:
        'import { createRequire } from "node:module"\nconst load = createRequire(import.meta.url)\nload(/* runtime edge */ `./runtime-internal.cjs` /* runtime target */)\nexport const runtime = true\n',
    },
    {
      importForm: "loop-initializer aliases",
      runtimeSource:
        'import { createRequire } from "node:module"\nfor (let load = createRequire(import.meta.url), once = 0; once < 1; once += 1) {\n  load("./runtime-internal.cjs")\n}\nexport const runtime = true\n',
    },
    {
      importForm: "post-declaration assignments",
      runtimeSource:
        'import { createRequire } from "node:module"\nlet load\nload = createRequire(import.meta.url)\nload("./runtime-internal.cjs")\nexport const runtime = true\n',
    },
    {
      importForm: "copied loader declarations",
      runtimeSource:
        'import { createRequire } from "node:module"\nconst load = createRequire(import.meta.url)\nconst forwardedLoad = load\nforwardedLoad("./runtime-internal.cjs")\nexport const runtime = true\n',
    },
    {
      importForm: "copied loader assignments",
      runtimeSource:
        'import { createRequire } from "node:module"\nconst load = createRequire(import.meta.url)\nlet forwardedLoad\nforwardedLoad = load\nforwardedLoad("./runtime-internal.cjs")\nexport const runtime = true\n',
    },
    {
      importForm: "pre-assignment closure captures",
      runtimeSource:
        'import { createRequire } from "node:module"\nlet load\nconst invoke = () => load("./runtime-internal.cjs")\nload = createRequire(import.meta.url)\ninvoke()\nexport const runtime = true\n',
    },
    {
      importForm: "pre-assignment function captures",
      runtimeSource:
        'import { createRequire } from "node:module"\nlet load\nfunction invoke() { return load("./runtime-internal.cjs") }\nload = createRequire(import.meta.url)\ninvoke()\nexport const runtime = true\n',
    },
    {
      importForm: "pre-assignment closure call invocations",
      runtimeSource:
        'import { createRequire } from "node:module"\nlet load\nconst invoke = () => load("./runtime-internal.cjs")\nload = createRequire(import.meta.url)\ninvoke.call(undefined)\nexport const runtime = true\n',
    },
    {
      importForm: "pre-assignment closure apply invocations",
      runtimeSource:
        'import { createRequire } from "node:module"\nlet load\nconst invoke = () => load("./runtime-internal.cjs")\nload = createRequire(import.meta.url)\ninvoke.apply(undefined, [])\nexport const runtime = true\n',
    },
  ])(
    "follows createRequire aliases from $importForm inside a classified runtime-adapter graph",
    ({ runtimeSource }) => {
      const tempRoot = createEntrypointFixture({ eagerImport: "none" })
      const packageDirectory = path.join(tempRoot, "packages/contract")

      try {
        for (const mode of ["src", "dist"]) {
          fs.writeFileSync(
            path.join(packageDirectory, mode, "core.mjs"),
            'import "./runtime-internal.cjs"\nexport const contract = true\n'
          )
          fs.writeFileSync(path.join(packageDirectory, mode, "runtime.mjs"), runtimeSource)
          fs.writeFileSync(
            path.join(packageDirectory, mode, "runtime-internal.cjs"),
            "exports.internal = true\n"
          )
        }

        const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

        expect(report.failures).toHaveLength(6)
        expect(report.failures).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              code: "RUNTIME_FREE_DEPENDENCY_EDGE",
              dependency: "src/runtime-internal.cjs",
              mode: "source",
            }),
            expect.objectContaining({
              code: "RUNTIME_FREE_DEPENDENCY_EDGE",
              dependency: "dist/runtime-internal.cjs",
              mode: "production",
            }),
          ])
        )
      } finally {
        fs.rmSync(tempRoot, { force: true, recursive: true })
      }
    }
  )

  it("limits assignment-created createRequire aliases to calls after assignment", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./shared.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import { createRequire } from "node:module"\nconst localLoader = () => undefined\nlet load = localLoader\nload("./shared.mjs")\nload = createRequire(import.meta.url)\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "shared.mjs"),
          "export const shared = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("limits captured createRequire aliases to invocations after assignment", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./shared.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import { createRequire } from "node:module"\nconst localLoader = () => undefined\nlet load = localLoader\nconst invoke = () => load("./shared.mjs")\ninvoke()\nload = createRequire(import.meta.url)\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "shared.mjs"),
          "export const shared = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("preserves createRequire aliases across conditional reassignments", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.cjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import { createRequire } from "node:module"\nconst localLoader = () => undefined\nlet load = createRequire(import.meta.url)\nif (process.env.LOCAL_LOADER === "1") {\n  load = localLoader\n}\nload("./runtime-internal.cjs")\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.cjs"),
          "exports.internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/runtime-internal.cjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/runtime-internal.cjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("closes createRequire aliases after unconditional reassignments", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./shared.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import { createRequire } from "node:module"\nconst localLoader = () => undefined\nlet load = createRequire(import.meta.url)\nload = localLoader\nload("./shared.mjs")\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "shared.mjs"),
          "export const shared = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("isolates loader assignments inside uncalled nested functions", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.cjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import { createRequire } from "node:module"\nconst localLoader = () => undefined\nlet load = createRequire(import.meta.url)\nfunction configureLocalLoader() {\n  load = localLoader\n}\nload("./runtime-internal.cjs")\nexport { configureLocalLoader }\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.cjs"),
          "exports.internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/runtime-internal.cjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/runtime-internal.cjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("closes loader ranges when nested reassignment functions are invoked", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./shared.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import { createRequire } from "node:module"\nconst localLoader = () => undefined\nlet load = createRequire(import.meta.url)\nfunction configureLocalLoader() {\n  load = localLoader\n}\nconfigureLocalLoader()\nload("./shared.mjs")\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "shared.mjs"),
          "export const shared = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("ignores loader activations inside uncalled wrapper functions", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./shared.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import { createRequire } from "node:module"\nconst localLoader = () => undefined\nlet load = localLoader\nfunction activateLoader() {\n  load = createRequire(import.meta.url)\n}\nfunction configureLater() {\n  activateLoader()\n}\nload("./shared.mjs")\nexport { configureLater }\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "shared.mjs"),
          "export const shared = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it.each([
    {
      configurator: "(function () {\n  load = createRequire(import.meta.url)\n})()",
      iifeKind: "function",
    },
    {
      configurator: "(() => {\n  load = createRequire(import.meta.url)\n})()",
      iifeKind: "arrow",
    },
    {
      configurator: ";(function () {\n  load = createRequire(import.meta.url)\n}).call(undefined)",
      iifeKind: "function.call",
    },
    {
      configurator: ";(() => {\n  load = createRequire(import.meta.url)\n}).apply(undefined, [])",
      iifeKind: "arrow.apply",
    },
    {
      configurator:
        ';(function () {\n  load = createRequire(import.meta.url)\n})["call"](undefined)',
      iifeKind: "computed function.call",
    },
    {
      configurator:
        ";(() => {\n  load = createRequire(import.meta.url)\n})[`apply`](undefined, [])",
      iifeKind: "computed arrow.apply",
    },
  ])("follows loader activation inside an anonymous $iifeKind IIFE", ({ configurator }) => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.cjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          `import { createRequire } from "node:module"\nlet load\n${configurator}\nload("./runtime-internal.cjs")\nexport const runtime = true\n`
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.cjs"),
          "exports.internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/runtime-internal.cjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/runtime-internal.cjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it.each([
    {
      aliasKind: "declaration-created",
      aliases:
        "const startLoader = activateLoader\nconst runLoaderSetup = startLoader\nrunLoaderSetup()",
    },
    {
      aliasKind: "assignment-created",
      aliases:
        "let startLoader\nstartLoader = activateLoader\nconst runLoaderSetup = startLoader\nrunLoaderSetup()",
    },
  ])("follows $aliasKind aliases of nested loader configurators", ({ aliases }) => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.cjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          `import { createRequire } from "node:module"\nlet load\nfunction activateLoader() {\n  load = createRequire(import.meta.url)\n}\n${aliases}\nload("./runtime-internal.cjs")\nexport const runtime = true\n`
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.cjs"),
          "exports.internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/runtime-internal.cjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/runtime-internal.cjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("follows createRequire from TypeScript import-equals bindings", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./runtime": {
              production: { default: "./dist/runtime.cts" },
              default: "./src/runtime.cts",
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.cjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.cts"),
          'import moduleApi = require("node:module")\nconst load = moduleApi.createRequire(import.meta.url)\nload("./runtime-internal.cjs")\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.cjs"),
          "exports.internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            dependency: "src/runtime-internal.cjs",
            mode: "source",
          }),
          expect.objectContaining({
            dependency: "dist/runtime-internal.cjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it.each([
    {
      importForm: "named imports",
      runtimeSource:
        'import { createRequire } from "node:module"\ncreateRequire(import.meta.url)("./runtime-internal.cjs")\nexport const runtime = true\n',
    },
    {
      importForm: "namespace imports",
      runtimeSource:
        'import * as module from "node:module"\nmodule.createRequire(import.meta.url)("./runtime-internal.cjs")\nexport const runtime = true\n',
    },
    {
      importForm: "default imports",
      runtimeSource:
        'import module from "node:module"\nmodule.createRequire(import.meta.url)("./runtime-internal.cjs")\nexport const runtime = true\n',
    },
    {
      importForm: "computed namespace imports",
      runtimeSource:
        'import * as module from "node:module"\nmodule["createRequire"](import.meta.url)("./runtime-internal.cjs")\nexport const runtime = true\n',
    },
  ])(
    "follows inline createRequire calls from $importForm inside a classified runtime graph",
    ({ runtimeSource }) => {
      const tempRoot = createEntrypointFixture({ eagerImport: "none" })
      const packageDirectory = path.join(tempRoot, "packages/contract")

      try {
        for (const mode of ["src", "dist"]) {
          fs.writeFileSync(
            path.join(packageDirectory, mode, "core.mjs"),
            'import "./runtime-internal.cjs"\nexport const contract = true\n'
          )
          fs.writeFileSync(path.join(packageDirectory, mode, "runtime.mjs"), runtimeSource)
          fs.writeFileSync(
            path.join(packageDirectory, mode, "runtime-internal.cjs"),
            "exports.internal = true\n"
          )
        }

        const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

        expect(report.failures).toHaveLength(6)
        expect(report.failures).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              dependency: "src/runtime-internal.cjs",
              mode: "source",
            }),
            expect.objectContaining({
              dependency: "dist/runtime-internal.cjs",
              mode: "production",
            }),
          ])
        )
      } finally {
        fs.rmSync(tempRoot, { force: true, recursive: true })
      }
    }
  )

  it("rejects package-import aliases inside a classified runtime-adapter graph", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson: unknown = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"))

      if (
        typeof packageJson !== "object" ||
        packageJson === null ||
        !("imports" in packageJson) ||
        typeof packageJson.imports !== "object" ||
        packageJson.imports === null ||
        Array.isArray(packageJson.imports)
      ) {
        throw new Error("Fixture package imports are missing.")
      }

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          imports: {
            ...packageJson.imports,
            "#runtime-internal": {
              production: "./dist/runtime-internal.mjs",
              default: "./src/runtime-internal.mjs",
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "#runtime-internal"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import "#runtime-internal"\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.mjs"),
          "export const internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/runtime-internal.mjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/runtime-internal.mjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("skips null and invalid nested package-import array targets", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixtureRecord(packageJsonPath)
      const imports = isUnknownRecord(packageJson.imports) ? packageJson.imports : {}

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          imports: {
            ...imports,
            "#runtime-internal": [
              null,
              "../shared.mjs",
              {
                production: "./dist/runtime-internal.mjs",
                default: "./src/runtime-internal.mjs",
              },
            ],
          },
        })
      )
      fs.writeFileSync(path.join(tempRoot, "packages/shared.mjs"), "export const shared = true\n")

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-internal.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import "#runtime-internal"\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-internal.mjs"),
          "export const internal = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "src/runtime-internal.mjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "dist/runtime-internal.mjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("resolves wildcard workspace exports inside a classified runtime-adapter graph", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const contractDirectory = path.join(tempRoot, "packages/contract")
    const sharedDirectory = path.join(tempRoot, "packages/shared")

    try {
      const classificationPath = path.join(tempRoot, "repository.classification.json")
      const classification: unknown = JSON.parse(fs.readFileSync(classificationPath, "utf8"))

      if (
        typeof classification !== "object" ||
        classification === null ||
        !("workspaces" in classification) ||
        !Array.isArray(classification.workspaces)
      ) {
        throw new Error("Fixture workspace classification is missing.")
      }

      const workspaces = classification.workspaces as unknown[]

      fs.writeFileSync(
        classificationPath,
        JSON.stringify({
          ...classification,
          workspaces: [...workspaces, { workspace: "packages/shared" }],
        })
      )
      fs.mkdirSync(sharedDirectory, { recursive: true })
      fs.writeFileSync(
        path.join(sharedDirectory, "package.json"),
        JSON.stringify({
          exports: {
            "./*": {
              production: { default: "./dist/*.mjs" },
              default: "./src/*.mjs",
            },
          },
          name: "@fixture/shared",
          type: "module",
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.mkdirSync(path.join(sharedDirectory, mode), { recursive: true })
        fs.writeFileSync(
          path.join(contractDirectory, mode, "core.mjs"),
          'import "@fixture/shared/item"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(contractDirectory, mode, "runtime.mjs"),
          'import "@fixture/shared/item"\nexport const runtime = true\n'
        )
        fs.writeFileSync(path.join(sharedDirectory, mode, "item.mjs"), "export const item = true\n")
      }
      fs.symlinkSync(
        sharedDirectory,
        path.join(contractDirectory, "node_modules/@fixture/shared"),
        "dir"
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "../shared/src/item.mjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "../shared/dist/item.mjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("skips invalid nested workspace-export array targets", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const contractDirectory = path.join(tempRoot, "packages/contract")
    const sharedDirectory = path.join(tempRoot, "packages/shared")

    try {
      const classificationPath = path.join(tempRoot, "repository.classification.json")
      const classification = readFixtureClassification(classificationPath)

      fs.writeFileSync(
        classificationPath,
        JSON.stringify({
          ...classification,
          workspaces: [...classification.workspaces, { workspace: "packages/shared" }],
        })
      )
      fs.mkdirSync(sharedDirectory, { recursive: true })
      fs.writeFileSync(
        path.join(sharedDirectory, "package.json"),
        JSON.stringify({
          exports: {
            "./item": [
              "../outside-shared.mjs",
              {
                production: "./dist/item.mjs",
                default: "./src/item.mjs",
              },
            ],
          },
          name: "@fixture/shared",
          type: "module",
        })
      )
      fs.writeFileSync(
        path.join(tempRoot, "packages/outside-shared.mjs"),
        "export const shared = true\n"
      )

      for (const mode of ["src", "dist"]) {
        fs.mkdirSync(path.join(sharedDirectory, mode), { recursive: true })
        fs.writeFileSync(
          path.join(contractDirectory, mode, "core.mjs"),
          'import "../../outside-shared.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(contractDirectory, mode, "runtime.mjs"),
          'import "@fixture/shared/item"\nexport const runtime = true\n'
        )
        fs.writeFileSync(path.join(sharedDirectory, mode, "item.mjs"), "export const item = true\n")
      }
      fs.symlinkSync(
        sharedDirectory,
        path.join(contractDirectory, "node_modules/@fixture/shared"),
        "dir"
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("rejects every condition-specific classified runtime target", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const contractDirectory = path.join(tempRoot, "packages/contract")
    const providerDirectory = path.join(tempRoot, "packages/provider")

    try {
      fs.writeFileSync(
        path.join(providerDirectory, "package.json"),
        JSON.stringify({
          exports: {
            "./runtime": {
              production: {
                node: "./dist/node-runtime.mjs",
                default: "./dist/runtime.mjs",
              },
              node: "./src/node-runtime.mjs",
              default: "./src/runtime.mjs",
            },
          },
          name: "@fixture/provider",
          type: "module",
        })
      )
      fs.writeFileSync(
        path.join(contractDirectory, "src/core.mjs"),
        'import "#runtime"\nexport const contract = true\n'
      )
      fs.writeFileSync(
        path.join(contractDirectory, "dist/core.mjs"),
        'import "#runtime"\nexport const contract = true\n'
      )
      fs.writeFileSync(
        path.join(providerDirectory, "src/node-runtime.mjs"),
        "export const runtime = true\n"
      )
      fs.writeFileSync(
        path.join(providerDirectory, "dist/node-runtime.mjs"),
        "export const runtime = true\n"
      )
      fs.mkdirSync(path.join(contractDirectory, "node_modules/@fixture"), { recursive: true })
      fs.symlinkSync(
        providerDirectory,
        path.join(contractDirectory, "node_modules/@fixture/provider"),
        "dir"
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "../provider/src/node-runtime.mjs",
            mode: "source",
          }),
          expect.objectContaining({
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: "../provider/dist/node-runtime.mjs",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("discovers malformed keys through runtimeEnv contract aliases", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const exception = {
        dependency: "env",
        entrypoint: ".",
        issue: "HAR-171",
        reason: "The fixture allows the env edge so malformed values can exercise its contract.",
      }
      const exceptedClassification = classificationSource.replace(
        '"runtimeFree":["."]',
        `"exceptions":[${JSON.stringify(exception)}],"runtimeFree":["."]`
      )

      expect(exceptedClassification).not.toBe(classificationSource)
      fs.writeFileSync(classificationPath, exceptedClassification)

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./env.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "env.mjs"),
          'const runtimeEnv = process.env\nconst runtimeEnvStrict = { AI_MODE: runtimeEnv.AI_MODE }\nif (runtimeEnvStrict.AI_MODE) {\n  try { await import("provider-sdk") } catch {}\n}\nexport const env = runtimeEnvStrict\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(2)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            dependency: "provider-sdk",
            environment: "malformed-unrelated-env",
            mode: "source",
          }),
          expect.objectContaining({
            dependency: "provider-sdk",
            environment: "malformed-unrelated-env",
            mode: "production",
          }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("rejects directory-based env modules", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")

    try {
      for (const mode of ["src", "dist"]) {
        const envDirectory = path.join(packageDirectory, mode, "env")

        fs.mkdirSync(envDirectory)
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./env/index.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(path.join(envDirectory, "index.mjs"), "export const env = true\n")
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ dependency: "src/env/index.mjs", mode: "source" }),
          expect.objectContaining({ dependency: "dist/env/index.mjs", mode: "production" }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("probes user-defined export conditions", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            ".": {
              production: {
                browser: "./dist/browser-core.mjs",
                default: "./dist/core.mjs",
              },
              browser: "./src/browser-core.mjs",
              default: "./src/core.mjs",
            },
          },
        })
      )
      fs.writeFileSync(
        path.join(packageDirectory, "src/browser-core.mjs"),
        'try { await import("provider-sdk") } catch {}\nexport const contract = true\n'
      )
      fs.writeFileSync(
        path.join(packageDirectory, "dist/browser-core.mjs"),
        'try { await import("provider-sdk") } catch {}\nexport const contract = true\n'
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.probes).toBe(12)
      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ condition: "browser", mode: "source" }),
          expect.objectContaining({ condition: "browser", mode: "production" }),
        ])
      )
      expect(report.failures.every((failure) => failure.condition === "browser")).toBe(true)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("excludes declaration-only export targets from runtime graphs", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./runtime": {
              types: "./types/runtime.d.ts",
              production: { default: "./dist/runtime.mjs" },
              default: "./src/runtime.mjs",
            },
          },
        })
      )
      fs.mkdirSync(path.join(packageDirectory, "types"))
      fs.writeFileSync(
        path.join(packageDirectory, "types/runtime.d.ts"),
        'export type { Shared } from "../src/shared.mjs"\n'
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./shared.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "shared.mjs"),
          "export const shared = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("does not apply local filename heuristics to installed dependencies", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const dependencyDirectory = path.join(packageDirectory, "node_modules/innocent")

    try {
      fs.mkdirSync(dependencyDirectory)
      fs.writeFileSync(
        path.join(dependencyDirectory, "package.json"),
        JSON.stringify({ exports: "./server.mjs", name: "innocent", type: "module" })
      )
      fs.writeFileSync(path.join(dependencyDirectory, "server.mjs"), "export const value = true\n")

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "innocent"\nexport const contract = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it.each([
    {
      graphSource: '// await import("./shared.mjs")\nexport const runtime = true\n',
      syntax: "commented imports",
    },
    {
      graphSource: 'import { type Shared } from "./shared.mjs"\nexport const runtime = true\n',
      syntax: "specifier-level type-only imports",
    },
    {
      graphSource: 'export { type Shared } from "./shared.mjs"\n',
      syntax: "specifier-level type-only re-exports",
    },
  ])("ignores $syntax in runtime graph collection", ({ graphSource }) => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixturePackageJson(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          exports: {
            ...packageJson.exports,
            "./runtime": {
              production: { default: "./dist/runtime.ts" },
              default: "./src/runtime.ts",
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./shared.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(path.join(packageDirectory, mode, "runtime.ts"), graphSource)
        fs.writeFileSync(
          path.join(packageDirectory, mode, "shared.mjs"),
          "export const shared = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("uses Node wildcard precedence for package-import mappings", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")

    try {
      const packageJson = readFixtureRecord(packageJsonPath)

      fs.writeFileSync(
        packageJsonPath,
        JSON.stringify({
          ...packageJson,
          imports: {
            "#foo*baz": {
              production: "./dist/harmless-*.mjs",
              default: "./src/harmless-*.mjs",
            },
            "#foobar*": {
              production: "./dist/runtime-*.mjs",
              default: "./src/runtime-*.mjs",
            },
          },
        })
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "./runtime-baz.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime.mjs"),
          'import "#foobarbaz"\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "runtime-baz.mjs"),
          "export const internal = true\n"
        )
        fs.writeFileSync(
          path.join(packageDirectory, mode, "harmless-bar.mjs"),
          "export const harmless = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ dependency: "src/runtime-baz.mjs", mode: "source" }),
          expect.objectContaining({ dependency: "dist/runtime-baz.mjs", mode: "production" }),
        ])
      )
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("honors public-specifier exceptions after resolution", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const providerDirectory = path.join(tempRoot, "packages/provider")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const exception = {
        dependency: "@fixture/provider/runtime",
        entrypoint: ".",
        issue: "HAR-171",
        reason: "The fixture verifies an exception across public and resolved identities.",
      }
      const exceptedClassification = classificationSource.replace(
        '"runtimeFree":["."]',
        `"exceptions":[${JSON.stringify(exception)}],"runtimeFree":["."]`
      )

      expect(exceptedClassification).not.toBe(classificationSource)
      fs.writeFileSync(classificationPath, exceptedClassification)
      fs.symlinkSync(
        providerDirectory,
        path.join(packageDirectory, "node_modules/@fixture/provider"),
        "dir"
      )

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(packageDirectory, mode, "core.mjs"),
          'import "@fixture/provider/runtime"\nexport const contract = true\n'
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.exceptions).toContainEqual(expect.objectContaining(exception))
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it.each([
    { exportValue: "./src/core.mjs", form: "string" },
    {
      exportValue: {
        production: { default: "./dist/core.mjs" },
        default: "./src/core.mjs",
      },
      form: "conditional object",
    },
  ])("normalizes $form root export sugar", ({ exportValue }) => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const packageDirectory = path.join(tempRoot, "packages/contract")
    const packageJsonPath = path.join(packageDirectory, "package.json")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const packageJson = readFixtureRecord(packageJsonPath)
      const classification = readFixtureClassification(classificationPath)

      fs.writeFileSync(packageJsonPath, JSON.stringify({ ...packageJson, exports: exportValue }))
      fs.writeFileSync(
        classificationPath,
        JSON.stringify({
          ...classification,
          workspaces: classification.workspaces.map((workspace) =>
            workspace.workspace === "packages/contract"
              ? { ...workspace, publicEntrypoints: { runtimeFree: ["."] } }
              : workspace
          ),
        })
      )

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toEqual([])
      expect(report.probes).toBe(6)
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })

  it("preserves overlapping graph ownership when applying runtime-graph exceptions", () => {
    const tempRoot = createEntrypointFixture({ eagerImport: "none" })
    const contractDirectory = path.join(tempRoot, "packages/contract")
    const providerDirectory = path.join(tempRoot, "packages/provider")
    const classificationPath = path.join(tempRoot, "repository.classification.json")

    try {
      const classificationSource = fs.readFileSync(classificationPath, "utf8")
      const exception = {
        dependency: "runtime-graph",
        entrypoint: ".",
        issue: "HAR-223",
        reason: "The fixture permits only overlap with its own workspace runtime graph.",
      }
      const exceptedClassification = classificationSource.replace(
        '"runtimeFree":["."]',
        `"exceptions":[${JSON.stringify(exception)}],"runtimeFree":["."]`
      )

      expect(exceptedClassification).not.toBe(classificationSource)
      fs.writeFileSync(classificationPath, exceptedClassification)

      for (const mode of ["src", "dist"]) {
        fs.writeFileSync(
          path.join(contractDirectory, mode, "core.mjs"),
          'import "./shared.mjs"\nexport const contract = true\n'
        )
        fs.writeFileSync(
          path.join(contractDirectory, mode, "runtime.mjs"),
          'import "./shared.mjs"\nexport const runtime = true\n'
        )
        fs.writeFileSync(
          path.join(providerDirectory, mode, "runtime.mjs"),
          `import "../../contract/${mode}/shared.mjs"\nexport const runtime = true\n`
        )
        fs.writeFileSync(
          path.join(contractDirectory, mode, "shared.mjs"),
          "export const shared = true\n"
        )
      }

      const report = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(report.failures).toHaveLength(6)
      expect(report.failures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ dependency: "src/shared.mjs", mode: "source" }),
          expect.objectContaining({ dependency: "dist/shared.mjs", mode: "production" }),
        ])
      )

      const overlapException = {
        dependency: "runtime-graph-overlap",
        entrypoint: ".",
        issue: "HAR-223",
        reason: "The fixture explicitly tracks the cross-workspace graph overlap.",
      }
      const overlapClassification = exceptedClassification.replace(
        JSON.stringify(exception),
        `${JSON.stringify(exception)},${JSON.stringify(overlapException)}`
      )

      expect(overlapClassification).not.toBe(exceptedClassification)
      fs.writeFileSync(classificationPath, overlapClassification)

      const overlapReport = checkRuntimeFreeEntrypoints({ root: tempRoot })

      expect(overlapReport.failures).toEqual([])
      expect(overlapReport.exceptions).toContainEqual(expect.objectContaining(overlapException))
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })
})

function readFixtureRecord(file: string): Record<string, unknown> {
  const value: unknown = JSON.parse(fs.readFileSync(file, "utf8"))

  if (!isUnknownRecord(value)) {
    throw new Error(`${file} must contain a JSON object.`)
  }

  return value
}

function readFixturePackageJson(
  file: string
): Record<string, unknown> & { readonly exports: Record<string, unknown> } {
  const value = readFixtureRecord(file)
  const exportsValue = value.exports

  if (!isUnknownRecord(exportsValue)) {
    throw new Error(`${file} must contain an exports object.`)
  }

  return { ...value, exports: exportsValue }
}

function readFixtureClassification(
  file: string
): Record<string, unknown> & { readonly workspaces: ReadonlyArray<Record<string, unknown>> } {
  const value = readFixtureRecord(file)

  if (!Array.isArray(value.workspaces)) {
    throw new Error(`${file} must contain a workspaces array.`)
  }

  const workspaces = value.workspaces.map((workspace) => {
    if (!isUnknownRecord(workspace)) {
      throw new Error(`${file} contains an invalid workspace classification.`)
    }

    return workspace
  })

  return { ...value, workspaces }
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

type EagerImport =
  | "caught-missing-provider-dependency"
  | "caught-missing-runtime-adapter"
  | "caught-provider-dependency"
  | "caught-provider-import-alias"
  | "caught-workspace-provider-import-alias"
  | "cross-workspace-provider-dependency"
  | "cross-workspace-runtime-adapter"
  | "development-caught-provider-dependency"
  | "development-persistent-handle"
  | "development-sigterm-resistant-handle"
  | "development-signal-termination"
  | "local-framework"
  | "local-runtime-adapter"
  | "none"
  | "production-caught-provider-dependency"
  | "zero-exit-before-import-completion"

function createEntrypointFixture(input: { readonly eagerImport: EagerImport }): string {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "runtime-free-entrypoint-"))
  const packageDirectory = path.join(tempRoot, "packages/contract")
  const providerDirectory = path.join(tempRoot, "packages/provider")
  const workspaceProviderDirectory = path.join(tempRoot, "packages/workspace-provider")
  const imports = {
    "caught-missing-provider-dependency": {
      production: "missing-provider",
      source: "missing-provider",
    },
    "caught-missing-runtime-adapter": {
      production: "@fixture/provider/runtime",
      source: "@fixture/provider/runtime",
    },
    "caught-provider-dependency": {
      production: "provider-sdk",
      source: "provider-sdk",
    },
    "caught-provider-import-alias": {
      production: "#provider",
      source: "#provider",
    },
    "caught-workspace-provider-import-alias": {
      production: "#workspace-provider",
      source: "#workspace-provider",
    },
    "cross-workspace-provider-dependency": {
      production: "cross-provider-sdk",
      source: "cross-provider-sdk",
    },
    "cross-workspace-runtime-adapter": {
      production: "../../provider/dist/runtime.mjs",
      source: "../../provider/src/runtime.mjs",
    },
    "development-caught-provider-dependency": {
      production: "provider-sdk",
      source: "provider-sdk",
    },
    "development-persistent-handle": null,
    "development-sigterm-resistant-handle": null,
    "development-signal-termination": null,
    "local-framework": {
      production: "./framework.mjs",
      source: "./framework.mjs",
    },
    "local-runtime-adapter": {
      production: "./runtime.mjs",
      source: "./runtime.mjs",
    },
    none: null,
    "production-caught-provider-dependency": {
      production: "provider-sdk",
      source: "provider-sdk",
    },
    "zero-exit-before-import-completion": null,
  } satisfies Record<EagerImport, { readonly production: string; readonly source: string } | null>
  const selectedImport = imports[input.eagerImport]
  const catchesImport =
    input.eagerImport === "caught-missing-provider-dependency" ||
    input.eagerImport === "caught-missing-runtime-adapter" ||
    input.eagerImport === "caught-provider-dependency" ||
    input.eagerImport === "caught-provider-import-alias" ||
    input.eagerImport === "caught-workspace-provider-import-alias" ||
    input.eagerImport === "cross-workspace-provider-dependency" ||
    input.eagerImport === "development-caught-provider-dependency" ||
    input.eagerImport === "production-caught-provider-dependency"
  const developmentOnly = input.eagerImport === "development-caught-provider-dependency"
  const productionOnly = input.eagerImport === "production-caught-provider-dependency"
  const renderCaughtImport = (specifier: string) =>
    input.eagerImport === "caught-missing-runtime-adapter"
      ? `const adapterSpecifier = ${JSON.stringify(specifier)}\ntry { await import(adapterSpecifier) } catch {}\nexport const contract = true\n`
      : developmentOnly
        ? `if (process.env.NODE_ENV === "development") {\n  try { await import(${JSON.stringify(specifier)}) } catch {}\n}\nexport const contract = true\n`
        : productionOnly
          ? `if (process.env.NODE_ENV === "production") {\n  try { await import(${JSON.stringify(specifier)}) } catch {}\n}\nexport const contract = true\n`
          : `try { await import(${JSON.stringify(specifier)}) } catch {}\nexport const contract = true\n`
  const coreSource =
    input.eagerImport === "zero-exit-before-import-completion"
      ? "process.exit(0)\n"
      : input.eagerImport === "development-persistent-handle"
        ? 'if (process.env.NODE_ENV === "development") {\n  setInterval(() => {}, 1_000)\n}\nexport const contract = true\n'
        : input.eagerImport === "development-sigterm-resistant-handle"
          ? 'if (process.env.NODE_ENV === "development") {\n  process.on("SIGTERM", () => {})\n  setInterval(() => {}, 1_000)\n}\nexport const contract = true\n'
          : input.eagerImport === "development-signal-termination"
            ? 'if (process.env.NODE_ENV === "development") {\n  process.kill(process.pid, "SIGTERM")\n}\nexport const contract = true\n'
            : selectedImport === null
              ? "export const contract = true\n"
              : catchesImport
                ? renderCaughtImport(selectedImport.source)
                : `import ${JSON.stringify(selectedImport.source)}\nexport const contract = true\n`
  const coreProduction =
    input.eagerImport === "zero-exit-before-import-completion"
      ? "process.exit(0)\n"
      : selectedImport === null
        ? "export const contract = true\n"
        : catchesImport
          ? renderCaughtImport(selectedImport.production)
          : `import ${JSON.stringify(selectedImport.production)}\nexport const contract = true\n`

  fs.mkdirSync(path.join(packageDirectory, "src"), { recursive: true })
  fs.mkdirSync(path.join(packageDirectory, "dist"), { recursive: true })
  fs.mkdirSync(path.join(providerDirectory, "src"), { recursive: true })
  fs.mkdirSync(path.join(providerDirectory, "dist"), { recursive: true })
  fs.mkdirSync(workspaceProviderDirectory, { recursive: true })
  fs.mkdirSync(path.join(packageDirectory, "node_modules/provider-sdk"), { recursive: true })
  fs.writeFileSync(
    path.join(tempRoot, "repository.classification.json"),
    JSON.stringify({
      schemaVersion: 1,
      workspaces: [
        {
          publicEntrypoints: {
            providerDependencies: [
              "@fixture/workspace-provider",
              "missing-provider",
              "provider-sdk",
            ],
            runtimeAdapters: ["./runtime"],
            framework: ["./framework"],
            runtimeFree: ["."],
          },
          workspace: "packages/contract",
        },
        {
          publicEntrypoints: {
            providerDependencies: ["cross-provider-sdk"],
            runtimeAdapters: ["./runtime"],
            runtimeFree: [],
          },
          workspace: "packages/provider",
        },
        {
          workspace: "packages/workspace-provider",
        },
      ],
    })
  )
  fs.writeFileSync(
    path.join(packageDirectory, "package.json"),
    JSON.stringify({
      exports: {
        ".": {
          production: { default: "./dist/core.mjs" },
          default: "./src/core.mjs",
        },
        "./runtime": {
          production: { default: "./dist/runtime.mjs" },
          default: "./src/runtime.mjs",
        },
        "./framework": {
          production: { default: "./dist/framework.mjs" },
          default: "./src/framework.mjs",
        },
      },
      imports: {
        "#provider": "provider-sdk",
        "#runtime": "@fixture/provider/runtime",
        "#workspace-provider": "@fixture/workspace-provider/runtime",
      },
      name: "@fixture/contract",
      type: "module",
    })
  )
  fs.writeFileSync(
    path.join(providerDirectory, "package.json"),
    JSON.stringify({
      exports: {
        "./runtime": {
          production: { default: "./dist/runtime.mjs" },
          default: "./src/runtime.mjs",
        },
      },
      name: "@fixture/provider",
      type: "module",
    })
  )
  fs.writeFileSync(
    path.join(workspaceProviderDirectory, "package.json"),
    JSON.stringify({
      exports: { "./runtime": "./runtime.mjs" },
      name: "@fixture/workspace-provider",
      type: "module",
    })
  )
  fs.writeFileSync(
    path.join(packageDirectory, "node_modules/provider-sdk/package.json"),
    JSON.stringify({ exports: "./index.mjs", name: "provider-sdk", type: "module" })
  )
  fs.writeFileSync(
    path.join(packageDirectory, "node_modules/provider-sdk/index.mjs"),
    "export const provider = true\n"
  )
  fs.mkdirSync(path.join(packageDirectory, "node_modules/@fixture"), { recursive: true })
  fs.symlinkSync(
    workspaceProviderDirectory,
    path.join(packageDirectory, "node_modules/@fixture/workspace-provider"),
    "dir"
  )
  fs.writeFileSync(path.join(packageDirectory, "src/core.mjs"), coreSource)
  fs.writeFileSync(path.join(packageDirectory, "src/runtime.mjs"), "export const runtime = true\n")
  fs.writeFileSync(
    path.join(packageDirectory, "src/framework.mjs"),
    "export const framework = true\n"
  )
  fs.writeFileSync(path.join(packageDirectory, "dist/core.mjs"), coreProduction)
  fs.writeFileSync(path.join(packageDirectory, "dist/runtime.mjs"), "export const runtime = true\n")
  fs.writeFileSync(
    path.join(packageDirectory, "dist/framework.mjs"),
    "export const framework = true\n"
  )
  fs.writeFileSync(path.join(providerDirectory, "src/runtime.mjs"), "export const runtime = true\n")
  fs.writeFileSync(
    path.join(providerDirectory, "dist/runtime.mjs"),
    "export const runtime = true\n"
  )
  fs.writeFileSync(
    path.join(workspaceProviderDirectory, "runtime.mjs"),
    "export const runtime = true\n"
  )

  return tempRoot
}
