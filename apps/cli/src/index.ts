#!/usr/bin/env node

import { fileURLToPath } from "node:url"

import { Command, InvalidArgumentError } from "commander"

import {
  runApiKeyContext,
  runApiKeyCreate,
  runApiKeyList,
  runApiKeyRevoke,
  runDoctor,
  runHealth,
  runIdentity,
  runProjectCreate,
  runProjectDelete,
  runProjectGet,
  runProjectList,
  runProjectUpdate,
  runReady,
  type ApiKeyContextOptions,
  type ApiKeyCreateOptions,
  type ApiKeyListOptions,
  type ApiKeyRevokeOptions,
  type CommandOptions,
  type ProjectCreateOptions,
  type ProjectDeleteOptions,
  type ProjectGetOptions,
  type ProjectListOptions,
  type ProjectUpdateOptions,
} from "./commands.js"
import { exitCodeForResult, formatCliResult, type CliResult } from "./output.js"

type WritableStream = {
  write: (chunk: string) => void
}

type ApiOptionValues = Pick<CommandOptions, "apiKey" | "apiUrl" | "direct">
type BaseCommandOptions = Pick<
  CommandOptions,
  "apiKeyManager" | "cwd" | "env" | "fetch"
>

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

  const projects = program
    .command("projects")
    .description("Smoke test app-owned project resources through the API.")

  addApiOptions(projects.command("list"))
    .description("List projects for the current API key organization.")
    .option("--organization-id <id>", "Organization id to list projects for.")
    .action(async (options: ProjectListCommandOptions) => {
      await writeResult(
        runProjectList({
          ...resolveCommandOptions(commandOptions, program, options),
          organizationId: options.organizationId,
        }),
        stdout
      )
    })

  addApiOptions(projects.command("create"))
    .description("Create a project through the API.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--name <name>", "Project display name.")
    .requiredOption("--slug <slug>", "Project slug.")
    .option("--description <description>", "Project description.")
    .action(async (options: ProjectCreateCommandOptions) => {
      await writeResult(
        runProjectCreate({
          ...resolveCommandOptions(commandOptions, program, options),
          description: options.description,
          name: options.name,
          organizationId: options.organizationId,
          slug: options.slug,
        }),
        stdout
      )
    })

  addApiOptions(projects.command("get"))
    .description("Get a project by id through the API.")
    .requiredOption("--project-id <id>", "Project id.")
    .action(async (options: ProjectGetCommandOptions) => {
      await writeResult(
        runProjectGet({
          ...resolveCommandOptions(commandOptions, program, options),
          projectId: options.projectId,
        }),
        stdout
      )
    })

  addApiOptions(projects.command("update"))
    .description("Update a project through the API.")
    .requiredOption("--project-id <id>", "Project id.")
    .option("--name <name>", "Project display name.")
    .option("--slug <slug>", "Project slug.")
    .option("--description <description>", "Project description.")
    .option("--clear-description", "Set the project description to null.")
    .action(async (options: ProjectUpdateCommandOptions) => {
      await writeResult(
        runProjectUpdate({
          ...resolveCommandOptions(commandOptions, program, options),
          clearDescription: options.clearDescription,
          description: options.description,
          name: options.name,
          projectId: options.projectId,
          slug: options.slug,
        }),
        stdout
      )
    })

  addApiOptions(projects.command("delete"))
    .description("Delete a project through the API.")
    .requiredOption("--project-id <id>", "Project id.")
    .action(async (options: ProjectDeleteCommandOptions) => {
      await writeResult(
        runProjectDelete({
          ...resolveCommandOptions(commandOptions, program, options),
          projectId: options.projectId,
        }),
        stdout
      )
    })

  const apiKeys = program
    .command("api-keys")
    .description("Manage and smoke test Better Auth API keys.")

  apiKeys
    .command("create")
    .description("Create a Better Auth API key through the local auth package.")
    .requiredOption("--config-id <id>", "Better Auth API key config id.")
    .requiredOption("--name <name>", "Human-readable API key name.")
    .requiredOption("--user-id <id>", "User creating or owning the API key.")
    .option("--organization-id <id>", "Organization owning the API key.")
    .option(
      "--expires-in <seconds>",
      "Expiration in seconds.",
      parsePositiveInteger
    )
    .option("--metadata <json>", "JSON metadata object.", parseJson)
    .option(
      "--permission <resource:action>",
      "Permission to grant. Repeat for multiple actions.",
      collectValue,
      []
    )
    .action(async (options: ApiKeyCreateCommandOptions) => {
      await writeResult(
        runApiKeyCreate({
          ...commandOptions,
          configId: options.configId,
          expiresIn: options.expiresIn,
          metadata: options.metadata,
          name: options.name,
          organizationId: options.organizationId,
          permissions: parsePermissions(options.permission),
          userId: options.userId,
        }),
        stdout
      )
    })

  apiKeys
    .command("list")
    .description("List sanitized Better Auth API key records.")
    .option("--config-id <id>", "Filter by Better Auth API key config id.")
    .option("--organization-id <id>", "Filter by owning organization id.")
    .option("--user-id <id>", "Filter by owning user id.")
    .option("--limit <count>", "Maximum records to return.", parseInteger)
    .option("--offset <count>", "Records to skip.", parseInteger)
    .action(async (options: ApiKeyListCommandOptions) => {
      await writeResult(
        runApiKeyList({
          ...commandOptions,
          configId: options.configId,
          limit: options.limit,
          offset: options.offset,
          organizationId: options.organizationId,
          userId: options.userId,
        }),
        stdout
      )
    })

  apiKeys
    .command("revoke")
    .description("Disable a Better Auth API key without deleting its record.")
    .option("--config-id <id>", "Better Auth API key config id.")
    .requiredOption("--key-id <id>", "API key id to revoke.")
    .requiredOption("--user-id <id>", "User authorized to revoke the API key.")
    .action(async (options: ApiKeyRevokeCommandOptions) => {
      await writeResult(
        runApiKeyRevoke({
          ...commandOptions,
          configId: options.configId,
          keyId: options.keyId,
          userId: options.userId,
        }),
        stdout
      )
    })

  addApiOptions(apiKeys.command("context"))
    .description("Resolve the API actor context for an API key via HTTP.")
    .option("--key <key>", "API key to send as the x-api-key header.")
    .action(async (options: ApiKeyContextCommandOptions) => {
      await writeResult(
        runApiKeyContext({
          ...resolveCommandOptions(commandOptions, program, options),
          key: options.key,
        }),
        stdout
      )
    })

  return program
}

