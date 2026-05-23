import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { aiAuditActions, createAiService } from "@repo/ai"
import { createFakeAiProvider } from "@repo/ai/providers/fake"
import { createMemoryAiGenerationRepository } from "@repo/ai/testing"

import { DocumentsParseResultError } from "./errors.js"
import { createAiExtractionDocumentParser } from "./parsers/ai-extraction.js"
import { createPlainTextDocumentParser } from "./parsers/plain-text.js"
import { validateDocumentParseResultEffect } from "./parser.js"
import { createDeterministicFakeDocumentParser, documentsTestDate } from "./testing/index.js"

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

  it.effect("rejects blank AI extraction output after recording the generation", () =>
    Effect.gen(function* () {
      const auditRepository = createMemoryAuditEventRepository()
      const auditService = createAuditService({
        createId: createParserAuditIdFactory(),
        getRepository: () => auditRepository,
        now: () => documentsTestDate,
      })
      const aiRepository = createMemoryAiGenerationRepository()
      const ai = createAiService({
        createGenerationId: () => "aigen_blank_output_1",
        audit: auditService,
        getRepository: () => aiRepository,
        now: () => documentsTestDate,
        provider: createFakeAiProvider({
          text: "   ",
        }),
      })
      const parser = createAiExtractionDocumentParser({
        ai,
        organizationId: "org_1",
      })
      const error = yield* Effect.flip(
        parser.parseEffect({
          contentText: "Source text.",
        })
      )
      const generation = aiRepository.listGenerations()[0]
      const auditEvents = yield* auditService.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
        resource: {
          id: "aigen_blank_output_1",
          type: "ai_generation",
        },
      })

      assert.instanceOf(error, DocumentsParseResultError)
      assert.strictEqual(error.field, "chunks.0.contentText")
      assert.strictEqual(generation?.id, "aigen_blank_output_1")
      assert.strictEqual(generation?.status, "completed")
      assert.strictEqual(generation?.redactedOutputJson?.outputKind, "text")
      assert.deepStrictEqual(auditEvents.map((event) => event.action).sort(), [
        aiAuditActions.generationCompleted,
        aiAuditActions.generationStarted,
      ])
      assert.strictEqual(new Set(auditEvents.map((event) => event.id)).size, 2)
    })
  )

  it.effect("rejects oversized AI extraction input before provider execution", () =>
    Effect.gen(function* () {
      const auditRepository = createMemoryAuditEventRepository()
      const auditService = createAuditService({
        createId: createParserAuditIdFactory(),
        getRepository: () => auditRepository,
        now: () => documentsTestDate,
      })
      const aiRepository = createMemoryAiGenerationRepository()
      const ai = createAiService({
        createGenerationId: () => "aigen_oversized_input_1",
        audit: auditService,
        getRepository: () => aiRepository,
        now: () => documentsTestDate,
        provider: createFakeAiProvider({
          text: () => {
            throw new Error("Provider should not be called for oversized source text.")
          },
        }),
      })
      const parser = createAiExtractionDocumentParser({
        ai,
        maxSourceCharacters: 10,
        organizationId: "org_1",
      })
      const error = yield* Effect.flip(
        parser.parseEffect({
          contentText: "12345678901",
        })
      )
      const auditEvents = yield* auditService.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
      })

      assert.instanceOf(error, DocumentsParseResultError)
      assert.strictEqual(error.field, "contentText")
      assert.deepStrictEqual(aiRepository.listGenerations(), [])
      assert.deepStrictEqual(auditEvents, [])
    })
  )
})

function createParserAuditIdFactory(): () => string {
  let index = 0

  return () => {
    index += 1
    return `audit_parser_${index}`
  }
}
