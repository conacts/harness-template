import { spawn } from "node:child_process"

import { resolveHarnessContext } from "./context.js"
import { cleanupHarnessDevProcesses } from "./dev-cleanup.js"
import { createDoctorReport } from "./doctor.js"
import { readHarnessRuntimeEnv } from "./runtime-env.js"
import { writeHarnessRuntimeFiles } from "./setup.js"

const command = process.argv[2]

async function main(): Promise<void> {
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

  if (command === "exec") {
    const args = process.argv.slice(3)
    const commandArgs = args[0] === "--" ? args.slice(1) : args

    if (commandArgs.length === 0 || !commandArgs[0]) {
      process.stderr.write("Usage: pnpm harness exec [--] <command>\n")
      process.exitCode = 1
      return
    }

    const context = await resolveHarnessContext({
      cwd: process.cwd(),
    })
    const runtimeEnv = readHarnessRuntimeEnv(context)
    const binary = commandArgs[0]
    const binaryArgs = commandArgs.slice(1)

    await new Promise<void>((resolve, reject) => {
      const child = spawn(binary, binaryArgs, {
        cwd: context.repoRoot,
        env: {
          ...process.env,
          ...runtimeEnv,
        },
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

  process.stderr.write(
    [
      "Usage: pnpm harness <command>",
      "",
      "Commands:",
      "  setup            Derive and write worktree runtime files",
      "  doctor           Print a redacted JSON harness readiness report",
      "  cleanup-dev      Stop current worktree portless dev service processes",
      "  exec [--] <command> Run a command with the resolved worktree runtime env",
    ].join("\n") + "\n"
  )
  process.exitCode = 1
}

void main().catch((error) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  )
  process.exitCode = 1
})
