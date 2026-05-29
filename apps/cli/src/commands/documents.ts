import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { Effect } from "effect"

import type { CliResult } from "../output.js"
import { type CommandOptions, runApiOperationCommandEffect } from "./shared.js"

export type DocumentResponse = OperationResponse<"createDocument", 201>

export type DocumentVersionResponse = OperationResponse<"createTextDocumentVersion", 201>

export type ReserveTextDocumentUploadResponse = OperationResponse<"reserveTextDocumentUpload", 201>

export type UploadedTextDocumentVersionResponse = OperationResponse<
  "createUploadedTextDocumentVersion",
  201
>

export type ParseTextDocumentVersionResponse = OperationResponse<"parseTextDocumentVersion", 200>

export type DocumentChunkListResponse = OperationResponse<"listDocumentVersionChunks", 200>

export type DocumentCreateOptions = CommandOptions & OperationRequestBody<"createDocument">

export type TextDocumentVersionCreateOptions = CommandOptions &
  OperationPathParams<"createTextDocumentVersion"> &
  OperationRequestBody<"createTextDocumentVersion">

export type TextDocumentUploadReserveOptions = CommandOptions &
  OperationPathParams<"reserveTextDocumentUpload"> &
  OperationRequestBody<"reserveTextDocumentUpload">

export type UploadedTextDocumentVersionCreateOptions = CommandOptions &
  OperationPathParams<"createUploadedTextDocumentVersion"> &
  OperationRequestBody<"createUploadedTextDocumentVersion">

export type UploadedTextDocumentVersionFinalizeOptions = CommandOptions &
  OperationPathParams<"finalizeUploadedTextDocumentVersion"> &
  OperationRequestBody<"finalizeUploadedTextDocumentVersion">

export type TextDocumentVersionParseOptions = CommandOptions &
  OperationPathParams<"parseTextDocumentVersion"> &
  OperationRequestBody<"parseTextDocumentVersion">

export type UploadedTextDocumentVersionParseOptions = CommandOptions &
  OperationPathParams<"parseUploadedTextDocumentVersion"> &
  OperationRequestBody<"parseUploadedTextDocumentVersion">

export type DocumentChunkListOptions = CommandOptions &
  OperationPathParams<"listDocumentVersionChunks"> &
  OperationQuery<"listDocumentVersionChunks">

export function runDocumentCreate(
  options: DocumentCreateOptions
): Promise<CliResult<DocumentResponse>> {
  return Effect.runPromise(runDocumentCreateEffect(options))
}

export function runTextDocumentVersionCreate(
  options: TextDocumentVersionCreateOptions
): Promise<CliResult<DocumentVersionResponse>> {
  return Effect.runPromise(runTextDocumentVersionCreateEffect(options))
}

export function runTextDocumentUploadReserve(
  options: TextDocumentUploadReserveOptions
): Promise<CliResult<ReserveTextDocumentUploadResponse>> {
  return Effect.runPromise(runTextDocumentUploadReserveEffect(options))
}

export function runUploadedTextDocumentVersionCreate(
  options: UploadedTextDocumentVersionCreateOptions
): Promise<CliResult<UploadedTextDocumentVersionResponse>> {
  return Effect.runPromise(runUploadedTextDocumentVersionCreateEffect(options))
}

export function runUploadedTextDocumentVersionFinalize(
  options: UploadedTextDocumentVersionFinalizeOptions
): Promise<CliResult<UploadedTextDocumentVersionResponse>> {
  return Effect.runPromise(runUploadedTextDocumentVersionFinalizeEffect(options))
}

export function runTextDocumentVersionParse(
  options: TextDocumentVersionParseOptions
): Promise<CliResult<ParseTextDocumentVersionResponse>> {
  return Effect.runPromise(runTextDocumentVersionParseEffect(options))
}

export function runUploadedTextDocumentVersionParse(
  options: UploadedTextDocumentVersionParseOptions
): Promise<CliResult<ParseTextDocumentVersionResponse>> {
  return Effect.runPromise(runUploadedTextDocumentVersionParseEffect(options))
}

export function runDocumentChunkList(
  options: DocumentChunkListOptions
): Promise<CliResult<DocumentChunkListResponse>> {
  return Effect.runPromise(runDocumentChunkListEffect(options))
}

