import { Effect } from "effect"

import type { DocumentSourceSpanKind } from "./documents.js"
import { DocumentsParseResultError, type DocumentsParserError } from "./errors.js"

export type DocumentParseInput = {
  readonly contentText: string
}

export type DocumentParseSourceSpan = {
  readonly endOffset?: number | null
  readonly pageNumber?: number | null
  readonly spanKind: DocumentSourceSpanKind
  readonly startOffset?: number | null
}

export type DocumentParseChunk = {
  readonly contentHash?: string | null
  readonly contentText: string
  readonly sourceSpans?: readonly DocumentParseSourceSpan[]
  readonly tokenCount?: number | null
}

export type DocumentParseResult = {
  readonly chunks: readonly DocumentParseChunk[]
}

export type DocumentParserFailure = DocumentsParseResultError | DocumentsParserError

export type DocumentParser = {
  readonly parserType: string
  readonly parseEffect: (
    input: DocumentParseInput
  ) => Effect.Effect<DocumentParseResult, DocumentParserFailure>
}

export type ValidateDocumentParseResultInput = {
  readonly parserType: string
  readonly result: DocumentParseResult
  readonly sourceTextLength?: number
}

const maxParsedChunkCount = 10_000

export const validateDocumentParseResultEffect = Effect.fn("documents.parser.validateParseResult")(
  function* (input: ValidateDocumentParseResultInput) {
    if (input.result.chunks.length === 0) {
      return yield* failParseResult(
        input.parserType,
        "chunks",
        "Parser result must include chunks."
      )
    }

    if (input.result.chunks.length > maxParsedChunkCount) {
      return yield* failParseResult(
        input.parserType,
        "chunks",
        `Parser result must include at most ${maxParsedChunkCount} chunks.`
      )
    }

    const chunks: DocumentParseChunk[] = []

    for (const [chunkIndex, chunk] of input.result.chunks.entries()) {
      chunks.push(
        yield* validateDocumentParseChunkEffect({
          chunk,
          chunkIndex,
          parserType: input.parserType,
          sourceTextLength: input.sourceTextLength,
        })
      )
    }

    return { chunks } satisfies DocumentParseResult
  }
)

type ValidateDocumentParseChunkInput = {
  readonly chunk: DocumentParseChunk
  readonly chunkIndex: number
  readonly parserType: string
  readonly sourceTextLength?: number
}

const validateDocumentParseChunkEffect = Effect.fn("documents.parser.validateChunk")(function* (
  input: ValidateDocumentParseChunkInput
) {
  const contentText = input.chunk.contentText.trim()

  if (!contentText) {
    return yield* failParseResult(
      input.parserType,
      `chunks.${input.chunkIndex}.contentText`,
      "Parsed chunk content must be a non-empty string."
    )
  }

  const contentHash = yield* normalizeOptionalParserTextEffect({
    field: `chunks.${input.chunkIndex}.contentHash`,
    parserType: input.parserType,
    value: input.chunk.contentHash,
  })
  const tokenCount = yield* normalizeOptionalParserIntegerEffect({
    field: `chunks.${input.chunkIndex}.tokenCount`,
    parserType: input.parserType,
    value: input.chunk.tokenCount,
  })
  const sourceSpans = yield* validateDocumentParseSourceSpansEffect({
    chunkIndex: input.chunkIndex,
    parserType: input.parserType,
    sourceSpans: input.chunk.sourceSpans ?? [],
    sourceTextLength: input.sourceTextLength,
  })

  return {
    contentHash,
    contentText,
    sourceSpans,
    tokenCount,
  } satisfies DocumentParseChunk
})

type ValidateDocumentParseSourceSpansInput = {
  readonly chunkIndex: number
  readonly parserType: string
  readonly sourceSpans: readonly DocumentParseSourceSpan[]
  readonly sourceTextLength?: number
}

