import { spawn } from "node:child_process"

const LOCAL_POSTGRES_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "host.docker.internal",
])

export type McpCommand = {
  readonly args: readonly string[]
  readonly command: string
  readonly cwd?: string
}

export function buildPostgresMcpCommand(runtimeEnv: {
  readonly DATABASE_URL?: string
}): McpCommand {
  const databaseUrl = runtimeEnv.DATABASE_URL

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to start the Postgres MCP server.")
  }

  assertLocalPostgresUrl(databaseUrl)

  return {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-postgres", databaseUrl],
  }
}

export function assertLocalPostgresUrl(databaseUrl: string): void {
  let url: URL

  try {
    url = new URL(databaseUrl)
  } catch {
    throw new Error("Postgres MCP requires DATABASE_URL to be a valid URL.")
  }

  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("Postgres MCP requires a postgres:// or postgresql:// DATABASE_URL.")
  }

  if (!LOCAL_POSTGRES_HOSTS.has(url.hostname)) {
    throw new Error(
      [
        "Postgres MCP is local-only.",
        `Refusing to connect to DATABASE_URL host: ${url.hostname}`,
        "Use the current worktree's local harness database, never a remote database.",
      ].join("\n")
    )
  }
}

export async function runMcpCommand(command: McpCommand): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command.command, [...command.args], {
      cwd: command.cwd,
      env: process.env,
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
}
