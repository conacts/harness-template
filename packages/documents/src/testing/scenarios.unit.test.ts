import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createParsedTextDocumentScenarioEffect } from "./scenarios/index.js"

describe("documents testing scenarios", () => {
  it.effect("creates a parsed text document graph", () =>
    Effect.gen(function* () {
      const scenario = yield* createParsedTextDocumentScenarioEffect()
      const chunks = yield* scenario.repository.listDocumentChunksEffect({
        documentVersionId: scenario.version.id,
        limit: 10,
        organizationId: scenario.document.organizationId,
        parseRunId: scenario.parseRun.id,
      })

      assert.strictEqual(scenario.document.sourceType, "upload")
      assert.strictEqual(scenario.version.status, "available")
      assert.strictEqual(scenario.parseRun.status, "completed")
      assert.strictEqual(scenario.parseRun.chunkCount, 1)
      assert.strictEqual(scenario.chunks[0]?.documentVersionId, scenario.version.id)
      assert.strictEqual(scenario.sourceSpans[0]?.documentChunkId, scenario.chunks[0]?.id)
      assert.deepStrictEqual(
        scenario.resources.map((resource) => resource.resourceType),
        [
          "document",
          "document_version",
          "document_parse_run",
          "document_chunk",
          "document_source_span",
        ]
      )
      assert.deepStrictEqual(
        scenario.cleanupHints.map((hint) => hint.resourceType),
        [
          "document_source_span",
          "document_chunk",
          "document_parse_run",
          "document_version",
          "document",
        ]
      )
      assert.deepStrictEqual(
        chunks.map((chunk) => chunk.id),
        scenario.chunks.map((chunk) => chunk.id)
      )
    })
  )
})
