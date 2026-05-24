import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { normalizeActionCoverageCatalog } from "./catalog.js"

describe("action coverage catalog helpers", () => {
  it.effect("normalizes catalog references without inventing omitted catalogs", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(
        normalizeActionCoverageCatalog({
          apiOperationIds: ["updateWorkspace", "createWorkspace", "createWorkspace"],
          cliCommands: [],
          requiredApiOperationIdsByOwner: [
            {
              operationIds: ["parseUploadedTextDocumentVersion", "createDocument"],
              owner: "@repo/documents",
            },
            {
              operationIds: ["createDocument"],
              owner: "@repo/documents",
            },
          ],
          tools: [
            { id: "exports.create_markdown", toolName: "exports_create_markdown" },
            { id: "documents.parse_text", toolName: "documents_parse_text" },
            { id: "exports.create_markdown", toolName: "exports_create_markdown" },
          ],
        }),
        {
          apiOperationIds: ["createWorkspace", "updateWorkspace"],
          cliCommands: [],
          requiredApiOperationIdsByOwner: [
            {
              operationIds: ["createDocument", "parseUploadedTextDocumentVersion"],
              owner: "@repo/documents",
            },
          ],
          tools: [
            { id: "documents.parse_text", toolName: "documents_parse_text" },
            { id: "exports.create_markdown", toolName: "exports_create_markdown" },
          ],
          toolIds: ["documents.parse_text", "exports.create_markdown"],
          toolNames: ["documents_parse_text", "exports_create_markdown"],
        }
      )
    })
  )

  it.effect("merges explicit tool ids and names with concrete tool descriptors", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(
        normalizeActionCoverageCatalog({
          toolIds: ["legacy.tool"],
          toolNames: ["legacy_tool"],
          tools: [{ id: "exports.create_markdown", toolName: "exports_create_markdown" }],
        }),
        {
          tools: [{ id: "exports.create_markdown", toolName: "exports_create_markdown" }],
          toolIds: ["exports.create_markdown", "legacy.tool"],
          toolNames: ["exports_create_markdown", "legacy_tool"],
        }
      )
    })
  )
})
