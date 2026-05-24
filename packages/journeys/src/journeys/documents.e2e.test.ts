import { Effect } from "effect"

import { createUploadedTextDocumentFlow, expectAuditActionsFlow } from "../flows/index.js"
import { describe, expect, test } from "../test.js"

describe("documents API journey", () => {
  test("uploads text through storage, parses chunks, and records audit events", async ({
    scenario,
  }) => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const documents = yield* createUploadedTextDocumentFlow({ scenario })
        const audit = yield* expectAuditActionsFlow({
          expectedActions: [
            "document.created",
            "document.parse.completed",
            "document.parse.started",
            "document.version.created",
            "workspace.created",
          ],
          organizationId: scenario.organizationId,
        })

        return {
          ...documents,
          auditActions: audit.actions,
        }
      })
    )

    expect(result.document.organizationId).toBe(scenario.organizationId)
    expect(result.upload.storageObject.organizationId).toBe(scenario.organizationId)
    expect(result.upload.storageObject.status).toBe("available")
    expect(result.upload.storageObject.contentType).toBe("text/plain")
    expect(result.upload.version.documentId).toBe(result.document.id)
    expect(result.upload.version.organizationId).toBe(scenario.organizationId)
    expect(result.upload.version.sourceType).toBe("upload")
    expect(result.upload.version.storageObjectId).toBe(result.upload.storageObject.id)
    expect(result.parsed.parseRun.status).toBe("completed")
    expect(result.parsed.chunks.map((chunk) => chunk.contentText)).toEqual([
      "Access reviews happen quarterly.",
      "Incidents are tracked through closure.",
    ])
    expect(result.chunks.total).toBe(2)
    expect(result.chunks.chunks.map((chunk) => chunk.id)).toEqual(
      result.parsed.chunks.map((chunk) => chunk.id)
    )
    expect(result.auditActions).toEqual(
      expect.arrayContaining([
        "document.created",
        "document.parse.completed",
        "document.parse.started",
        "document.version.created",
        "workspace.created",
      ])
    )
  })

  test("uploads Markdown through storage and parses normalized chunks", async ({ scenario }) => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        return yield* createUploadedTextDocumentFlow({
          contentText:
            "# Access Reviews\n\n- Owners review access **quarterly**.\n\nSee [policy](https://example.com).",
          contentType: "text/markdown",
          originalFilename: "access-reviews.md",
          scenario,
        })
      })
    )

    expect(result.upload.storageObject.contentType).toBe("text/markdown")
    expect(result.upload.version.sourceType).toBe("upload")
    expect(result.parsed.parseRun.status).toBe("completed")
    expect(result.parsed.chunks.map((chunk) => chunk.contentText)).toEqual([
      "Access Reviews",
      "Owners review access quarterly.",
      "See policy.",
    ])
    expect(result.chunks.total).toBe(3)
  })
})
