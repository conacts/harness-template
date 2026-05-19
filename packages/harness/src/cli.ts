import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { shouldUseHarnessRuntimeEnv } from "@repo/deployment/vercel"

import { setupCodexConfig } from "./codex-setup.js"
import { resolveHarnessContext } from "./context.js"
import { cleanupHarnessDevProcesses } from "./dev-cleanup.js"
import { createDoctorReport } from "./doctor.js"
import { buildPostgresMcpCommand, runMcpCommand } from "./mcp.js"
import { readHarnessRuntimeEnv } from "./runtime-env.js"
import { writeHarnessRuntimeFiles } from "./setup.js"

const command = process.argv[2]

function usage(): string {
  return (
    [
      "Usage: pnpm harness <command>",
      "",
      "Commands:",
      "  setup            Derive and write worktree runtime files",
      "  doctor           Print a redacted JSON harness readiness report",
      "  cleanup-dev      Stop current worktree portless dev service processes",
      "  codex setup      Copy .codex.example/config.toml to .codex/config.toml",
      "  mcp postgres     Start the local-read-only Postgres MCP server",
      "  exec [--] <command> Run a command with the resolved worktree runtime env",
    ].join("\n") + "\n"
  )
}

function resolveNodeExtraCaCerts(env: NodeJS.ProcessEnv): string | undefined {
  if (env.NODE_EXTRA_CA_CERTS) {
    return env.NODE_EXTRA_CA_CERTS
  }

  const portlessCaPath = path.join(os.homedir(), ".portless", "ca.pem")

  return fs.existsSync(portlessCaPath) ? portlessCaPath : undefined
}

async function main(): Promise<void> {
  if (!command || command === "--help" || command === "-h") {
    process.stdout.write(usage())
    return
  }

  if (command === "setup") {
    const context = await resolveHarnessContext({
      cwd: process.cwd(),
    })
    const result = writeHarnessRuntimeFiles(context)

    process.stdout.write(
      [
        `Prepared harness workspace: ${result.workspace.slug}`,
        `API URL: ${result.workspace.apiUrl}`,
        `API direct URL: ${result.workspace.apiDirectUrl}`,
        `App URL: ${result.workspace.appUrl}`,
        `App direct URL: ${result.workspace.appDirectUrl}`,
        `Email URL: ${result.workspace.emailUrl}`,
        `Email direct URL: ${result.workspace.emailDirectUrl}`,
        `Studio URL: ${result.workspace.studioUrl}`,
        `Studio direct URL: ${result.workspace.studioDirectUrl}`,
        `Database: ${result.workspace.databaseName}`,
        `Resolved env: ${result.paths.resolvedEnv}`,
        `Workspace manifest: ${result.paths.workspaceJson}`,
        `Browser profile: ${result.paths.browserProfile}`,
        ...(result.ignoredLocalEnvKeys.length > 0
          ? [
              `Ignored root .env.local keys: ${result.ignoredLocalEnvKeys.join(", ")}`,
              "Only harness bootstrap keys are loaded from root .env.local.",
            ]
          : []),
      ].join("\n") + "\n"
    )
    return
  }

  if (command === "doctor") {
    const context = await resolveHarnessContext({
      cwd: process.cwd(),
    })
    const report = await createDoctorReport(context)

    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
    process.exitCode = report.ok ? 0 : 1
    return
  }

  if (command === "cleanup-dev") {
    const context = await resolveHarnessContext({
      cwd: process.cwd(),
    })
    const result = cleanupHarnessDevProcesses(context)

    if (result.killed.length === 0) {
      process.stdout.write("No harness dev service processes found.\n")
      return
    }

    process.stdout.write(
      [
        `Stopped ${result.killed.length} harness dev service process(es):`,
        ...result.killed.map((processMatch) => `- ${processMatch.pid}`),
      ].join("\n") + "\n"
    )
    return
  }

  if (command === "codex") {
    const subcommand = process.argv[3]

    if (subcommand !== "setup") {
      process.stderr.write("Usage: pnpm harness codex setup [--force]\n")
      process.exitCode = 1
      return
    }

    const context = await resolveHarnessContext({
      cwd: process.cwd(),
    })
    const result = setupCodexConfig({
      force: process.argv.includes("--force"),
      repoRoot: context.repoRoot,
    })

    process.stdout.write(
      result.created
        ? `Prepared local Codex config: ${result.targetPath}\n`
        : [
            `Local Codex config already exists: ${result.targetPath}`,
            "Use `pnpm codex:setup -- --force` to overwrite it from the tracked example.",
          ].join("\n") + "\n"
    )
    return
  }

  if (command === "mcp") {
    const subcommand = process.argv[3]

    if (subcommand !== "postgres") {
      process.stderr.write("Usage: pnpm harness mcp postgres\n")
      process.exitCode = 1
      return
    }

    const context = await resolveHarnessContext({
      cwd: process.cwd(),
    })
    const runtimeEnv = readHarnessRuntimeEnv(context)
    const postgresMcpCommand = {
      ...buildPostgresMcpCommand(runtimeEnv),
      cwd: context.repoRoot,
    }

    await runMcpCommand(postgresMcpCommand)
    return
  }

  if (command === "exec") {
    const args = process.argv.slice(3)
    const commandArgs = args[0] === "--" ? args.slice(1) : args

    if (commandArgs.length === 0 || !commandArgs[0]) {
      process.stderr.write("Usage: pnpm harness exec [--] <command>\n")
      process.exitCode = 1
      return
    }

    const useHarnessRuntime = shouldUseHarnessRuntimeEnv()
    let childEnv = process.env
    let childCwd = process.cwd()

    if (useHarnessRuntime) {
      const context = await resolveHarnessContext({
        cwd: process.cwd(),
      })

      const nodeExtraCaCerts = resolveNodeExtraCaCerts(process.env)

      childEnv = {
        ...process.env,
        ...readHarnessRuntimeEnv(context),
        ...(nodeExtraCaCerts ? { NODE_EXTRA_CA_CERTS: nodeExtraCaCerts } : {}),
      }
      childCwd = context.repoRoot
    }
    const binary = commandArgs[0]
    const binaryArgs = commandArgs.slice(1)

    await new Promise<void>((resolve, reject) => {
      const child = spawn(binary, binaryArgs, {
        cwd: childCwd,
        env: childEnv,
        shell: process.platform === "win32",
        stdio: "inherit",
      })

      child.on("error", reject)
      child.on("exit", (code, signal) => {
        if (signal) {
          process.kill(process.pid, signal)
          return
        }

        process.exitCode = code ?? 1
        resolve()
      })
    })
    return
  }

  process.stderr.write(usage())
  process.exitCode = 1
}

void main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
