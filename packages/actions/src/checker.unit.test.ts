import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { defineAction } from "./action.js"
import { ActionDefinitionError } from "./errors.js"
import { checkActionManifestEffect, formatActionManifestCheckReport } from "./checker.js"

describe("action manifest checker", () => {
  it.effect("validates source-declared action manifest shape", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: ["api"],
      })
      const report = yield* checkActionManifestEffect({ actions: [action] })

      assert.deepStrictEqual(report, {
        actionCount: 1,
        actionIds: ["documents.create"],
      })
    })
  )

  it.effect("returns typed validation failures", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "Documents.Create",
        kind: "query",
        owner: "@repo/documents",
        surfaces: ["api"],
      })
      const error = yield* Effect.flip(checkActionManifestEffect({ actions: [action] }))

      assert.instanceOf(error, ActionDefinitionError)
      assert.strictEqual(error.actionId, "Documents.Create")
    })
  )

  it.effect("rejects obvious manifest drift before it reaches package consumers", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: ["api"],
      })
      const error = yield* Effect.flip(checkActionManifestEffect({ actions: [action, action] }))

      assert.instanceOf(error, ActionDefinitionError)
      assert.strictEqual(error.actionId, "documents.create")
      assert.strictEqual(error.reason, "Action ids must be unique.")
    })
  )

  it.effect("formats empty and non-empty reports", () =>
    Effect.sync(() => {
      assert.strictEqual(
        formatActionManifestCheckReport({
          actionCount: 0,
          actionIds: [],
        }),
        "Action manifest check passed. 0 actions validated.\n"
      )
      assert.strictEqual(
        formatActionManifestCheckReport({
          actionCount: 2,
          actionIds: ["documents.create", "documents.parse"],
        }),
        "Action manifest check passed. 2 actions validated.\n- documents.create\n- documents.parse\n"
      )
    })
  )
})
