#!/usr/bin/env node

import { fileURLToPath } from "node:url"

import { Command } from "commander"

import {
  runDoctor,
  runHealth,
  runIdentity,
  runReady,
  type CommandOptions,
} from "./commands.js"
import { exitCodeForResult, formatCliResult, type CliResult } from "./output.js"

type WritableStream = {
  write: (chunk: string) => void
}

type ApiOptionValues = Pick<CommandOptions, "apiKey" | "apiUrl" | "direct">
type BaseCommandOptions = Pick<CommandOptions, "cwd" | "env" | "fetch">

export function createProgram(
  options: {
    commandOptions?: BaseCommandOptions
    stderr?: WritableStream
    stdout?: WritableStream
  } = {}
): Command {
  const stdout = options.stdout ?? process.stdout
  const stderr = options.stderr ?? process.stderr
  const commandOptions = options.commandOptions ?? {}
  const program = new Command()

  program
    .name("harness-cli")
    .description("Agent-friendly smoke test CLI for the harness API.")
    .showHelpAfterError()
    .configureOutput({
      writeErr: (message) => stderr.write(message),
      writeOut: (message) => stdout.write(message),
    })

  addApiOptions(program)

  addApiOptions(program.command("health"))
    .description("Check whether the API process is running.")
    .action(async (options: ApiOptionValues) => {
      await writeResult(
        runHealth(resolveCommandOptions(commandOptions, program, options)),
        stdout
      )
    })

  addApiOptions(program.command("ready"))
    .description("Check whether the API dependencies are ready.")
    .action(async (options: ApiOptionValues) => {
      await writeResult(
        runReady(resolveCommandOptions(commandOptions, program, options)),
        stdout
      )
    })

  addApiOptions(program.command("identity"))
    .description("Describe the Better Auth-backed identity boundary.")
    .action(async (options: ApiOptionValues) => {
      await writeResult(
        runIdentity(resolveCommandOptions(commandOptions, program, options)),
        stdout
      )
    })

  addApiOptions(program.command("doctor"))
    .description("Run harness and API smoke diagnostics.")
    .action(async (options: ApiOptionValues) => {
      await writeResult(
        runDoctor(resolveCommandOptions(commandOptions, program, options)),
        stdout
      )
    })

  return program
}

async function writeResult(
  resultPromise: Promise<CliResult>,
  stdout: WritableStream
): Promise<void> {
  const result = await resultPromise

  stdout.write(`${formatCliResult(result)}\n`)
  process.exitCode = exitCodeForResult(result)
}

function addApiOptions(command: Command): Command {
  return command
    .option("--api-key <key>", "API key to send as the x-api-key header.")
    .option("--api-url <url>", "Override the harness API URL.")
    .option(
      "--direct",
      "Use HARNESS_API_DIRECT_URL instead of HARNESS_API_URL."
    )
}

function resolveApiOptions(
  program: Command,
  commandOptions: ApiOptionValues
): ApiOptionValues {
  return mergeDefined(program.opts<ApiOptionValues>(), commandOptions)
}

function resolveCommandOptions(
  baseOptions: BaseCommandOptions,
  program: Command,
  commandOptions: ApiOptionValues
): CommandOptions {
  return {
    ...baseOptions,
    ...resolveApiOptions(program, commandOptions),
  }
}

function mergeDefined<T extends Record<string, unknown>>(
  defaults: T,
  overrides: T
): T {
  return Object.fromEntries(
    Object.entries({
      ...defaults,
      ...Object.fromEntries(
        Object.entries(overrides).filter(([, value]) => value !== undefined)
      ),
    })
  ) as T
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await createProgram().parseAsync(process.argv)
}