const runDocumentCreateEffect = Effect.fn("cli.commands.documents.create")(function* (
  options: DocumentCreateOptions
) {
  return yield* runApiOperationCommandEffect<DocumentResponse>(
    "documents create",
    options,
    (client) =>
      client.documents.createEffect({
        description: options.description,
        organizationId: options.organizationId,
        title: options.title,
      })
  )
})

const runTextDocumentVersionCreateEffect = Effect.fn("cli.commands.documents.createTextVersion")(
  function* (options: TextDocumentVersionCreateOptions) {
    return yield* runApiOperationCommandEffect<DocumentVersionResponse>(
      "documents create-text-version",
      options,
      (client) =>
        client.documents.createTextVersionEffect({
          documentId: options.documentId,
          contentText: options.contentText,
          organizationId: options.organizationId,
          originalFilename: options.originalFilename,
        })
    )
  }
)

const runTextDocumentUploadReserveEffect = Effect.fn("cli.commands.documents.reserveTextUpload")(
  function* (options: TextDocumentUploadReserveOptions) {
    return yield* runApiOperationCommandEffect<ReserveTextDocumentUploadResponse>(
      "documents reserve-text-upload",
      options,
      (client) =>
        client.documents.reserveTextUploadEffect({
          documentId: options.documentId,
          byteSize: options.byteSize,
          checksumSha256: options.checksumSha256,
          contentType: options.contentType,
          organizationId: options.organizationId,
          originalFilename: options.originalFilename,
        })
    )
  }
)

const runUploadedTextDocumentVersionCreateEffect = Effect.fn(
  "cli.commands.documents.createUploadedTextVersion"
)(function* (options: UploadedTextDocumentVersionCreateOptions) {
  return yield* runApiOperationCommandEffect<UploadedTextDocumentVersionResponse>(
    "documents create-uploaded-text-version",
    options,
    (client) =>
      client.documents.createUploadedTextVersionEffect({
        documentId: options.documentId,
        contentText: options.contentText,
        contentType: options.contentType,
        organizationId: options.organizationId,
        originalFilename: options.originalFilename,
      })
  )
})

const runUploadedTextDocumentVersionFinalizeEffect = Effect.fn(
  "cli.commands.documents.finalizeUploadedTextVersion"
)(function* (options: UploadedTextDocumentVersionFinalizeOptions) {
  return yield* runApiOperationCommandEffect<UploadedTextDocumentVersionResponse>(
    "documents finalize-uploaded-text-version",
    options,
    (client) =>
      client.documents.finalizeUploadedTextVersionEffect({
        documentId: options.documentId,
        organizationId: options.organizationId,
        storageObjectId: options.storageObjectId,
      })
  )
})

const runTextDocumentVersionParseEffect = Effect.fn("cli.commands.documents.parseTextVersion")(
  function* (options: TextDocumentVersionParseOptions) {
    return yield* runApiOperationCommandEffect<ParseTextDocumentVersionResponse>(
      "documents parse-text-version",
      options,
      (client) =>
        client.documents.parseTextVersionEffect({
          documentVersionId: options.documentVersionId,
          contentText: options.contentText,
          maxChunkCharacters: options.maxChunkCharacters,
          organizationId: options.organizationId,
        })
    )
  }
)

const runUploadedTextDocumentVersionParseEffect = Effect.fn(
  "cli.commands.documents.parseUploadedTextVersion"
)(function* (options: UploadedTextDocumentVersionParseOptions) {
  return yield* runApiOperationCommandEffect<ParseTextDocumentVersionResponse>(
    "documents parse-uploaded-text-version",
    options,
    (client) =>
      client.documents.parseUploadedTextVersionEffect({
        documentVersionId: options.documentVersionId,
        maxChunkCharacters: options.maxChunkCharacters,
        organizationId: options.organizationId,
      })
  )
})

const runDocumentChunkListEffect = Effect.fn("cli.commands.documents.listChunks")(function* (
  options: DocumentChunkListOptions
) {
  return yield* runApiOperationCommandEffect<DocumentChunkListResponse>(
    "documents list-chunks",
    options,
    (client) =>
      client.documents.listChunksEffect({
        documentVersionId: options.documentVersionId,
        organizationId: options.organizationId,
        limit: options.limit,
      })
  )
})
