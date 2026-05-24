import { createHash } from "node:crypto"

import { Effect } from "effect"

import { DocumentsParseResultError } from "../errors.js"
import type { DocumentParseChunk, DocumentParseResult, DocumentParser } from "../parser.js"
import { validateDocumentParseResultEffect } from "../parser.js"
import { normalizePlainTextSource } from "./plain-text.js"

export const csvParserType = "csv"

export type CsvParserOptions = {
  readonly maxChunkCharacters?: number
  readonly parserType?: string
}

const defaultMaxChunkCharacters = 2_000

export function createCsvDocumentParser(options: CsvParserOptions = {}): DocumentParser {
  const parserType = options.parserType ?? csvParserType

  return {
    parserType,
    parseEffect: Effect.fn("documents.parsers.csv.parse")(function* (input) {
      const maxChunkCharacters = yield* normalizeMaxChunkCharactersEffect({
        maxChunkCharacters: options.maxChunkCharacters ?? defaultMaxChunkCharacters,
        parserType,
      })
      const sourceText = normalizePlainTextSource(input.contentText)
      const records = yield* parseCsvRecordsEffect({
        parserType,
        sourceText,
      })
      const result = createCsvParseResult({
        maxChunkCharacters,
        records,
      })

      return yield* validateDocumentParseResultEffect({
        parserType,
        result,
        sourceTextLength: sourceText.length,
      })
    }),
  }
}

type CsvRecord = {
  readonly endOffset: number
  readonly startOffset: number
  readonly values: readonly string[]
}

type ParseCsvRecordsInput = {
  readonly parserType: string
  readonly sourceText: string
}

const parseCsvRecordsEffect = Effect.fn("documents.parsers.csv.parseRecords")(function* (
  input: ParseCsvRecordsInput
) {
  const records: CsvRecord[] = []
  let lineStartOffset = 0

  for (const line of input.sourceText.split("\n")) {
    const lineEndOffset = lineStartOffset + line.length
    const values = yield* parseCsvLineEffect({
      line,
      parserType: input.parserType,
    })

    if (values.some((value) => value.length > 0)) {
      records.push({
        endOffset: lineEndOffset,
        startOffset: lineStartOffset,
        values,
      })
    }

    lineStartOffset = lineEndOffset + 1
  }

  return records
})

type ParseCsvLineInput = {
  readonly line: string
  readonly parserType: string
}

const parseCsvLineEffect = Effect.fn("documents.parsers.csv.parseLine")(function* (
  input: ParseCsvLineInput
) {
  const values: string[] = []
  let cursor = 0
  let current = ""
  let inQuotes = false

  while (cursor < input.line.length) {
    const value = input.line[cursor]

    if (value === '"') {
      if (inQuotes && input.line[cursor + 1] === '"') {
        current += '"'
        cursor += 2
        continue
      }

      inQuotes = !inQuotes
      cursor += 1
      continue
    }

    if (value === "," && !inQuotes) {
      values.push(current.trim())
      current = ""
      cursor += 1
      continue
    }

    current += value
    cursor += 1
  }

  if (inQuotes) {
    return yield* Effect.fail(
      new DocumentsParseResultError({
        field: "contentText",
        message: "CSV parser does not support unterminated quoted fields.",
        parserType: input.parserType,
      })
    )
  }

  values.push(current.trim())

  return values
})

type CreateCsvParseResultInput = {
  readonly maxChunkCharacters: number
  readonly records: readonly CsvRecord[]
}

function createCsvParseResult(input: CreateCsvParseResultInput): DocumentParseResult {
  const chunks: DocumentParseChunk[] = []
  const headers =
    input.records.length > 1 ? normalizeCsvHeaders(input.records[0]?.values ?? []) : []
  const dataRecords = headers.length > 0 ? input.records.slice(1) : input.records

  for (const record of dataRecords) {
    const contentText = createCsvRecordContentText({
      headers,
      values: record.values,
    })

    if (!contentText) {
      continue
    }

    for (const chunkText of splitCsvRecord(contentText, input.maxChunkCharacters)) {
      chunks.push({
        contentHash: createChunkContentHash(chunkText),
        contentText: chunkText,
        sourceSpans: [
          {
            endOffset: record.endOffset,
            spanKind: "text_offset",
            startOffset: record.startOffset,
          },
        ],
        tokenCount: countTokens(chunkText),
      })
    }
  }

  return { chunks }
}

function normalizeCsvHeaders(headers: readonly string[]): string[] {
  return headers.map((header, index) => header.trim() || `Column ${index + 1}`)
}

function createCsvRecordContentText(input: {
  readonly headers: readonly string[]
  readonly values: readonly string[]
}): string {
  const segments: string[] = []
  const count = Math.max(input.headers.length, input.values.length)

  for (let index = 0; index < count; index += 1) {
    const value = input.values[index]?.trim() ?? ""

    if (!value) {
      continue
    }

    const label = input.headers[index] ?? `Column ${index + 1}`
    segments.push(`${label}: ${value}`)
  }

  return segments.join("; ")
}

function splitCsvRecord(contentText: string, maxChunkCharacters: number): string[] {
  if (contentText.length <= maxChunkCharacters) {
    return [contentText]
  }

  const chunks: string[] = []
  let cursor = 0

  while (cursor < contentText.length) {
    const hardEnd = Math.min(cursor + maxChunkCharacters, contentText.length)
    const end =
      hardEnd < contentText.length
        ? chooseWhitespaceAwareSplitEnd(contentText, cursor, hardEnd)
        : hardEnd
    const chunkText = contentText.slice(cursor, end).trim()

    if (chunkText) {
      chunks.push(chunkText)
    }

    cursor = end

    while (cursor < contentText.length && isWhitespace(contentText[cursor])) {
      cursor += 1
    }
  }

  return chunks
}

function chooseWhitespaceAwareSplitEnd(
  contentText: string,
  startOffset: number,
  hardEnd: number
): number {
  for (let offset = hardEnd - 1; offset > startOffset; offset -= 1) {
    if (isWhitespace(contentText[offset]) || contentText[offset] === ";") {
      return offset
    }
  }

  return hardEnd
}

function isWhitespace(value: string | undefined): boolean {
  return value === " " || value === "\t" || value === "\n"
}

function countTokens(contentText: string): number {
  const tokens = contentText.match(/\S+/g)

  return tokens?.length ?? 0
}

function createChunkContentHash(contentText: string): string {
  return createHash("sha256").update(contentText).digest("hex")
}

const normalizeMaxChunkCharactersEffect = Effect.fn(
  "documents.parsers.csv.normalizeMaxChunkCharacters"
)(function* (input: { readonly maxChunkCharacters: number; readonly parserType: string }) {
  if (!Number.isSafeInteger(input.maxChunkCharacters) || input.maxChunkCharacters < 1) {
    return yield* Effect.fail(
      new DocumentsParseResultError({
        field: "maxChunkCharacters",
        message: "CSV parser maxChunkCharacters must be a positive safe integer.",
        parserType: input.parserType,
      })
    )
  }

  return input.maxChunkCharacters
})
