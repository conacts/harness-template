import { type Command, InvalidArgumentError } from "commander"

import type { ApiKeyCreateOptions, CommandOptions } from "../commands.js"
import { exitCodeForResult, formatCliResult, type CliResult } from "../output.js"

export type WritableStream = {
  write: (chunk: string) => void
}

export type ApiOptionValues = Pick<CommandOptions, "apiKey" | "apiUrl" | "direct">
export type BaseCommandOptions = Pick<CommandOptions, "apiKeyManager" | "cwd" | "env" | "fetch">

export type CommandRegistrationContext = {
  commandOptions: BaseCommandOptions
  program: Command
  stdout: WritableStream
}

export async function writeResult(
  resultPromise: Promise<CliResult>,
  stdout: WritableStream
): Promise<void> {
  const result = await resultPromise

  stdout.write(`${formatCliResult(result)}\n`)
  process.exitCode = exitCodeForResult(result)
}

export function addApiOptions(command: Command): Command {
  return command
    .option("--api-key <key>", "API key to send as the x-api-key header.")
    .option("--api-url <url>", "Override the harness API URL.")
    .option("--direct", "Use HARNESS_API_DIRECT_URL instead of HARNESS_API_URL.")
}

export function collectValue(value: string, previous: string[]): string[] {
  return [...previous, value]
}

export function parseInteger(value: string): number {
  const parsed = Number(value)

  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new InvalidArgumentError("Expected a non-negative integer.")
  }

  return parsed
}

export function parsePositiveInteger(value: string): number {
  const parsed = parseInteger(value)

  if (parsed < 1) {
    throw new InvalidArgumentError("Expected a positive integer.")
  }

  return parsed
}

export function parseJson(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    throw new InvalidArgumentError("Expected valid JSON.")
  }
}

export function parsePermissions(values: string[]): ApiKeyCreateOptions["permissions"] {
  if (values.length === 0) {
    return undefined
  }

  const permissions: NonNullable<ApiKeyCreateOptions["permissions"]> = {}

  for (const value of values) {
    const [resource, action, extra] = value.split(":")

    if (
      resource === undefined ||
      resource.length === 0 ||
      action === undefined ||
      action.length === 0 ||
      (extra !== undefined && extra.length > 0)
    ) {
      throw new InvalidArgumentError("Expected permissions in resource:action format.")
    }

    permissions[resource] = [...(permissions[resource] ?? []), action]
  }

  return permissions
}

export function resolveCommandOptions(
  baseOptions: BaseCommandOptions,
  program: Command,
  commandOptions: ApiOptionValues
): CommandOptions {
  return {
    ...baseOptions,
    ...resolveApiOptions(program, commandOptions),
  }
}

function resolveApiOptions(program: Command, commandOptions: ApiOptionValues): ApiOptionValues {
  const defaults = program.opts<ApiOptionValues>()

  return {
    apiKey: commandOptions.apiKey ?? defaults.apiKey,
    apiUrl: commandOptions.apiUrl ?? defaults.apiUrl,
    direct: commandOptions.direct ?? defaults.direct,
  }
}
