import { spawnSync } from "node:child_process"
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, join } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))

describe("Dokploy Compose verification CLI", () => {
  it("emits a redacted JSON receipt and exits nonzero when Docker fails", () => {
    const fakeBinDirectory = mkdtempSync(join(tmpdir(), "dokploy-verifier-"))
    const fakeDockerPath = join(fakeBinDirectory, "docker")
    const sensitiveDiagnostic =
      "postgresql://operator:do-not-print-this@postgres.example.test:5432/staging"

    try {
      writeFileSync(
        fakeDockerPath,
        '#!/bin/sh\nprintf "%s\\n" "$DOKPLOY_VERIFY_TEST_DIAGNOSTIC" >&2\nexit 23\n'
      )
      chmodSync(fakeDockerPath, 0o755)

      const revision = spawnSync("git", ["rev-parse", "HEAD"], {
        cwd: repositoryRoot,
        encoding: "utf8",
      }).stdout.trim()
      // oxlint-disable-next-line node/no-process-env -- this subprocess test controls its process edge.
      const inheritedPath = process.env.PATH ?? ""
      const result = spawnSync(
        "pnpm",
        ["--dir", "packages/harness", "exec", "tsx", "../../scripts/verify-dokploy-compose.ts"],
        {
          cwd: repositoryRoot,
          encoding: "utf8",
          env: {
            // oxlint-disable-next-line node/no-process-env -- this subprocess test controls its process edge.
            ...process.env,
            DOKPLOY_VERIFY_TEST_DIAGNOSTIC: sensitiveDiagnostic,
            PATH: `${fakeBinDirectory}${delimiter}${inheritedPath}`,
          },
        }
      )

      expect(result.error).toBeUndefined()
      expect(result.status).toBe(1)
      expect(result.stderr).not.toContain(sensitiveDiagnostic)
      expect(result.stderr).not.toContain("Error:")
      expect(JSON.parse(result.stdout.trim())).toEqual({
        error: {
          code: "compose-verification-failed",
          message: "Dokploy Compose verification failed.",
        },
        revision,
        status: "failed",
      })
    } finally {
      rmSync(fakeBinDirectory, { force: true, recursive: true })
    }
  })
})
