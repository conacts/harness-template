import {
  runDocumentChunkList,
  runDocumentCreate,
  runTextDocumentUploadReserve,
  runTextDocumentVersionCreate,
  runTextDocumentVersionParse,
  runUploadedTextDocumentVersionCreate,
  runUploadedTextDocumentVersionFinalize,
  runUploadedTextDocumentVersionParse,
  type DocumentChunkListOptions,
  type DocumentCreateOptions,
  type TextDocumentUploadReserveOptions,
  type TextDocumentVersionCreateOptions,
  type TextDocumentVersionParseOptions,
  type UploadedTextDocumentVersionCreateOptions,
  type UploadedTextDocumentVersionFinalizeOptions,
  type UploadedTextDocumentVersionParseOptions,
} from "../commands.js"
import {
  addApiOptions,
  parseInteger,
  parsePositiveInteger,
  resolveCommandOptions,
  type ApiOptionValues,
  type CommandRegistrationContext,
  writeResult,
} from "./shared.js"

export function registerDocumentCommands(context: CommandRegistrationContext): void {
  const { commandOptions, program, stdout } = context
  const documents = program
    .command("documents")
    .description("Exercise document lifecycle routes through the API.")

  addApiOptions(documents.command("create"))
    .description("Create a document shell through the API.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--title <title>", "Document title.")
    .option("--description <description>", "Document description.")
    .action(async (options: DocumentCreateCommandOptions) => {
      await writeResult(
        runDocumentCreate({
          ...resolveCommandOptions(commandOptions, program, options),
          description: options.description,
          organizationId: options.organizationId,
          title: options.title,
        }),
        stdout
      )
    })

  addApiOptions(documents.command("create-text-version"))
    .description("Create pasted-text document version metadata through the API.")
    .requiredOption("--document-id <id>", "Document id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--content-text <text>", "Pasted text content.")
    .option("--original-filename <filename>", "Original filename.")
    .action(async (options: TextDocumentVersionCreateCommandOptions) => {
      await writeResult(
        runTextDocumentVersionCreate({
          ...resolveCommandOptions(commandOptions, program, options),
          contentText: options.contentText,
          documentId: options.documentId,
          organizationId: options.organizationId,
          originalFilename: options.originalFilename,
        }),
        stdout
      )
    })

  addApiOptions(documents.command("reserve-text-upload"))
    .description("Reserve storage metadata for uploaded text through the API.")
    .requiredOption("--document-id <id>", "Document id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--byte-size <bytes>", "Expected byte size.", parseInteger)
    .option("--checksum-sha256 <checksum>", "Expected SHA-256 checksum.")
    .option("--content-type <type>", "Text-family content type.")
    .option("--original-filename <filename>", "Original filename.")
    .action(async (options: TextDocumentUploadReserveCommandOptions) => {
      await writeResult(
        runTextDocumentUploadReserve({
          ...resolveCommandOptions(commandOptions, program, options),
          byteSize: options.byteSize,
          checksumSha256: options.checksumSha256,
          contentType: options.contentType,
          documentId: options.documentId,
          organizationId: options.organizationId,
          originalFilename: options.originalFilename,
        }),
        stdout
      )
    })

  addApiOptions(documents.command("create-uploaded-text-version"))
    .description("Create an upload-backed text document version through the API.")
    .requiredOption("--document-id <id>", "Document id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--content-text <text>", "Uploaded text content.")
    .option("--content-type <type>", "Text-family content type.")
    .option("--original-filename <filename>", "Original filename.")
    .action(async (options: UploadedTextDocumentVersionCreateCommandOptions) => {
      await writeResult(
        runUploadedTextDocumentVersionCreate({
          ...resolveCommandOptions(commandOptions, program, options),
          contentText: options.contentText,
          contentType: options.contentType,
          documentId: options.documentId,
          organizationId: options.organizationId,
          originalFilename: options.originalFilename,
        }),
        stdout
      )
    })

  addApiOptions(documents.command("finalize-uploaded-text-version"))
    .description("Finalize an available uploaded text storage object through the API.")
    .requiredOption("--document-id <id>", "Document id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--storage-object-id <id>", "Storage object id.")
    .action(async (options: UploadedTextDocumentVersionFinalizeCommandOptions) => {
      await writeResult(
        runUploadedTextDocumentVersionFinalize({
          ...resolveCommandOptions(commandOptions, program, options),
          documentId: options.documentId,
          organizationId: options.organizationId,
          storageObjectId: options.storageObjectId,
        }),
        stdout
      )
    })

  addApiOptions(documents.command("parse-text-version"))
    .description("Parse a pasted-text document version through the API.")
    .requiredOption("--document-version-id <id>", "Document version id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--content-text <text>", "Pasted text content.")
    .option("--max-chunk-characters <count>", "Maximum characters per chunk.", parsePositiveInteger)
    .action(async (options: TextDocumentVersionParseCommandOptions) => {
      await writeResult(
        runTextDocumentVersionParse({
          ...resolveCommandOptions(commandOptions, program, options),
          contentText: options.contentText,
          documentVersionId: options.documentVersionId,
          maxChunkCharacters: options.maxChunkCharacters,
          organizationId: options.organizationId,
        }),
        stdout
      )
    })

  addApiOptions(documents.command("parse-uploaded-text-version"))
    .description("Parse an upload-backed text document version through the API.")
    .requiredOption("--document-version-id <id>", "Document version id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .option("--max-chunk-characters <count>", "Maximum characters per chunk.", parsePositiveInteger)
    .action(async (options: UploadedTextDocumentVersionParseCommandOptions) => {
      await writeResult(
        runUploadedTextDocumentVersionParse({
          ...resolveCommandOptions(commandOptions, program, options),
          documentVersionId: options.documentVersionId,
          maxChunkCharacters: options.maxChunkCharacters,
          organizationId: options.organizationId,
        }),
        stdout
      )
    })

  addApiOptions(documents.command("list-chunks"))
    .description("List chunks for a parsed document version through the API.")
    .requiredOption("--document-version-id <id>", "Document version id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .option("--limit <count>", "Maximum chunks to return.", parsePositiveInteger)
    .action(async (options: DocumentChunkListCommandOptions) => {
      await writeResult(
        runDocumentChunkList({
          ...resolveCommandOptions(commandOptions, program, options),
          documentVersionId: options.documentVersionId,
          limit: options.limit,
          organizationId: options.organizationId,
        }),
        stdout
      )
    })
}

type DocumentCreateCommandOptions = ApiOptionValues &
  Pick<DocumentCreateOptions, "description" | "organizationId" | "title">

type TextDocumentVersionCreateCommandOptions = ApiOptionValues &
  Pick<
    TextDocumentVersionCreateOptions,
    "contentText" | "documentId" | "organizationId" | "originalFilename"
  >

type TextDocumentUploadReserveCommandOptions = ApiOptionValues &
  Pick<
    TextDocumentUploadReserveOptions,
    | "byteSize"
    | "checksumSha256"
    | "contentType"
    | "documentId"
    | "organizationId"
    | "originalFilename"
  >

type UploadedTextDocumentVersionCreateCommandOptions = ApiOptionValues &
  Pick<
    UploadedTextDocumentVersionCreateOptions,
    "contentText" | "contentType" | "documentId" | "organizationId" | "originalFilename"
  >

type UploadedTextDocumentVersionFinalizeCommandOptions = ApiOptionValues &
  Pick<
    UploadedTextDocumentVersionFinalizeOptions,
    "documentId" | "organizationId" | "storageObjectId"
  >

type TextDocumentVersionParseCommandOptions = ApiOptionValues &
  Pick<
    TextDocumentVersionParseOptions,
    "contentText" | "documentVersionId" | "maxChunkCharacters" | "organizationId"
  >

type UploadedTextDocumentVersionParseCommandOptions = ApiOptionValues &
  Pick<
    UploadedTextDocumentVersionParseOptions,
    "documentVersionId" | "maxChunkCharacters" | "organizationId"
  >

type DocumentChunkListCommandOptions = ApiOptionValues &
  Pick<DocumentChunkListOptions, "documentVersionId" | "limit" | "organizationId">
