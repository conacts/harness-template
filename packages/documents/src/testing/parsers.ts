import { Effect } from "effect"

import type { DocumentParseResult, DocumentParser } from "../parser.js"
import { validateDocumentParseResultEffect } from "../parser.js"

export type CreateDeterministicFakeDocumentParserOptions = {
  readonly parserType?: string
  readonly result?: DocumentParseResult
}

export function createDeterministicFakeDocumentParser(
  options: CreateDeterministicFakeDocumentParserOptions = {}
): DocumentParser {
  const parserType = options.parserType ?? "deterministic_fake"

  return {
    parserType,
    parseEffect: Effect.fn("documents.testing.fakeParser.parse")(function* (input) {
      const result = options.result ?? createDefaultFakeParseResult(input.contentText)

      return yield* validateDocumentParseResultEffect({
        parserType,
        result,
        sourceTextLength: input.contentText.length,
      })
    }),
  }
}

function createDefaultFakeParseResult(contentText: string): DocumentParseResult {
  const normalized = contentText.trim()

  if (!normalized) {
    return {
      chunks: [],
    }
  }

  return {
    chunks: [
      {
        contentHash: "fake_hash_0",
        contentText: `[fake] ${normalized}`,
        sourceSpans: [
          {
            endOffset: contentText.length,
            spanKind: "text_offset",
            startOffset: 0,
          },
        ],
        tokenCount: normalized.split(/\s+/).length + 1,
      },
    ],
  }
}
