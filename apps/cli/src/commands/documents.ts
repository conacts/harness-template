import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { Effect } from "effect"

import type { CliResult } from "../output.js"
import { type CommandOptions, runApiCommandEffect } from "./shared.js"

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
  return yield* runApiCommandEffect<DocumentResponse>("documents create", "/documents", options, {
    body: {
      description: options.description,
      organizationId: options.organizationId,
      title: options.title,
    },
    method: "POST",
  })
})

const runTextDocumentVersionCreateEffect = Effect.fn("cli.commands.documents.createTextVersion")(
  function* (options: TextDocumentVersionCreateOptions) {
    return yield* runApiCommandEffect<DocumentVersionResponse>(
      "documents create-text-version",
      buildDocumentTextVersionPath(options.documentId),
      options,
      {
        body: {
          contentText: options.contentText,
          organizationId: options.organizationId,
          originalFilename: options.originalFilename,
        },
        method: "POST",
      }
    )
  }
)

const runTextDocumentUploadReserveEffect = Effect.fn("cli.commands.documents.reserveTextUpload")(
  function* (options: TextDocumentUploadReserveOptions) {
    return yield* runApiCommandEffect<ReserveTextDocumentUploadResponse>(
      "documents reserve-text-upload",
      buildDocumentTextUploadReservePath(options.documentId),
      options,
      {
        body: {
          byteSize: options.byteSize,
          checksumSha256: options.checksumSha256,
          contentType: options.contentType,
          organizationId: options.organizationId,
          originalFilename: options.originalFilename,
        },
        method: "POST",
      }
    )
  }
)

const runUploadedTextDocumentVersionCreateEffect = Effect.fn(
  "cli.commands.documents.createUploadedTextVersion"
)(function* (options: UploadedTextDocumentVersionCreateOptions) {
  return yield* runApiCommandEffect<UploadedTextDocumentVersionResponse>(
    "documents create-uploaded-text-version",
    buildDocumentTextUploadPath(options.documentId),
    options,
    {
      body: {
        contentText: options.contentText,
        contentType: options.contentType,
        organizationId: options.organizationId,
        originalFilename: options.originalFilename,
      },
      method: "POST",
    }
  )
})

const runUploadedTextDocumentVersionFinalizeEffect = Effect.fn(
  "cli.commands.documents.finalizeUploadedTextVersion"
)(function* (options: UploadedTextDocumentVersionFinalizeOptions) {
  return yield* runApiCommandEffect<UploadedTextDocumentVersionResponse>(
    "documents finalize-uploaded-text-version",
    buildDocumentTextUploadFinalizePath(options.documentId),
    options,
    {
      body: {
        organizationId: options.organizationId,
        storageObjectId: options.storageObjectId,
      },
      method: "POST",
    }
  )
})

const runTextDocumentVersionParseEffect = Effect.fn("cli.commands.documents.parseTextVersion")(
  function* (options: TextDocumentVersionParseOptions) {
    return yield* runApiCommandEffect<ParseTextDocumentVersionResponse>(
      "documents parse-text-version",
      buildTextVersionParsePath(options.documentVersionId),
      options,
      {
        body: {
          contentText: options.contentText,
          maxChunkCharacters: options.maxChunkCharacters,
          organizationId: options.organizationId,
        },
        method: "POST",
      }
    )
  }
)

const runUploadedTextDocumentVersionParseEffect = Effect.fn(
  "cli.commands.documents.parseUploadedTextVersion"
)(function* (options: UploadedTextDocumentVersionParseOptions) {
  return yield* runApiCommandEffect<ParseTextDocumentVersionResponse>(
    "documents parse-uploaded-text-version",
    buildUploadedTextVersionParsePath(options.documentVersionId),
    options,
    {
      body: {
        maxChunkCharacters: options.maxChunkCharacters,
        organizationId: options.organizationId,
      },
      method: "POST",
    }
  )
})

const runDocumentChunkListEffect = Effect.fn("cli.commands.documents.listChunks")(function* (
  options: DocumentChunkListOptions
) {
  return yield* runApiCommandEffect<DocumentChunkListResponse>(
    "documents list-chunks",
    buildDocumentChunksPath(options),
    options
  )
})

function buildDocumentTextVersionPath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/text`
}

function buildDocumentTextUploadReservePath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/uploads/text/reserve`
}

function buildDocumentTextUploadPath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/uploads/text`
}

function buildDocumentTextUploadFinalizePath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/uploads/text/finalize`
}

function buildTextVersionParsePath(documentVersionId: string): string {
  return `/documents/versions/${encodeURIComponent(documentVersionId)}/parse/text`
}

function buildUploadedTextVersionParsePath(documentVersionId: string): string {
  return `/documents/versions/${encodeURIComponent(documentVersionId)}/parse/uploaded-text`
}

function buildDocumentChunksPath(options: DocumentChunkListOptions): string {
  const query = new URLSearchParams({
    organizationId: options.organizationId,
  })

  if (options.limit !== undefined) {
    query.set("limit", String(options.limit))
  }

  return `/documents/versions/${encodeURIComponent(options.documentVersionId)}/chunks?${query}`
}
