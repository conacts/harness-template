import { Effect } from "effect"

import { DocumentsInputError } from "../errors.js"
import { createCsvDocumentParser, csvParserType } from "./csv.js"
import { createMarkdownDocumentParser, markdownParserType } from "./markdown.js"
import { createPlainTextDocumentParser, plainTextParserType } from "./plain-text.js"

export const plainTextContentType = "text/plain"
export const markdownContentTypes = [
  "text/markdown",
  "text/x-markdown",
  "text/md",
  "application/markdown",
] as const
export const csvContentTypes = ["text/csv", "application/csv"] as const
export const uploadedTextContentTypes = [
  plainTextContentType,
  ...markdownContentTypes,
  ...csvContentTypes,
] as const

export type UploadedTextContentType = (typeof uploadedTextContentTypes)[number]

export type CreateUploadedTextDocumentParserInput = {
  readonly contentType: string
  readonly maxChunkCharacters?: number
}

export const createUploadedTextDocumentParserEffect = Effect.fn(
  "documents.parsers.uploadedText.createParser"
)(function* (input: CreateUploadedTextDocumentParserInput) {
  const contentType = normalizeContentType(input.contentType)

  if (contentType === plainTextContentType) {
    return createPlainTextDocumentParser({
      maxChunkCharacters: input.maxChunkCharacters,
      parserType: plainTextParserType,
    })
  }

  if (isMarkdownContentType(contentType)) {
    return createMarkdownDocumentParser({
      maxChunkCharacters: input.maxChunkCharacters,
      parserType: markdownParserType,
    })
  }

  if (isCsvContentType(contentType)) {
    return createCsvDocumentParser({
      maxChunkCharacters: input.maxChunkCharacters,
      parserType: csvParserType,
    })
  }

  return yield* Effect.fail(
    new DocumentsInputError({
      field: "contentType",
      message: "Uploaded text parsing supports text/plain, Markdown, and CSV content types only.",
    })
  )
})

export function normalizeContentType(contentType: string): string {
  return contentType.trim().toLowerCase().split(";")[0]?.trim() ?? ""
}

export function isSupportedUploadedTextContentType(contentType: string): boolean {
  const normalized = normalizeContentType(contentType)

  return (
    normalized === plainTextContentType ||
    isMarkdownContentType(normalized) ||
    isCsvContentType(normalized)
  )
}

function isMarkdownContentType(contentType: string): boolean {
  return markdownContentTypes.some((value) => value === contentType)
}

function isCsvContentType(contentType: string): boolean {
  return csvContentTypes.some((value) => value === contentType)
}
