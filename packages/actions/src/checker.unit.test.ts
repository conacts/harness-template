import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { defineAction } from "./action.js"
import { ActionCoverageError, ActionDefinitionError } from "./errors.js"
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

  it.effect("checks optional coverage catalogs after manifest validation", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        journeyRequirements: [{ journeyId: "documents.uploaded-text", mode: "api-live" }],
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: [{ operationId: "createDocument", type: "api" }],
      })
      const report = yield* checkActionManifestEffect({
        actions: [action],
        coverageCatalog: {
          apiOperationIds: ["createDocument"],
          journeyIds: ["documents.uploaded-text"],
        },
      })

      assert.deepStrictEqual(report, {
        actionCount: 1,
        actionIds: ["documents.create"],
        coverage: {
          checkedJourneyRequirementCount: 1,
          checkedRequiredApiOperationCount: 0,
          checkedRequiredCliCommandCount: 0,
          checkedRequiredJourneyCount: 0,
          checkedSurfaceReferenceCount: 1,
          intentionalCliAbsences: [],
          journeyRequirementCount: 1,
          requiredApiOperationCount: 0,
          requiredCliCommandCount: 0,
          requiredJourneyCount: 0,
          surfaceReferenceCount: 1,
          uncheckedJourneyRequirementCount: 0,
          uncheckedSurfaceReferenceCount: 0,
        },
      })
    })
  )

  it.effect("returns typed coverage failures when a catalog is provided", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: [{ operationId: "createDocument", type: "api" }],
      })
      const error = yield* Effect.flip(
        checkActionManifestEffect({
          actions: [action],
          coverageCatalog: {
            apiOperationIds: ["createWorkspace"],
          },
        })
      )

      assert.instanceOf(error, ActionCoverageError)
      assert.strictEqual(error.actionId, "documents.create")
      assert.strictEqual(error.reference, "createDocument")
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
      assert.strictEqual(
        formatActionManifestCheckReport({
          actionCount: 1,
          actionIds: ["documents.create"],
          coverage: {
            checkedJourneyRequirementCount: 1,
            checkedRequiredApiOperationCount: 0,
            checkedRequiredCliCommandCount: 0,
            checkedRequiredJourneyCount: 0,
            checkedSurfaceReferenceCount: 1,
            intentionalCliAbsences: [],
            journeyRequirementCount: 1,
            requiredApiOperationCount: 0,
            requiredCliCommandCount: 0,
            requiredJourneyCount: 0,
            surfaceReferenceCount: 2,
            uncheckedJourneyRequirementCount: 0,
            uncheckedSurfaceReferenceCount: 1,
          },
        }),
        [
          "Action manifest check passed. 1 action validated.",
          "- documents.create",
          "Surface coverage: 1/2 checked; 1 unchecked.",
          "Journey coverage: 1/1 checked; 0 unchecked.",
          "Required API coverage: 0/0 checked.",
          "Required CLI coverage: 0/0 checked.",
          "Intentional CLI absences: 0 checked.",
          "Required journey coverage: 0/0 checked.",
          "",
        ].join("\n")
      )
    })
  )
})
