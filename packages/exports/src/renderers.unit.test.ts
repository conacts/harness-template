import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

import { ExportRenderError } from "./errors.js"
import { createJsonExportRenderer, createMarkdownExportRenderer } from "./renderers/index.js"

describe("export renderers", () => {
  it.effect("renders deterministic JSON export artifacts", () =>
    Effect.gen(function* () {
      const renderer = createJsonExportRenderer()
      const rendered = yield* renderer.renderEffect({
        z: 1,
        a: {
          c: true,
          b: [2, "x"],
        },
      })

      assert.deepStrictEqual(rendered, {
        body: '{\n  "a": {\n    "b": [\n      2,\n      "x"\n    ],\n    "c": true\n  },\n  "z": 1\n}\n',
        byteSize: 78,
        checksumSha256: "a81c0f4c28f13b400e4a919eabd7c8c5e4533a54b5ba9fca86f97a8973e59858",
        fileExtension: "json",
        format: "json",
        mimeType: "application/json",
      })
    })
  )

  it.effect("preserves JSON keys that overlap with object prototype properties", () =>
    Effect.gen(function* () {
      const renderer = createJsonExportRenderer()
      const rendered = yield* renderer.renderEffect(
        parseJsonFixture('{"constructor":{"name":"safe"},"__proto__":{"polluted":true},"a":1}')
      )

      assert.deepStrictEqual(rendered, {
        body: '{\n  "__proto__": {\n    "polluted": true\n  },\n  "a": 1,\n  "constructor": {\n    "name": "safe"\n  }\n}\n',
        byteSize: 99,
        checksumSha256: "ba924959dd1c9b1164893667c025208b186a13923438db057576aca51344109b",
        fileExtension: "json",
        format: "json",
        mimeType: "application/json",
      })
    })
  )

  it.effect("rejects non JSON-compatible values", () =>
    Effect.gen(function* () {
      const renderer = createJsonExportRenderer()
      const error = yield* Effect.flip(
        renderer.renderEffect({
          value: Number.NaN,
        })
      )

      expect(error).toBeInstanceOf(ExportRenderError)
      assert.strictEqual(error.format, "json")
      assert.strictEqual(error.path, "$.value")
    })
  )

  it.effect("renders deterministic Markdown export artifacts", () =>
    Effect.gen(function* () {
      const renderer = createMarkdownExportRenderer()
      const rendered = yield* renderer.renderEffect({
        body: "## Claim\n\nSupported.\n",
        title: " Evidence Packet ",
      })

      assert.deepStrictEqual(rendered, {
        body: "# Evidence Packet\n\n## Claim\n\nSupported.\n",
        byteSize: 40,
        checksumSha256: "9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a",
        fileExtension: "md",
        format: "markdown",
        mimeType: "text/markdown",
      })
    })
  )

  it.effect("rejects empty Markdown bodies", () =>
    Effect.gen(function* () {
      const renderer = createMarkdownExportRenderer()
      const error = yield* Effect.flip(
        renderer.renderEffect({
          body: " ",
        })
      )

      expect(error).toBeInstanceOf(ExportRenderError)
      assert.strictEqual(error.format, "markdown")
      assert.strictEqual(error.path, "$.body")
    })
  )
})

function parseJsonFixture(value: string): unknown {
  return JSON.parse(value)
}
