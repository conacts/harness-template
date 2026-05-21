import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { DocumentsParseResultError } from "./errors.js"
import { createPlainTextDocumentParser } from "./parsers/plain-text.js"
import { validateDocumentParseResultEffect } from "./parser.js"
import { createDeterministicFakeDocumentParser } from "./testing/index.js"

describe("document parsers", () => {
  it.effect("parses plain text into paragraph chunks with text source spans", () =>
    Effect.gen(function* () {
      const parser = createPlainTextDocumentParser()
      const sourceText = " First paragraph.\n\nSecond paragraph.\nwith two lines. "
      const result = yield* parser.parseEffect({
        contentText: sourceText,
      })

      assert.deepStrictEqual(
        result.chunks.map((chunk) => chunk.contentText),
        ["First paragraph.", "Second paragraph.\nwith two lines."]
      )
      assert.deepStrictEqual(
        result.chunks.map((chunk) => chunk.sourceSpans?.[0]),
        [
          {
            endOffset: 17,
            pageNumber: null,
            spanKind: "text_offset",
            startOffset: 1,
          },
          {
            endOffset: 52,
            pageNumber: null,
            spanKind: "text_offset",
            startOffset: 19,
          },
        ]
      )
      assert.match(result.chunks[0]?.contentHash ?? "", /^[a-f0-9]{64}$/)
      assert.strictEqual(result.chunks[0]?.tokenCount, 2)
    })
  )

  it.effect("splits oversized plain-text paragraphs on whitespace when possible", () =>
    Effect.gen(function* () {
      const parser = createPlainTextDocumentParser({
        maxChunkCharacters: 12,
      })
      const result = yield* parser.parseEffect({
        contentText: "Alpha beta gamma delta epsilon",
      })

      assert.deepStrictEqual(
        result.chunks.map((chunk) => chunk.contentText),
        ["Alpha beta", "gamma delta", "epsilon"]
      )
      assert.deepStrictEqual(
        result.chunks.map((chunk) => chunk.sourceSpans?.[0]?.startOffset),
        [0, 11, 23]
      )
    })
  )

  it.effect("validates parser output before it reaches durable records", () =>
    Effect.gen(function* () {
      const emptyChunkError = yield* Effect.flip(
        validateDocumentParseResultEffect({
          parserType: "invalid_test",
          result: {
            chunks: [
              {
                contentText: " ",
              },
            ],
          },
        })
      )
      const invalidSpanError = yield* Effect.flip(
        validateDocumentParseResultEffect({
          parserType: "invalid_test",
          result: {
            chunks: [
              {
                contentText: "Valid chunk.",
                sourceSpans: [
                  {
                    endOffset: 1,
                    spanKind: "text_offset",
                    startOffset: 2,
                  },
                ],
              },
            ],
          },
          sourceTextLength: 20,
        })
      )

      assert.instanceOf(emptyChunkError, DocumentsParseResultError)
      assert.strictEqual(emptyChunkError.field, "chunks.0.contentText")
      assert.instanceOf(invalidSpanError, DocumentsParseResultError)
      assert.strictEqual(invalidSpanError.field, "chunks.0.sourceSpans.0.endOffset")
    })
  )

  it.effect("provides a deterministic fake parser for tests", () =>
    Effect.gen(function* () {
      const parser = createDeterministicFakeDocumentParser()
      const result = yield* parser.parseEffect({
        contentText: "Fixture content",
      })

      assert.deepStrictEqual(result, {
        chunks: [
          {
            contentHash: "fake_hash_0",
            contentText: "[fake] Fixture content",
            sourceSpans: [
              {
                endOffset: 15,
                pageNumber: null,
                spanKind: "text_offset",
                startOffset: 0,
              },
            ],
            tokenCount: 3,
          },
        ],
      })
    })
  )
})
