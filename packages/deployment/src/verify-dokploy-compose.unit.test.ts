import { spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, join } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))

describe("Dokploy Compose verification CLI", () => {
  it("emits a redacted JSON receipt and exits nonzero when Docker fails", () => {
    const fakeBinDirectory = mkdtempSync(join(tmpdir(), "dokploy-verifier-"))
    const fakeDockerPath = join(fakeBinDirectory, "docker")
    const fakeGitPath = join(fakeBinDirectory, "git")
    const commandLogPath = join(fakeBinDirectory, "docker-commands.log")
    const sensitiveDiagnostic =
      "postgresql://operator:do-not-print-this@postgres.example.test:5432/staging"

    try {
      writeFileSync(
        fakeDockerPath,
        '#!/bin/sh\nprintf "%s\\n" "$*" >> "$DOKPLOY_VERIFY_TEST_COMMAND_LOG"\nprintf "%s\\n" "$DOKPLOY_VERIFY_TEST_DIAGNOSTIC" >&2\nexit 23\n'
      )
      chmodSync(fakeDockerPath, 0o755)

      const revision = spawnSync("git", ["rev-parse", "HEAD"], {
        cwd: repositoryRoot,
        encoding: "utf8",
      }).stdout.trim()
      writeFileSync(
        fakeGitPath,
        '#!/bin/sh\ncase "$1 $2" in\n  "rev-parse HEAD") printf "%s\\n" "$DOKPLOY_VERIFY_TEST_REVISION" ;;\n  "status --porcelain=v1") printf "%s" "$DOKPLOY_VERIFY_TEST_GIT_STATUS" ;;\n  *) exit 97 ;;\nesac\n'
      )
      chmodSync(fakeGitPath, 0o755)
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
            DOKPLOY_VERIFY_TEST_COMMAND_LOG: commandLogPath,
            DOKPLOY_VERIFY_TEST_DIAGNOSTIC: sensitiveDiagnostic,
            DOKPLOY_VERIFY_TEST_GIT_STATUS: "",
            DOKPLOY_VERIFY_TEST_REVISION: revision,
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

      const commands = readFileSync(commandLogPath, "utf8").trim().split("\n")
      const imageCleanupArguments = commands.at(-1)?.split(" ")

      expect(commands.at(-3)).toContain(" down --remove-orphans --timeout 5")
      expect(commands.at(-3)).not.toContain("-failure")
      expect(commands.at(-2)).toContain("-failure")
      expect(commands.at(-2)).toContain(" down --remove-orphans --timeout 5")
      expect(imageCleanupArguments?.slice(0, 3)).toEqual(["image", "rm", "--force"])
      expect(imageCleanupArguments?.slice(3)).toHaveLength(4)

      for (const name of ["migration", "api", "app", "web"]) {
        expect(imageCleanupArguments?.slice(3)).toEqual(
          expect.arrayContaining([expect.stringMatching(`^harness-template-${name}:${revision}-`)])
        )
      }
    } finally {
      rmSync(fakeBinDirectory, { force: true, recursive: true })
    }
  })

  it("rejects source drift before invoking Docker", () => {
    const fakeBinDirectory = mkdtempSync(join(tmpdir(), "dokploy-verifier-"))
    const fakeDockerPath = join(fakeBinDirectory, "docker")
    const fakeGitPath = join(fakeBinDirectory, "git")
    const commandLogPath = join(fakeBinDirectory, "docker-commands.log")
    const revision = spawnSync("git", ["rev-parse", "HEAD"], {
      cwd: repositoryRoot,
      encoding: "utf8",
    }).stdout.trim()

    try {
      writeFileSync(
        fakeDockerPath,
        '#!/bin/sh\nprintf "%s\\n" "$*" >> "$DOKPLOY_VERIFY_TEST_COMMAND_LOG"\nexit 23\n'
      )
      chmodSync(fakeDockerPath, 0o755)
      writeFileSync(
        fakeGitPath,
        '#!/bin/sh\ncase "$1 $2" in\n  "rev-parse HEAD") printf "%s\\n" "$DOKPLOY_VERIFY_TEST_REVISION" ;;\n  "status --porcelain=v1") printf "%s" "$DOKPLOY_VERIFY_TEST_GIT_STATUS" ;;\n  *) exit 97 ;;\nesac\n'
      )
      chmodSync(fakeGitPath, 0o755)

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
            DOKPLOY_VERIFY_TEST_COMMAND_LOG: commandLogPath,
            DOKPLOY_VERIFY_TEST_GIT_STATUS:
              " M scripts/verify-dokploy-compose.ts\n?? packages/deployment/src/new-source.ts\n",
            DOKPLOY_VERIFY_TEST_REVISION: revision,
            PATH: `${fakeBinDirectory}${delimiter}${inheritedPath}`,
          },
        }
      )

      expect(result.error).toBeUndefined()
      expect(result.status).toBe(1)
      expect(result.stderr).not.toContain("scripts/verify-dokploy-compose.ts")
      expect(result.stderr).not.toContain("new-source.ts")
      expect(JSON.parse(result.stdout.trim())).toEqual({
        error: {
          code: "compose-verification-failed",
          message: "Dokploy Compose verification failed.",
        },
        revision,
        status: "failed",
      })
      expect(existsSync(commandLogPath)).toBe(false)
    } finally {
      rmSync(fakeBinDirectory, { force: true, recursive: true })
    }
  })
})
