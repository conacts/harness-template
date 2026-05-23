import {
  runApiKeyContext,
  runApiKeyCreate,
  runApiKeyList,
  runApiKeyRevoke,
  type ApiKeyContextOptions,
  type ApiKeyListOptions,
  type ApiKeyRevokeOptions,
} from "../commands.js"
import {
  addApiOptions,
  collectValue,
  parseInteger,
  parseJson,
  parsePermissions,
  parsePositiveInteger,
  resolveCommandOptions,
  type ApiOptionValues,
  type CommandRegistrationContext,
  writeResult,
} from "./shared.js"

export function registerApiKeyCommands(context: CommandRegistrationContext): void {
  const { commandOptions, program, stdout } = context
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
    .option("--expires-in <seconds>", "Expiration in seconds.", parsePositiveInteger)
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
    .requiredOption("--config-id <id>", "Better Auth API key config id.")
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

type ApiKeyRevokeCommandOptions = Pick<ApiKeyRevokeOptions, "configId" | "keyId" | "userId">

type ApiKeyContextCommandOptions = ApiOptionValues & Pick<ApiKeyContextOptions, "key">
