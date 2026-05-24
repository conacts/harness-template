import { createHash } from "node:crypto"

import { Effect } from "effect"

import { DocumentsParseResultError } from "../errors.js"
import type { DocumentParseChunk, DocumentParseResult, DocumentParser } from "../parser.js"
import { validateDocumentParseResultEffect } from "../parser.js"
import { normalizePlainTextSource } from "./plain-text.js"

export const markdownParserType = "markdown"

export type MarkdownParserOptions = {
  readonly maxChunkCharacters?: number
  readonly parserType?: string
}

const defaultMaxChunkCharacters = 2_000

export function createMarkdownDocumentParser(options: MarkdownParserOptions = {}): DocumentParser {
  const parserType = options.parserType ?? markdownParserType

  return {
    parserType,
    parseEffect: Effect.fn("documents.parsers.markdown.parse")(function* (input) {
      const maxChunkCharacters = yield* normalizeMaxChunkCharactersEffect({
        maxChunkCharacters: options.maxChunkCharacters ?? defaultMaxChunkCharacters,
        parserType,
      })
      const sourceText = normalizePlainTextSource(input.contentText)
      const result = createMarkdownParseResult({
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

type CreateMarkdownParseResultInput = {
  readonly maxChunkCharacters: number
  readonly sourceText: string
}

function createMarkdownParseResult(input: CreateMarkdownParseResultInput): DocumentParseResult {
  const chunks: DocumentParseChunk[] = []

  for (const block of createMarkdownBlockRanges(input.sourceText)) {
    const normalized = normalizeMarkdownBlock(
      input.sourceText.slice(block.startOffset, block.endOffset)
    )

    if (!normalized) {
      continue
    }

    for (const contentText of splitMarkdownBlock(normalized, input.maxChunkCharacters)) {
      chunks.push({
        contentHash: createChunkContentHash(contentText),
        contentText,
        sourceSpans: [
          {
            endOffset: block.endOffset,
            spanKind: "text_offset",
            startOffset: block.startOffset,
          },
        ],
        tokenCount: countTokens(contentText),
      })
    }
  }

  return { chunks }
}

type TextRange = {
  readonly endOffset: number
  readonly startOffset: number
}

function createMarkdownBlockRanges(sourceText: string): TextRange[] {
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

  while (normalizedStart < normalizedEnd && isWhitespace(sourceText[normalizedStart])) {
    normalizedStart += 1
  }

  while (normalizedEnd > normalizedStart && isWhitespace(sourceText[normalizedEnd - 1])) {
    normalizedEnd -= 1
  }

  if (normalizedStart < normalizedEnd) {
    ranges.push({
      endOffset: normalizedEnd,
      startOffset: normalizedStart,
    })
  }
}

function normalizeMarkdownBlock(blockText: string): string {
  const lines = blockText
    .split("\n")
    .map(normalizeMarkdownLine)
    .filter((line) => line.length > 0)

  return lines.join("\n").trim()
}

function normalizeMarkdownLine(line: string): string {
  const withoutBlockSyntax = line
    .trim()
    .replace(/^#{1,6}\s+/, "")
    .replace(/^>\s?/, "")
    .replace(/^[-*+]\s+/, "")
    .replace(/^\d+[.)]\s+/, "")
    .replace(/^```+\s*/, "")

  return normalizeInlineMarkdown(withoutBlockSyntax).trim()
}

function normalizeInlineMarkdown(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
}

function splitMarkdownBlock(contentText: string, maxChunkCharacters: number): string[] {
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
    if (isWhitespace(contentText[offset])) {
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
  "documents.parsers.markdown.normalizeMaxChunkCharacters"
)(function* (input: { readonly maxChunkCharacters: number; readonly parserType: string }) {
  if (!Number.isSafeInteger(input.maxChunkCharacters) || input.maxChunkCharacters < 1) {
    return yield* Effect.fail(
      new DocumentsParseResultError({
        field: "maxChunkCharacters",
        message: "Markdown parser maxChunkCharacters must be a positive safe integer.",
        parserType: input.parserType,
      })
    )
  }

  return input.maxChunkCharacters
})
