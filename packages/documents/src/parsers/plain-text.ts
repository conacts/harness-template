import { createHash } from "node:crypto"

import { Effect } from "effect"

import { DocumentsParseResultError } from "../errors.js"
import type { DocumentParseChunk, DocumentParseResult, DocumentParser } from "../parser.js"
import { validateDocumentParseResultEffect } from "../parser.js"

export const plainTextParserType = "plain_text"

export type PlainTextParserOptions = {
  readonly maxChunkCharacters?: number
  readonly parserType?: string
}

const defaultMaxChunkCharacters = 2_000

export function createPlainTextDocumentParser(
  options: PlainTextParserOptions = {}
): DocumentParser {
  const parserType = options.parserType ?? plainTextParserType

  return {
    parserType,
    parseEffect: Effect.fn("documents.parsers.plainText.parse")(function* (input) {
      const maxChunkCharacters = yield* normalizeMaxChunkCharactersEffect({
        maxChunkCharacters: options.maxChunkCharacters ?? defaultMaxChunkCharacters,
        parserType,
      })
      const sourceText = normalizePlainTextSource(input.contentText)
      const result = createPlainTextParseResult({
        maxChunkCharacters,
        sourceText,
      })

      return yield* validateDocumentParseResultEffect({
        parserType,
        result,
        sourceTextLength: sourceText.length,
      })
    }),
  }
}

export function normalizePlainTextSource(contentText: string): string {
  return contentText.replaceAll("\r\n", "\n").replaceAll("\r", "\n")
}

type CreatePlainTextParseResultInput = {
  readonly maxChunkCharacters: number
  readonly sourceText: string
}

function createPlainTextParseResult(input: CreatePlainTextParseResultInput): DocumentParseResult {
  const chunks: DocumentParseChunk[] = []

  for (const paragraph of createParagraphRanges(input.sourceText)) {
    chunks.push(...createChunksForTextRange(input.sourceText, paragraph, input.maxChunkCharacters))
  }

  return { chunks }
}

type TextRange = {
  readonly endOffset: number
  readonly startOffset: number
}

function createParagraphRanges(sourceText: string): TextRange[] {
  const ranges: TextRange[] = []
  const blankLineSeparator = /\n[ \t]*\n+/g
  let startOffset = 0

  for (const match of sourceText.matchAll(blankLineSeparator)) {
    const separatorStart = match.index

    if (separatorStart === undefined) {
      continue
    }

    appendTrimmedRange(ranges, sourceText, startOffset, separatorStart)
    startOffset = separatorStart + match[0].length
  }

  appendTrimmedRange(ranges, sourceText, startOffset, sourceText.length)

  return ranges
}

function appendTrimmedRange(
  ranges: TextRange[],
  sourceText: string,
  startOffset: number,
  endOffset: number
) {
  let normalizedStart = startOffset
  let normalizedEnd = endOffset

  while (normalizedStart < normalizedEnd && isPlainTextWhitespace(sourceText[normalizedStart])) {
    normalizedStart += 1
  }

  while (normalizedEnd > normalizedStart && isPlainTextWhitespace(sourceText[normalizedEnd - 1])) {
    normalizedEnd -= 1
  }

  if (normalizedStart < normalizedEnd) {
    ranges.push({
      endOffset: normalizedEnd,
      startOffset: normalizedStart,
    })
  }
}

function createChunksForTextRange(
  sourceText: string,
  range: TextRange,
  maxChunkCharacters: number
): DocumentParseChunk[] {
  const chunks: DocumentParseChunk[] = []
  let cursor = range.startOffset

  while (cursor < range.endOffset) {
    cursor = skipLeadingWhitespace(sourceText, cursor, range.endOffset)

    if (cursor >= range.endOffset) {
      break
    }

    const hardEnd = Math.min(cursor + maxChunkCharacters, range.endOffset)
    const splitEnd =
      hardEnd < range.endOffset
        ? chooseWhitespaceAwareSplitEnd(sourceText, cursor, hardEnd)
        : hardEnd
    const chunkEnd = trimTrailingWhitespace(sourceText, cursor, splitEnd)

    if (chunkEnd > cursor) {
      const contentText = sourceText.slice(cursor, chunkEnd)

      chunks.push({
        contentHash: createChunkContentHash(contentText),
        contentText,
        sourceSpans: [
          {
            endOffset: chunkEnd,
            spanKind: "text_offset",
            startOffset: cursor,
          },
        ],
        tokenCount: countPlainTextTokens(contentText),
      })
    }

    cursor = splitEnd
  }

  return chunks
}

function chooseWhitespaceAwareSplitEnd(
  sourceText: string,
  startOffset: number,
  hardEnd: number
): number {
  const whitespaceOffset = findLastWhitespaceOffset(sourceText, startOffset + 1, hardEnd)

  if (whitespaceOffset > startOffset) {
    return whitespaceOffset
  }

  return hardEnd
}

function findLastWhitespaceOffset(
  sourceText: string,
  startOffset: number,
  endOffset: number
): number {
  for (let offset = endOffset - 1; offset >= startOffset; offset -= 1) {
    if (isPlainTextWhitespace(sourceText[offset])) {
      return offset
    }
  }

  return -1
}

function skipLeadingWhitespace(sourceText: string, startOffset: number, endOffset: number): number {
  let offset = startOffset

  while (offset < endOffset && isPlainTextWhitespace(sourceText[offset])) {
    offset += 1
  }

  return offset
}

function trimTrailingWhitespace(
  sourceText: string,
  startOffset: number,
  endOffset: number
): number {
  let offset = endOffset

  while (offset > startOffset && isPlainTextWhitespace(sourceText[offset - 1])) {
    offset -= 1
  }

  return offset
}

function isPlainTextWhitespace(value: string | undefined): boolean {
  return value === " " || value === "\t" || value === "\n"
}

function countPlainTextTokens(contentText: string): number {
  const tokens = contentText.match(/\S+/g)

  return tokens?.length ?? 0
}

function createChunkContentHash(contentText: string): string {
  return createHash("sha256").update(contentText).digest("hex")
}

const normalizeMaxChunkCharactersEffect = Effect.fn(
  "documents.parsers.plainText.normalizeMaxChunkCharacters"
)(function* (input: { readonly maxChunkCharacters: number; readonly parserType: string }) {
  if (!Number.isSafeInteger(input.maxChunkCharacters) || input.maxChunkCharacters < 1) {
    return yield* Effect.fail(
      new DocumentsParseResultError({
        field: "maxChunkCharacters",
        message: "Plain text parser maxChunkCharacters must be a positive safe integer.",
        parserType: input.parserType,
      })
    )
  }

  return input.maxChunkCharacters
})
