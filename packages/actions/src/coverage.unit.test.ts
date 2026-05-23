import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { defineAction } from "./action.js"
import { checkActionCoverageEffect } from "./coverage.js"
import { ActionCoverageError } from "./errors.js"

describe("action surface coverage", () => {
  it.effect("checks structured surface and journey references against a catalog", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        journeyRequirements: [{ journeyId: "documents.uploaded-text", mode: "api-live" }],
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["create"], resource: "document" }],
        surfaces: [
          { operationId: "createDocument", type: "api" },
          { command: "documents create", type: "cli" },
          { method: "documents.create", type: "sdk" },
          { command: "documents create", type: "harness" },
          { type: "workflow", workflowId: "documents.create" },
          { jobId: "documents-nightly-cleanup", type: "cron" },
          { id: "documents.create", toolName: "createDocument", type: "tool" },
        ],
      })

      const summary = yield* checkActionCoverageEffect({
        actions: [action],
        catalog: {
          apiOperationIds: ["createDocument"],
          cliCommands: ["documents create"],
          cronJobIds: ["documents-nightly-cleanup"],
          harnessCommands: ["documents create"],
          journeyIds: ["documents.uploaded-text"],
          sdkMethods: ["documents.create"],
          toolIds: ["documents.create"],
          toolNames: ["createDocument"],
          workflowIds: ["documents.create"],
        },
      })

      assert.deepStrictEqual(summary, {
        checkedJourneyRequirementCount: 1,
        checkedSurfaceReferenceCount: 7,
        journeyRequirementCount: 1,
        surfaceReferenceCount: 7,
        uncheckedJourneyRequirementCount: 0,
        uncheckedSurfaceReferenceCount: 0,
      })
    })
  )

  it.effect("leaves shorthand and uncatalogued structured references unchecked", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        journeyRequirements: [{ journeyId: "documents.uploaded-text", mode: "api-live" }],
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["create"], resource: "document" }],
        surfaces: ["api", { command: "documents create", type: "cli" }],
      })

      const summary = yield* checkActionCoverageEffect({
        actions: [action],
        catalog: {},
      })

      assert.deepStrictEqual(summary, {
        checkedJourneyRequirementCount: 0,
        checkedSurfaceReferenceCount: 0,
        journeyRequirementCount: 1,
        surfaceReferenceCount: 2,
        uncheckedJourneyRequirementCount: 1,
        uncheckedSurfaceReferenceCount: 2,
      })
    })
  )

  it.effect("rejects missing catalog references with typed failures", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["create"], resource: "document" }],
        surfaces: [{ operationId: "createDocument", type: "api" }],
      })

      const error = yield* Effect.flip(
        checkActionCoverageEffect({
          actions: [action],
          catalog: {
            apiOperationIds: ["createWorkspace"],
          },
        })
      )

      assert.instanceOf(error, ActionCoverageError)
      assert.strictEqual(error.actionId, "documents.create")
      assert.strictEqual(error.reference, "createDocument")
      assert.strictEqual(error.referenceType, "api operation")
    })
  )

  it.effect("rejects missing journey coverage when a journey catalog is provided", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "documents.chunks.list",
        journeyRequirements: [{ journeyId: "documents.uploaded-text", mode: "api-live" }],
        kind: "query",
        owner: "@repo/documents",
        surfaces: ["api"],
      })

      const error = yield* Effect.flip(
        checkActionCoverageEffect({
          actions: [action],
          catalog: {
            journeyIds: ["agents.lifecycle"],
          },
        })
      )

      assert.instanceOf(error, ActionCoverageError)
      assert.strictEqual(error.actionId, "documents.chunks.list")
      assert.strictEqual(error.reference, "documents.uploaded-text")
      assert.strictEqual(error.referenceType, "journey")
    })
  )
})
