import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { describe, expect, it } from "vitest"

const authPackageDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const authTestingEntryUrl = pathToFileURL(
  resolve(authPackageDirectory, "src/testing/index.ts")
).href
const tsxLoader = resolve(authPackageDirectory, "node_modules/tsx/dist/loader.mjs")

describe("@repo/auth/testing import safety", () => {
  it("does not initialize database or Better Auth environment at static import time", () => {
    const childEnvironment = { ...process.env }
    const checkoutDirectory = mkdtempSync(join(tmpdir(), "auth-testing-import-"))
    delete childEnvironment.DATABASE_URL

    try {
      const resolvedEnvironmentDirectory = join(checkoutDirectory, ".harness/local")
      mkdirSync(resolvedEnvironmentDirectory, { recursive: true })
      writeFileSync(
        join(resolvedEnvironmentDirectory, "resolved.env"),
        [
          "DATABASE_URL=postgres://local:local@127.0.0.1:5433/auth_testing_import",
          "HARNESS_DATABASE_NAME=auth_testing_import",
          "",
        ].join("\n")
      )

      const result = spawnSync(
        process.execPath,
        [
          "--import",
          tsxLoader,
          "--eval",
          `
void import(${JSON.stringify(authTestingEntryUrl)}).then(
  (testing) => {
    if (
      typeof testing.createReferenceOrganizationScenarioForTesting === "function" &&
      typeof testing.createSignedBrowserSessionForTesting === "function"
    ) {
      process.stdout.write("auth-testing-import-ok\\n")
      return
    }

    process.stderr.write("auth-testing-import-failed\\n")
    process.exitCode = 1
  },
  () => {
    process.stderr.write("auth-testing-import-failed\\n")
    process.exitCode = 1
  }
)
`.trim(),
        ],
        {
          cwd: checkoutDirectory,
          encoding: "utf8",
          env: childEnvironment,
        }
      )

      expect(result.error).toBeUndefined()
      expect(result.status).toBe(0)
      expect(result.stdout).toBe("auth-testing-import-ok\n")
      expect(result.stderr).toBe("")
    } finally {
      rmSync(checkoutDirectory, {
        force: true,
        recursive: true,
      })
    }
  })
})