type ApiKeyCreateCommandOptions = {
  configId: string
  expiresIn?: number
  metadata?: unknown
  name: string
  organizationId?: string
  permission: string[]
  userId: string
}

type ApiKeyListCommandOptions = Pick<
  ApiKeyListOptions,
  "configId" | "limit" | "offset" | "organizationId" | "userId"
>

type ApiKeyRevokeCommandOptions = Pick<
  ApiKeyRevokeOptions,
  "configId" | "keyId" | "userId"
>

type ApiKeyContextCommandOptions = ApiOptionValues &
  Pick<ApiKeyContextOptions, "key">

type ProjectListCommandOptions = ApiOptionValues &
  Pick<ProjectListOptions, "organizationId">

type ProjectCreateCommandOptions = ApiOptionValues &
  Pick<ProjectCreateOptions, "description" | "name" | "organizationId" | "slug">

type ProjectGetCommandOptions = ApiOptionValues &
  Pick<ProjectGetOptions, "projectId">

type ProjectUpdateCommandOptions = ApiOptionValues &
  Pick<
    ProjectUpdateOptions,
    "clearDescription" | "description" | "name" | "projectId" | "slug"
  >

type ProjectDeleteCommandOptions = ApiOptionValues &
  Pick<ProjectDeleteOptions, "projectId">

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

function collectValue(value: string, previous: string[]): string[] {
  return [...previous, value]
}

function parseInteger(value: string): number {
  const parsed = Number(value)

  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new InvalidArgumentError("Expected a non-negative integer.")
  }

  return parsed
}

function parsePositiveInteger(value: string): number {
  const parsed = parseInteger(value)

  if (parsed < 1) {
    throw new InvalidArgumentError("Expected a positive integer.")
  }

  return parsed
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    throw new InvalidArgumentError("Expected valid JSON.")
  }
}

function parsePermissions(
  values: string[]
): ApiKeyCreateOptions["permissions"] {
  if (values.length === 0) {
    return undefined
  }

  const permissions: NonNullable<ApiKeyCreateOptions["permissions"]> = {}

  for (const value of values) {
    const [resource, action, extra] = value.split(":")

    if (!resource || !action || extra) {
      throw new InvalidArgumentError(
        "Expected permissions in resource:action format."
      )
    }

    permissions[resource] = [...(permissions[resource] ?? []), action]
  }

  return permissions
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
