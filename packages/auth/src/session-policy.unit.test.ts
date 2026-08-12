import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { describe, expect, it } from "vitest"

const authPackageDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const sessionPolicyEntryUrl = pathToFileURL(
  resolve(authPackageDirectory, "src/session-policy.ts")
).href
const tsxLoader = resolve(authPackageDirectory, "node_modules/tsx/dist/loader.mjs")

describe("@repo/auth/session-policy import boundary", () => {
  it("declares source and production exports for the runtime-free entry point", () => {
    const packageJson: unknown = JSON.parse(
      readFileSync(resolve(authPackageDirectory, "package.json"), "utf8")
    )
    const sessionPolicyExport =
      isUnknownRecord(packageJson) && isUnknownRecord(packageJson.exports)
        ? packageJson.exports["./session-policy"]
        : undefined

    expect(sessionPolicyExport).toEqual({
      production: {
        types: "./dist/src/session-policy.d.ts",
        default: "./dist/src/session-policy.js",
      },
      types: "./src/session-policy.ts",
      default: "./src/session-policy.ts",
    })
  })

  it("loads with auth, database, and email environment absent", () => {
    const childEnvironment = { ...process.env }
    const checkoutDirectory = mkdtempSync(join(tmpdir(), "auth-session-policy-import-"))

    for (const key of [
      "BETTER_AUTH_SECRET",
      "BETTER_AUTH_URL",
      "DATABASE_URL",
      "EMAIL_DELIVERY_MODE",
      "NEXT_PUBLIC_APP_URL",
      "RESEND_API_KEY",
    ]) {
      delete childEnvironment[key]
    }

    try {
      const result = spawnSync(
        process.execPath,
        [
          "--import",
          tsxLoader,
          "--eval",
          `
void import(${JSON.stringify(sessionPolicyEntryUrl)}).then(
  (policy) => {
    if (
      typeof policy.resolveSessionActorEffect === "function" &&
      new policy.SessionUnauthenticatedError().code === "AUTH_SESSION_UNAUTHENTICATED" &&
      new policy.SessionPermissionDeniedError().code === "AUTH_SESSION_PERMISSION_DENIED"
    ) {
      process.stdout.write("auth-session-policy-import-ok\\n")
      return
    }

    process.stderr.write("auth-session-policy-import-failed\\n")
    process.exitCode = 1
  },
  (error) => {
    process.stderr.write(String(error) + "\\n")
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
      expect(result.stdout).toBe("auth-session-policy-import-ok\n")
      expect(result.stderr).toBe("")
    } finally {
      rmSync(checkoutDirectory, {
        force: true,
        recursive: true,
      })
    }
  })
})

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
