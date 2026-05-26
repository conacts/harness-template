import { InvalidArgumentError } from "commander"

import {
  runExportComplete,
  runExportCreate,
  runExportFail,
  runExportGet,
  runExportList,
  type ExportCompleteOptions,
  type ExportCreateOptions,
  type ExportFailOptions,
  type ExportGetOptions,
  type ExportListOptions,
} from "../commands.js"
import {
  addApiOptions,
  parseInteger,
  parseJson,
  parsePositiveInteger,
  resolveCommandOptions,
  type ApiOptionValues,
  type CommandRegistrationContext,
  writeResult,
} from "./shared.js"

export function registerExportCommands(context: CommandRegistrationContext): void {
  const { commandOptions, program, stdout } = context
  const exports = program.command("exports").description("Exercise export lifecycle routes.")

  addApiOptions(exports.command("create"))
    .description("Create a storage-backed export artifact through the API.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--source-resource-type <type>", "Source resource type.")
    .requiredOption("--source-resource-id <id>", "Source resource id.")
    .requiredOption("--title <title>", "Export artifact title.")
    .requiredOption("--format <format>", "Export format: json or markdown.", parseExportFormat)
    .option("--workspace-id <id>", "Workspace id.")
    .option("--created-by-user-id <id>", "User id to record as creator.")
    .option("--file-name <name>", "Stored file name.")
    .option("--metadata-json <json>", "Metadata JSON object.", parseJson)
    .option("--input-json <json>", "JSON export input.", parseJson)
    .option("--body <markdown>", "Markdown export body.")
    .option("--markdown-title <title>", "Markdown document title.")
    .action(async (options: ExportCreateCommandOptions) => {
      await writeResult(
        runExportCreate({
          ...resolveCommandOptions(commandOptions, program, options),
          createdByUserId: options.createdByUserId,
          fileName: options.fileName,
          format: options.format,
          inputJson: options.inputJson,
          markdownBody: options.body,
          markdownTitle: options.markdownTitle,
          metadataJson: options.metadataJson,
          organizationId: options.organizationId,
          sourceResourceId: options.sourceResourceId,
          sourceResourceType: options.sourceResourceType,
          title: options.title,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(exports.command("list"))
    .description("List export artifacts through the API.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .option("--workspace-id <id>", "Workspace id.")
    .option("--limit <count>", "Maximum exports to return.", parsePositiveInteger)
    .action(async (options: ExportListCommandOptions) => {
      await writeResult(
        runExportList({
          ...resolveCommandOptions(commandOptions, program, options),
          limit: options.limit,
          organizationId: options.organizationId,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(exports.command("get"))
    .description("Get an export artifact through the API.")
    .requiredOption("--export-id <id>", "Export artifact id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .action(async (options: ExportGetCommandOptions) => {
      await writeResult(
        runExportGet({
          ...resolveCommandOptions(commandOptions, program, options),
          exportId: options.exportId,
          organizationId: options.organizationId,
        }),
        stdout
      )
    })

  addApiOptions(exports.command("complete"))
    .description("Complete a pending export artifact through the API.")
    .requiredOption("--export-id <id>", "Export artifact id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--storage-object-id <id>", "Storage object id.")
    .requiredOption("--checksum-sha256 <checksum>", "Completed artifact SHA-256 checksum.")
    .requiredOption("--byte-size <bytes>", "Completed artifact byte size.", parseInteger)
    .option("--completed-at <datetime>", "Completion timestamp.")
    .action(async (options: ExportCompleteCommandOptions) => {
      await writeResult(
        runExportComplete({
          ...resolveCommandOptions(commandOptions, program, options),
          byteSize: options.byteSize,
          checksumSha256: options.checksumSha256,
          completedAt: options.completedAt,
          exportId: options.exportId,
          organizationId: options.organizationId,
          storageObjectId: options.storageObjectId,
        }),
        stdout
      )
    })

  addApiOptions(exports.command("fail"))
    .description("Mark a pending export artifact failed through the API.")
    .requiredOption("--export-id <id>", "Export artifact id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--error-message <message>", "Failure message.")
    .option("--error-code <code>", "Failure code.")
    .option("--failed-at <datetime>", "Failure timestamp.")
    .action(async (options: ExportFailCommandOptions) => {
      await writeResult(
        runExportFail({
          ...resolveCommandOptions(commandOptions, program, options),
          errorCode: options.errorCode,
          errorMessage: options.errorMessage,
          exportId: options.exportId,
          failedAt: options.failedAt,
          organizationId: options.organizationId,
        }),
        stdout
      )
    })
}

type ExportCreateCommandOptions = ApiOptionValues &
  Pick<
    ExportCreateOptions,
    | "createdByUserId"
    | "fileName"
    | "format"
    | "inputJson"
    | "markdownTitle"
    | "metadataJson"
    | "organizationId"
    | "sourceResourceId"
    | "sourceResourceType"
    | "title"
    | "workspaceId"
  > & {
    body?: string
  }

type ExportListCommandOptions = ApiOptionValues &
  Pick<ExportListOptions, "limit" | "organizationId" | "workspaceId">

type ExportGetCommandOptions = ApiOptionValues &
  Pick<ExportGetOptions, "exportId" | "organizationId">

type ExportCompleteCommandOptions = ApiOptionValues &
  Pick<
    ExportCompleteOptions,
    | "byteSize"
    | "checksumSha256"
    | "completedAt"
    | "exportId"
    | "organizationId"
    | "storageObjectId"
  >

type ExportFailCommandOptions = ApiOptionValues &
  Pick<ExportFailOptions, "errorCode" | "errorMessage" | "exportId" | "failedAt" | "organizationId">

function parseExportFormat(value: string): ExportCreateOptions["format"] {
  if (value === "json" || value === "markdown") {
    return value
  }

  throw new InvalidArgumentError("Expected format to be json or markdown.")
}
