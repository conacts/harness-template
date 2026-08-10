import { execFile } from "node:child_process"
import { arch, platform } from "node:os"
import { fileURLToPath } from "node:url"

import { z } from "zod"

export const AGENT_BROWSER_VERSION = "0.33.2"
export const AGENT_BROWSER_COMMAND_TIMEOUT_MS = 30_000
export const AGENT_BROWSER_CLEANUP_TIMEOUT_MS = 10_000
export const AGENT_BROWSER_BINARY = fileURLToPath(
  new URL(`../node_modules/agent-browser/bin/${readNativeBinaryName()}`, import.meta.url)
)

const browserCommandResultSchema = z.object({
  data: z.object({ result: z.unknown().optional() }).loose().optional(),
  error: z.unknown().optional(),
  success: z.boolean(),
})

export type BrowserFailureCategory =
  | "command-timeout"
  | "launcher-service"
  | "locator-actionability"
  | "page-framework"
  | "stale-session-profile-lock"
  | "tool-version"

export type BrowserFailureDetails = {
  readonly category: BrowserFailureCategory
  readonly command: string
  readonly exitCode?: number
  readonly expectedVersion?: string
  readonly observedVersion?: string
  readonly recoveryAttempted?: boolean
  readonly session?: string
  readonly signal?: string
  readonly timeoutMs?: number
}

export class BrowserCommandError extends Error {
  readonly details: BrowserFailureDetails

  constructor(details: BrowserFailureDetails) {
    super(`Browser command failed: ${JSON.stringify(details)}`)
    this.name = "BrowserCommandError"
    this.details = details
  }

  toJSON() {
    return { error: this.name, ...this.details }
  }
}

export type AgentBrowserExecutionRequest = {
  readonly args: readonly string[]
  readonly command: string
  readonly timeoutMs: number
}

export type AgentBrowserExecutor = (request: AgentBrowserExecutionRequest) => Promise<string>

export type AgentBrowserPreflight = {
  readonly binary: string
  readonly version: typeof AGENT_BROWSER_VERSION
}

export async function preflightAgentBrowser(
  execute: AgentBrowserExecutor = executeAgentBrowser
): Promise<AgentBrowserPreflight> {
  let stdout: string

  try {
    stdout = await execute({
      args: ["--version"],
      command: "version",
      timeoutMs: AGENT_BROWSER_CLEANUP_TIMEOUT_MS,
    })
  } catch (cause) {
    const failure = normalizeBrowserFailure(cause, {
      category: "tool-version",
      command: "version",
    })
    throw new BrowserCommandError({
      ...failure.details,
      category: "tool-version",
      command: "version",
    })
  }

  const observedVersion = readVersion(stdout)

  if (observedVersion !== AGENT_BROWSER_VERSION) {
    throw new BrowserCommandError({
      category: "tool-version",
      command: "version",
      expectedVersion: AGENT_BROWSER_VERSION,
      ...(observedVersion === undefined ? {} : { observedVersion }),
    })
  }

  return { binary: AGENT_BROWSER_BINARY, version: AGENT_BROWSER_VERSION }
}

export function parseAgentBrowserCommandOutput(
  stdout: string,
  args: readonly string[],
  context: Pick<BrowserFailureDetails, "recoveryAttempted" | "session"> = {}
) {
  const command = args[0] ?? "command"
  let decoded: unknown

  try {
    decoded = JSON.parse(stdout)
  } catch {
    throw browserCommandFailure(command, classifyBrowserFailure(command, stdout), context)
  }

  const parsed = browserCommandResultSchema.safeParse(decoded)

  if (!parsed.success || !parsed.data.success) {
    const failureOutput = parsed.success ? stringifyForClassification(parsed.data.error) : stdout
    throw browserCommandFailure(command, classifyBrowserFailure(command, failureOutput), context)
  }

  return parsed.data.data?.result
}

