import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createCompletedMarkdownExportScenarioEffect } from "./scenarios/index.js"

describe("exports testing scenarios", () => {
  it.effect("creates a completed markdown export with storage and audit records", () =>
    Effect.gen(function* () {
      const scenario = yield* createCompletedMarkdownExportScenarioEffect()

      assert.strictEqual(scenario.exportArtifact.status, "completed")
      assert.strictEqual(scenario.exportArtifact.format, "markdown")
      assert.strictEqual(scenario.exportArtifact.storageObjectId, scenario.storageObject.id)
      assert.strictEqual(scenario.storageObject.status, "available")
      assert.strictEqual(scenario.storageObject.purpose, "export")
      assert.deepStrictEqual(scenario.auditEvents.map((event) => event.action).sort(), [
        "export.completed",
        "export.created",
      ])
    })
  )

  it.effect("preserves explicit null workspace overrides", () =>
    Effect.gen(function* () {
      const scenario = yield* createCompletedMarkdownExportScenarioEffect({
        workspaceId: null,
      })

      assert.strictEqual(scenario.exportArtifact.workspaceId, null)
    })
  )
})