const validateDocumentParseSourceSpansEffect = Effect.fn("documents.parser.validateSourceSpans")(
  function* (input: ValidateDocumentParseSourceSpansInput) {
    const sourceSpans: DocumentParseSourceSpan[] = []

    for (const [spanIndex, span] of input.sourceSpans.entries()) {
      sourceSpans.push(
        yield* validateDocumentParseSourceSpanEffect({
          fieldPrefix: `chunks.${input.chunkIndex}.sourceSpans.${spanIndex}`,
          parserType: input.parserType,
          sourceTextLength: input.sourceTextLength,
          span,
        })
      )
    }

    return sourceSpans
  }
)

type ValidateDocumentParseSourceSpanInput = {
  readonly fieldPrefix: string
  readonly parserType: string
  readonly sourceTextLength?: number
  readonly span: DocumentParseSourceSpan
}

const validateDocumentParseSourceSpanEffect = Effect.fn("documents.parser.validateSourceSpan")(
  function* (input: ValidateDocumentParseSourceSpanInput) {
    const startOffset = input.span.startOffset ?? null
    const endOffset = input.span.endOffset ?? null
    const pageNumber = input.span.pageNumber ?? null

    if (input.span.spanKind === "text_offset") {
      if (startOffset === null || endOffset === null) {
        return yield* failParseResult(
          input.parserType,
          input.fieldPrefix,
          "Text offset source spans require startOffset and endOffset."
        )
      }

      if (!Number.isSafeInteger(startOffset) || startOffset < 0) {
        return yield* failParseResult(
          input.parserType,
          `${input.fieldPrefix}.startOffset`,
          "Source span startOffset must be a non-negative safe integer."
        )
      }

      if (!Number.isSafeInteger(endOffset) || endOffset <= startOffset) {
        return yield* failParseResult(
          input.parserType,
          `${input.fieldPrefix}.endOffset`,
          "Source span endOffset must be greater than startOffset."
        )
      }

      if (input.sourceTextLength !== undefined && endOffset > input.sourceTextLength) {
        return yield* failParseResult(
          input.parserType,
          `${input.fieldPrefix}.endOffset`,
          "Source span endOffset must fit within the parser input."
        )
      }
    }

    if (input.span.spanKind === "page" && pageNumber === null) {
      return yield* failParseResult(
        input.parserType,
        `${input.fieldPrefix}.pageNumber`,
        "Page source spans require pageNumber."
      )
    }

    if (pageNumber !== null && (!Number.isSafeInteger(pageNumber) || pageNumber < 1)) {
      return yield* failParseResult(
        input.parserType,
        `${input.fieldPrefix}.pageNumber`,
        "Source span pageNumber must be a positive safe integer."
      )
    }

    return {
      endOffset,
      pageNumber,
      spanKind: input.span.spanKind,
      startOffset,
    } satisfies DocumentParseSourceSpan
  }
)

const normalizeOptionalParserTextEffect = Effect.fn("documents.parser.normalizeOptionalText")(
  function* (input: {
    readonly field: string
    readonly parserType: string
    readonly value: string | null | undefined
  }) {
    if (input.value === null || input.value === undefined) {
      return null
    }

    const normalized = input.value.trim()

    if (!normalized) {
      return yield* failParseResult(
        input.parserType,
        input.field,
        "Parser field must be omitted or a non-empty string."
      )
    }

    return normalized
  }
)

const normalizeOptionalParserIntegerEffect = Effect.fn("documents.parser.normalizeOptionalInteger")(
  function* (input: {
    readonly field: string
    readonly parserType: string
    readonly value: number | null | undefined
  }) {
    if (input.value === null || input.value === undefined) {
      return null
    }

    if (!Number.isSafeInteger(input.value) || input.value < 0) {
      return yield* failParseResult(
        input.parserType,
        input.field,
        "Parser field must be a non-negative safe integer."
      )
    }

    return input.value
  }
)

function failParseResult(
  parserType: string,
  field: string,
  message: string
): Effect.Effect<never, DocumentsParseResultError> {
  return Effect.fail(
    new DocumentsParseResultError({
      field,
      message,
      parserType,
    })
  )
}