export function normalizeBrowserFailure(
  cause: unknown,
  defaults: Pick<BrowserFailureDetails, "category" | "command"> &
    Partial<Pick<BrowserFailureDetails, "recoveryAttempted" | "session">>
): BrowserCommandError {
  if (cause instanceof BrowserCommandError) {
    return new BrowserCommandError({
      ...cause.details,
      command: defaults.command,
      ...(defaults.session === undefined ? {} : { session: defaults.session }),
      ...(defaults.recoveryAttempted === undefined
        ? {}
        : { recoveryAttempted: defaults.recoveryAttempted }),
    })
  }

  return new BrowserCommandError(defaults)
}

export function executeAgentBrowser(request: AgentBrowserExecutionRequest): Promise<string> {
  return executeBoundedCommand(AGENT_BROWSER_BINARY, request.args, request)
}

export function executeBoundedCommand(
  executable: string,
  executableArgs: readonly string[],
  request: Pick<AgentBrowserExecutionRequest, "command" | "timeoutMs">
): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      executable,
      [...executableArgs],
      {
        encoding: "utf8",
        killSignal: "SIGKILL",
        maxBuffer: 1_000_000,
        timeout: request.timeoutMs,
      },
      (error, stdout, stderr) => {
        if (error === null) {
          resolve(stdout)
          return
        }

        const timedOut = error.killed === true || error.code === "ETIMEDOUT"
        const output = `${stdout}\n${stderr}`
        const category = timedOut
          ? "command-timeout"
          : classifyBrowserFailure(request.command, output)
        const exitCode = typeof error.code === "number" ? error.code : undefined

        reject(
          new BrowserCommandError({
            category,
            command: request.command,
            ...(exitCode === undefined ? {} : { exitCode }),
            signal: error.signal,
            ...(timedOut ? { timeoutMs: request.timeoutMs } : {}),
          })
        )
      }
    )
  })
}

function readNativeBinaryName(): string {
  const currentPlatform = platform()
  const currentArch = arch()
  const executableSuffix = currentPlatform === "win32" ? ".exe" : ""
  const normalizedArch =
    currentArch === "x64" ? "x64" : currentArch === "arm64" ? "arm64" : currentArch

  if (currentPlatform === "linux") {
    const report = process.report.getReport() as { header?: { glibcVersionRuntime?: string } }
    const glibcVersion = report.header?.glibcVersionRuntime
    const linuxTarget = glibcVersion !== undefined && glibcVersion !== "" ? "linux" : "linux-musl"
    return `agent-browser-${linuxTarget}-${normalizedArch}${executableSuffix}`
  }

  return `agent-browser-${currentPlatform}-${normalizedArch}${executableSuffix}`
}

function classifyBrowserFailure(command: string, output: string): BrowserFailureCategory {
  const normalized = output.toLowerCase()

  if (
    /stale|singleton(lock|socket)|profile.*(lock|in use)|user data directory.*in use|session.*(closed|not found)|daemon.*(socket|unavailable)|econnrefused|broken pipe/.test(
      normalized
    )
  ) {
    return "stale-session-profile-lock"
  }

  if (
    /browser service|failed to launch|browser.*exited|daemon.*failed|spawn.*(failed|enoent)|executable.*not found/.test(
      normalized
    )
  ) {
    return "launcher-service"
  }

  if (
    ["check", "click", "fill", "find", "select"].includes(command) ||
    /actionab|locator|strict mode|could not find|no .* found|element.*(detached|disabled|hidden|not found|not visible)/.test(
      normalized
    )
  ) {
    return "locator-actionability"
  }

  if (
    command === "errors" ||
    /page (crash|error)|execution context|framework|nextjs|webpack|navigation failed/.test(
      normalized
    )
  ) {
    return "page-framework"
  }

  if (/timed? out|timeout/.test(normalized)) {
    return "command-timeout"
  }

  return "launcher-service"
}

function browserCommandFailure(
  command: string,
  category: BrowserFailureCategory,
  context: Pick<BrowserFailureDetails, "recoveryAttempted" | "session">
) {
  return new BrowserCommandError({ category, command, ...context })
}

function readVersion(stdout: string): string | undefined {
  const match = /(?:agent-browser\s+)?(\d+\.\d+\.\d+)/.exec(stdout.trim())
  return match?.[1]
}

function stringifyForClassification(value: unknown): string {
  try {
    return JSON.stringify(value)
  } catch {
    return ""
  }
}
