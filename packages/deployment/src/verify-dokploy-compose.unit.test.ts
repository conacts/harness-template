import { spawn, spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, join } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))

describe("Dokploy Compose verification CLI", () => {
  it("keeps Git revision failures inside the redacted JSON boundary", () => {
    const fakeBinDirectory = mkdtempSync(join(tmpdir(), "dokploy-verifier-"))
    const fakeDockerPath = join(fakeBinDirectory, "docker")
    const fakeGitPath = join(fakeBinDirectory, "git")
    const commandLogPath = join(fakeBinDirectory, "docker-commands.log")
    const sensitiveDiagnostic = "fatal: unsafe repository at /private/operator-checkout"

    try {
      writeFileSync(
        fakeDockerPath,
        '#!/bin/sh\nprintf "%s\\n" "$*" >> "$DOKPLOY_VERIFY_TEST_COMMAND_LOG"\nexit 23\n'
      )
      chmodSync(fakeDockerPath, 0o755)
      writeFileSync(
        fakeGitPath,
        '#!/bin/sh\nprintf "%s\\n" "$DOKPLOY_VERIFY_TEST_DIAGNOSTIC" >&2\nexit 97\n'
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
        revision: "unknown",
        status: "failed",
      })
      expect(existsSync(commandLogPath)).toBe(false)
    } finally {
      rmSync(fakeBinDirectory, { force: true, recursive: true })
    }
  })

  it.each([
    {
      failedCleanup: "project cleanup",
      failImageRemoval: "0",
      projectCleanupFailureCount: "4",
    },
    {
      failedCleanup: "image removal",
      failImageRemoval: "1",
      projectCleanupFailureCount: "0",
    },
  ])("emits only a redacted failure receipt when $failedCleanup fails", (failure) => {
    const fakeBinDirectory = mkdtempSync(join(tmpdir(), "dokploy-verifier-"))
    const fakeDockerPath = join(fakeBinDirectory, "docker")
    const fakeGitPath = join(fakeBinDirectory, "git")
    const cleanupCountPath = join(fakeBinDirectory, "cleanup-count")
    const commandLogPath = join(fakeBinDirectory, "docker-commands.log")
    const appRequestLogPath = join(fakeBinDirectory, "app-requests.log")
    const serverPidsPath = join(fakeBinDirectory, "server-pids")
    const sensitiveDiagnostic =
      "postgresql://operator:do-not-print-this@postgres.example.test:5432/staging"

    try {
      writeFileSync(
        fakeDockerPath,
        `#!/bin/sh
set -eu

printf "%s\\n" "$*" >> "$DOKPLOY_VERIFY_TEST_COMMAND_LOG"

stop_servers() {
  if [ -f "$DOKPLOY_VERIFY_TEST_SERVER_PIDS" ]; then
    while IFS= read -r pid; do
      kill "$pid" 2>/dev/null || true
    done < "$DOKPLOY_VERIFY_TEST_SERVER_PIDS"
    rm -f "$DOKPLOY_VERIFY_TEST_SERVER_PIDS"
  fi
}

start_server() {
  node -e 'const { appendFileSync } = require("node:fs"); require("node:http").createServer((request, response) => { const log = process.argv[2]; if (log) appendFileSync(log, request.url + "\\n"); response.end("ok") }).listen(Number(process.argv[1]), "127.0.0.1")' "$1" "\${2:-}" >/dev/null 2>&1 &
  printf "%s\\n" "$!" >> "$DOKPLOY_VERIFY_TEST_SERVER_PIDS"
}

case "$*" in
  *" down --remove-orphans --timeout 5")
    cleanup_count=0
    if [ -f "$DOKPLOY_VERIFY_TEST_CLEANUP_COUNT" ]; then
      cleanup_count="$(cat "$DOKPLOY_VERIFY_TEST_CLEANUP_COUNT")"
    fi
    cleanup_count="$((cleanup_count + 1))"
    printf "%s" "$cleanup_count" > "$DOKPLOY_VERIFY_TEST_CLEANUP_COUNT"

    if [ "$cleanup_count" -eq 3 ]; then
      stop_servers
    fi

    if [ "$cleanup_count" -eq "$DOKPLOY_VERIFY_TEST_PROJECT_CLEANUP_FAILURE_COUNT" ]; then
      printf "%s\\n" "$DOKPLOY_VERIFY_TEST_DIAGNOSTIC" >&2
      exit 41
    fi

    exit 0
    ;;
  *" up --detach --wait --no-build")
    if [ ! -f "$DOKPLOY_VERIFY_TEST_SERVER_PIDS" ]; then
      start_server "$DOKPLOY_VERIFY_APP_PORT" "$DOKPLOY_VERIFY_TEST_APP_REQUEST_LOG"
      start_server "$DOKPLOY_VERIFY_API_PORT"
      start_server "$DOKPLOY_VERIFY_WEB_PORT"
    fi
    exit 0
    ;;
  *"-failure"*" up --abort-on-container-failure "*)
    exit 23
    ;;
  *" port --protocol tcp app "*)
    printf "127.0.0.1:%s\\n" "$DOKPLOY_VERIFY_APP_PORT"
    exit 0
    ;;
  *" port --protocol tcp api "*)
    printf "127.0.0.1:%s\\n" "$DOKPLOY_VERIFY_API_PORT"
    exit 0
    ;;
  *" port --protocol tcp web "*)
    printf "127.0.0.1:%s\\n" "$DOKPLOY_VERIFY_WEB_PORT"
    exit 0
    ;;
  *"-failure"*" ps --all --quiet migration")
    printf "forced-migration-container\\n"
    exit 0
    ;;
  *" ps --all --quiet migration")
    printf "migration-container\\n"
    exit 0
    ;;
  "inspect --format {{.State.ExitCode}} forced-migration-container")
    printf "23\\n"
    exit 0
    ;;
  "inspect --format {{.State.ExitCode}} migration-container")
    printf "0\\n"
    exit 0
    ;;
  *" logs --no-color migration")
    printf "Database migrations are current.\\n"
    exit 0
    ;;
  *" ps --all --services")
    printf "api\\napp\\nmigration\\npostgres-test\\nweb\\n"
    exit 0
    ;;
  *"-failure"*" ps --all --quiet api")
    exit 0
    ;;
  "image inspect "*)
    printf "%s\\n" "$DOKPLOY_VERIFY_TEST_REVISION"
    exit 0
    ;;
  "image rm "*)
    if [ "$DOKPLOY_VERIFY_TEST_FAIL_IMAGE_REMOVAL" = "1" ]; then
      printf "%s\\n" "$DOKPLOY_VERIFY_TEST_DIAGNOSTIC" >&2
      exit 41
    fi

    exit 0
    ;;
  *)
    exit 0
    ;;
esac
`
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
            DOKPLOY_VERIFY_TEST_APP_REQUEST_LOG: appRequestLogPath,
            DOKPLOY_VERIFY_TEST_COMMAND_LOG: commandLogPath,
            DOKPLOY_VERIFY_TEST_CLEANUP_COUNT: cleanupCountPath,
            DOKPLOY_VERIFY_TEST_DIAGNOSTIC: sensitiveDiagnostic,
            DOKPLOY_VERIFY_TEST_FAIL_IMAGE_REMOVAL: failure.failImageRemoval,
            DOKPLOY_VERIFY_TEST_GIT_STATUS: "",
            DOKPLOY_VERIFY_TEST_PROJECT_CLEANUP_FAILURE_COUNT: failure.projectCleanupFailureCount,
            DOKPLOY_VERIFY_TEST_REVISION: revision,
            DOKPLOY_VERIFY_TEST_SERVER_PIDS: serverPidsPath,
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
      const cleanupCommands = commands.filter((command) =>
        command.includes(" down --remove-orphans --timeout 5")
      )
      const imageCleanupArguments = commands.at(-1)?.split(" ")

      expect(cleanupCommands).toHaveLength(5)
      expect(readFileSync(cleanupCountPath, "utf8")).toBe("5")
      expect(commands.some((command) => command.includes(" build migration api app web"))).toBe(
        true
      )
      expect(commands.at(-3)).toContain(" down --remove-orphans --timeout 5")
      expect(commands.at(-3)).not.toContain("-failure")
      expect(commands.at(-2)).toContain("-failure")
      expect(commands.at(-2)).toContain(" down --remove-orphans --timeout 5")
      expect(imageCleanupArguments?.slice(0, 3)).toEqual(["image", "rm", "--force"])
      expect(imageCleanupArguments?.slice(3)).toHaveLength(4)
      expect(readFileSync(appRequestLogPath, "utf8").trim().split("\n")).toEqual(
        expect.arrayContaining(["/", "/api/auth/get-session"])
      )

      for (const name of ["migration", "api", "app", "web"]) {
        expect(imageCleanupArguments?.slice(3)).toEqual(
          expect.arrayContaining([expect.stringMatching(`^harness-template-${name}:${revision}-`)])
        )
      }
    } finally {
      if (existsSync(serverPidsPath)) {
        for (const pid of readFileSync(serverPidsPath, "utf8").trim().split("\n")) {
          try {
            process.kill(Number(pid))
          } catch {
            // The verifier cleanup already stopped the fixture server.
          }
        }
      }
      rmSync(fakeBinDirectory, { force: true, recursive: true })
    }
  })

  it("interrupts a blocked Docker child before cleaning and exiting on SIGTERM", async () => {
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
        `#!/bin/sh
set -eu

case "$*" in
  *" up --detach --wait --no-build")
    trap 'sleep 1; printf "active-child-closed\\n" >> "$DOKPLOY_VERIFY_TEST_COMMAND_LOG"; exit 143' TERM
    ;;
esac

printf "%s\\n" "$*" >> "$DOKPLOY_VERIFY_TEST_COMMAND_LOG"

case "$*" in
  *" up --detach --wait --no-build")
    while :; do
      sleep 1
    done
    ;;
esac
`
      )
      chmodSync(fakeDockerPath, 0o755)
      writeFileSync(
        fakeGitPath,
        '#!/bin/sh\ncase "$1 $2" in\n  "rev-parse HEAD") printf "%s\\n" "$DOKPLOY_VERIFY_TEST_REVISION" ;;\n  "status --porcelain=v1") printf "%s" "$DOKPLOY_VERIFY_TEST_GIT_STATUS" ;;\n  *) exit 97 ;;\nesac\n'
      )
      chmodSync(fakeGitPath, 0o755)

      // oxlint-disable-next-line node/no-process-env -- this subprocess test controls its process edge.
      const inheritedPath = process.env.PATH ?? ""
      const child = spawn(
        process.execPath,
        [
          "--import",
          join(repositoryRoot, "packages/harness/node_modules/tsx/dist/loader.mjs"),
          join(repositoryRoot, "scripts/verify-dokploy-compose.ts"),
        ],
        {
          cwd: repositoryRoot,
          env: {
            // oxlint-disable-next-line node/no-process-env -- this subprocess test controls its process edge.
            ...process.env,
            DOKPLOY_VERIFY_TEST_COMMAND_LOG: commandLogPath,
            DOKPLOY_VERIFY_TEST_GIT_STATUS: "",
            DOKPLOY_VERIFY_TEST_REVISION: revision,
            PATH: `${fakeBinDirectory}${delimiter}${inheritedPath}`,
          },
        }
      )
      let stderr = ""
      let stdout = ""
      child.stderr.setEncoding("utf8")
      child.stderr.on("data", (chunk: string) => {
        stderr += chunk
      })
      child.stdout.setEncoding("utf8")
      child.stdout.on("data", (chunk: string) => {
        stdout += chunk
      })

      const startupDeadline = Date.now() + 5_000

      while (
        (!existsSync(commandLogPath) ||
          !readFileSync(commandLogPath, "utf8").includes(" up --detach --wait --no-build")) &&
        Date.now() < startupDeadline
      ) {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 20)
        })
      }

      expect(existsSync(commandLogPath)).toBe(true)
      expect(readFileSync(commandLogPath, "utf8")).toContain(" up --detach --wait --no-build")
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 100)
      })
      expect(child.kill("SIGTERM")).toBe(true)

      const result = await new Promise<{
        readonly code: number | null
        readonly signal: NodeJS.Signals | null
      }>((resolve, reject) => {
        const forceKill = setTimeout(() => {
          child.kill("SIGKILL")
          reject(new Error("Timed out waiting for the terminated verifier to clean up."))
        }, 5_000)

        child.once("close", (code, signal) => {
          clearTimeout(forceKill)
          resolve({ code, signal })
        })
      })

      expect(result).toEqual({ code: 143, signal: null })
      expect(JSON.parse(stdout.trim())).toEqual({
        error: {
          code: "compose-verification-failed",
          message: "Dokploy Compose verification failed.",
        },
        revision,
        status: "failed",
      })
      expect(stderr).not.toContain("Error:")

      const commands = readFileSync(commandLogPath, "utf8").trim().split("\n")
      const cleanupCommands = commands.filter((command) =>
        command.includes(" down --remove-orphans --timeout 5")
      )
      const activeChildClosedIndex = commands.indexOf("active-child-closed")
      const terminationCleanupIndex = commands.findIndex(
        (command, index) =>
          index > activeChildClosedIndex && command.includes(" down --remove-orphans --timeout 5")
      )
      const finalCommands = commands.slice(-3)

      expect(cleanupCommands).toHaveLength(4)
      expect(activeChildClosedIndex).toBeGreaterThan(-1)
      expect(terminationCleanupIndex).toBeGreaterThan(activeChildClosedIndex)
      expect(finalCommands[0]).toContain(" down --remove-orphans --timeout 5")
      expect(finalCommands[0]).not.toContain("-failure")
      expect(finalCommands[1]).toContain("-failure")
      expect(finalCommands[1]).toContain(" down --remove-orphans --timeout 5")
      expect(finalCommands[2]).toMatch(/^image rm --force /)
      expect(finalCommands[2]?.split(" ").slice(3)).toHaveLength(4)
    } finally {
      rmSync(fakeBinDirectory, { force: true, recursive: true })
    }
  }, 15_000)

  it("bounds a connected app API request that never responds", () => {
    const fakeBinDirectory = mkdtempSync(join(tmpdir(), "dokploy-verifier-"))
    const fakeDockerPath = join(fakeBinDirectory, "docker")
    const fakeGitPath = join(fakeBinDirectory, "git")
    const commandLogPath = join(fakeBinDirectory, "docker-commands.log")
    const appRequestLogPath = join(fakeBinDirectory, "app-requests.log")
    const serverPidsPath = join(fakeBinDirectory, "server-pids")

    try {
      writeFileSync(
        fakeDockerPath,
        `#!/bin/sh
set -eu

printf "%s\\n" "$*" >> "$DOKPLOY_VERIFY_TEST_COMMAND_LOG"

stop_servers() {
  if [ -f "$DOKPLOY_VERIFY_TEST_SERVER_PIDS" ]; then
    while IFS= read -r pid; do
      kill "$pid" 2>/dev/null || true
    done < "$DOKPLOY_VERIFY_TEST_SERVER_PIDS"
    rm -f "$DOKPLOY_VERIFY_TEST_SERVER_PIDS"
  fi
}

start_server() {
  node -e 'const { appendFileSync } = require("node:fs"); require("node:http").createServer((request, response) => { const log = process.argv[2]; if (log) appendFileSync(log, request.url + "\\n"); if (request.url !== "/api/auth/get-session") response.end("ok") }).listen(Number(process.argv[1]), "127.0.0.1")' "$1" "\${2:-}" >/dev/null 2>&1 &
  printf "%s\\n" "$!" >> "$DOKPLOY_VERIFY_TEST_SERVER_PIDS"
}

case "$*" in
  *" down --remove-orphans --timeout 5")
    stop_servers
    exit 0
    ;;
  *" up --detach --wait --no-build")
    if [ ! -f "$DOKPLOY_VERIFY_TEST_SERVER_PIDS" ]; then
      start_server "$DOKPLOY_VERIFY_APP_PORT" "$DOKPLOY_VERIFY_TEST_APP_REQUEST_LOG"
      start_server "$DOKPLOY_VERIFY_API_PORT"
      start_server "$DOKPLOY_VERIFY_WEB_PORT"
    fi
    exit 0
    ;;
  *" port --protocol tcp app "*)
    printf "127.0.0.1:%s\\n" "$DOKPLOY_VERIFY_APP_PORT"
    exit 0
    ;;
  *" port --protocol tcp api "*)
    printf "127.0.0.1:%s\\n" "$DOKPLOY_VERIFY_API_PORT"
    exit 0
    ;;
  *" port --protocol tcp web "*)
    printf "127.0.0.1:%s\\n" "$DOKPLOY_VERIFY_WEB_PORT"
    exit 0
    ;;
  *" ps --all --quiet migration")
    printf "migration-container\\n"
    exit 0
    ;;
  "inspect --format {{.State.ExitCode}} migration-container")
    printf "0\\n"
    exit 0
    ;;
  *" logs --no-color migration")
    printf "Database migrations are current.\\n"
    exit 0
    ;;
  "image inspect "*)
    printf "%s\\n" "$DOKPLOY_VERIFY_TEST_REVISION"
    exit 0
    ;;
  *)
    exit 0
    ;;
esac
`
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
            DOKPLOY_VERIFY_TEST_APP_REQUEST_LOG: appRequestLogPath,
            DOKPLOY_VERIFY_TEST_COMMAND_LOG: commandLogPath,
            DOKPLOY_VERIFY_TEST_GIT_STATUS: "",
            DOKPLOY_VERIFY_TEST_REVISION: revision,
            DOKPLOY_VERIFY_TEST_SERVER_PIDS: serverPidsPath,
            PATH: `${fakeBinDirectory}${delimiter}${inheritedPath}`,
          },
          timeout: 10_000,
        }
      )

      expect(result.error).toBeUndefined()
      expect(result.signal).toBeNull()
      expect(result.status).toBe(1)
      expect(result.stderr).not.toContain("TimeoutError")
      expect(result.stderr).not.toContain("Error:")
      expect(JSON.parse(result.stdout.trim())).toEqual({
        error: {
          code: "compose-verification-failed",
          message: "Dokploy Compose verification failed.",
        },
        revision,
        status: "failed",
      })
      expect(readFileSync(appRequestLogPath, "utf8").trim().split("\n")).toEqual([
        "/",
        "/api/auth/get-session",
      ])

      const commands = readFileSync(commandLogPath, "utf8").trim().split("\n")
      expect(
        commands.filter((command) => command.includes(" down --remove-orphans --timeout 5"))
      ).toHaveLength(4)
      expect(commands.some((command) => command.startsWith("image rm --force "))).toBe(true)
    } finally {
      if (existsSync(serverPidsPath)) {
        for (const pid of readFileSync(serverPidsPath, "utf8").trim().split("\n")) {
          try {
            process.kill(Number(pid))
          } catch {
            // The verifier cleanup already stopped the fixture server.
          }
        }
      }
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
