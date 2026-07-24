import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { defineAction } from "./action.js"
import { checkActionCoverageEffect } from "./coverage.js"
import { ActionCoverageError, ActionRequiredCoverageError } from "./errors.js"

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
          { id: "documents.create", toolName: "documents_create", type: "tool" },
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
          tools: [{ id: "documents.create", toolName: "documents_create" }],
          workflowIds: ["documents.create"],
        },
      })

      assert.deepStrictEqual(summary, {
        checkedJourneyRequirementCount: 1,
        checkedRequiredApiOperationCount: 0,
        checkedRequiredCliCommandCount: 0,
        checkedRequiredJourneyCount: 0,
        checkedSurfaceReferenceCount: 7,
        intentionalCliAbsences: [],
        journeyRequirementCount: 1,
        requiredApiOperationCount: 0,
        requiredCliCommandCount: 0,
        requiredJourneyCount: 0,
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
        checkedRequiredApiOperationCount: 0,
        checkedRequiredCliCommandCount: 0,
        checkedRequiredJourneyCount: 0,
        checkedSurfaceReferenceCount: 0,
        intentionalCliAbsences: [],
        journeyRequirementCount: 1,
        requiredApiOperationCount: 0,
        requiredCliCommandCount: 0,
        requiredJourneyCount: 0,
        surfaceReferenceCount: 2,
        uncheckedJourneyRequirementCount: 1,
        uncheckedSurfaceReferenceCount: 2,
      })
    })
  )

  it.effect("requires tool surfaces to match a concrete tool id/name pair", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["create"], resource: "document" }],
        surfaces: [{ id: "documents.create", toolName: "documents_create", type: "tool" }],
      })

      const error = yield* Effect.flip(
        checkActionCoverageEffect({
          actions: [action],
          catalog: {
            toolIds: ["documents.create"],
            toolNames: ["documents_create"],
            tools: [{ id: "documents.create", toolName: "documents_create_legacy" }],
          },
        })
      )

      assert.instanceOf(error, ActionCoverageError)
      assert.strictEqual(error.actionId, "documents.create")
      assert.strictEqual(error.reference, "documents.create:documents_create")
      assert.strictEqual(error.referenceType, "tool")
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

  it.effect("requires selected API operations to be declared by the owning package", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["create"], resource: "document" }],
        surfaces: [{ operationId: "createDocument", type: "api" }],
      })

      const summary = yield* checkActionCoverageEffect({
        actions: [action],
        catalog: {
          requiredApiOperationIdsByOwner: [
            {
              operationIds: ["createDocument"],
              owner: "@repo/documents",
            },
          ],
        },
      })

      assert.strictEqual(summary.checkedRequiredApiOperationCount, 1)
      assert.strictEqual(summary.requiredApiOperationCount, 1)
    })
  )

  it.effect("requires selected CLI commands to be declared by the owning package", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["create"], resource: "document" }],
        surfaces: [{ command: "documents create", type: "cli" }],
      })

      const summary = yield* checkActionCoverageEffect({
        actions: [action],
        catalog: {
          requiredCliCommandsByOwner: [
            {
              commands: ["documents create"],
              owner: "@repo/documents",
            },
          ],
        },
      })

      assert.strictEqual(summary.checkedRequiredCliCommandCount, 1)
      assert.strictEqual(summary.requiredCliCommandCount, 1)
    })
  )

  it.effect("checks an intentional CLI absence for a public action owner", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "payments.status.get",
        kind: "query",
        owner: "@repo/payments",
        surfaces: [{ operationId: "getBillingStatus", type: "api" }],
      })
      const absence = {
        owner: "@repo/payments",
        reason: "Payments remains an optional API-first capability.",
      }
      const summary = yield* checkActionCoverageEffect({
        actions: [action],
        catalog: {
          intentionalCliAbsences: [absence],
        },
      })

      assert.deepStrictEqual(summary.intentionalCliAbsences, [absence])
    })
  )

  it.effect("rejects CLI commands that contradict an intentional absence", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "payments.status.get",
        kind: "query",
        owner: "@repo/payments",
        surfaces: [{ operationId: "getBillingStatus", type: "api" }],
      })
      const error = yield* Effect.flip(
        checkActionCoverageEffect({
          actions: [action],
          catalog: {
            intentionalCliAbsences: [
              {
                owner: "@repo/payments",
                reason: "Payments remains an optional API-first capability.",
              },
            ],
            requiredCliCommandsByOwner: [
              {
                commands: ["payments status"],
                owner: "@repo/payments",
              },
            ],
          },
        })
      )

      assert.instanceOf(error, ActionRequiredCoverageError)
      assert.strictEqual(error.owner, "@repo/payments")
      assert.strictEqual(error.referenceType, "intentional cli absence")
      assert.match(error.message, /registered CLI commands contradict/)
    })
  )

  it.effect("rejects action CLI surfaces that contradict an intentional absence", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "payments.status.get",
        kind: "query",
        owner: "@repo/payments",
        surfaces: ["cli"],
      })
      const error = yield* Effect.flip(
        checkActionCoverageEffect({
          actions: [action],
          catalog: {
            intentionalCliAbsences: [
              {
                owner: "@repo/payments",
                reason: "Payments remains an optional API-first capability.",
              },
            ],
          },
        })
      )

      assert.instanceOf(error, ActionRequiredCoverageError)
      assert.strictEqual(error.owner, "@repo/payments")
      assert.strictEqual(error.referenceType, "intentional cli absence")
      assert.match(error.message, /public action CLI surfaces contradict/)
    })
  )

  it.effect("requires selected journeys to be declared by the owning package", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        journeyRequirements: [{ journeyId: "documents.uploaded-text", mode: "api-live" }],
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["create"], resource: "document" }],
        surfaces: ["api"],
      })

      const summary = yield* checkActionCoverageEffect({
        actions: [action],
        catalog: {
          requiredJourneyIdsByOwner: [
            {
              journeyIds: ["documents.uploaded-text"],
              owner: "@repo/documents",
            },
          ],
        },
      })

      assert.strictEqual(summary.checkedRequiredJourneyCount, 1)
      assert.strictEqual(summary.requiredJourneyCount, 1)
    })
  )

  it.effect("does not let internal actions satisfy required public API coverage", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "documents.create.internal",
        kind: "query",
        owner: "@repo/documents",
        surfaces: [{ operationId: "createDocument", type: "api" }],
        visibility: "internal",
      })

      const error = yield* Effect.flip(
        checkActionCoverageEffect({
          actions: [action],
          catalog: {
            requiredApiOperationIdsByOwner: [
              {
                operationIds: ["createDocument"],
                owner: "@repo/documents",
              },
            ],
          },
        })
      )

      assert.instanceOf(error, ActionRequiredCoverageError)
      assert.strictEqual(error.owner, "@repo/documents")
      assert.strictEqual(error.reference, "createDocument")
      assert.strictEqual(error.referenceType, "api operation")
      assert.match(error.message, /api operation: createDocument/)
    })
  )

  it.effect("does not let internal actions satisfy required CLI coverage", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "documents.create.internal",
        kind: "query",
        owner: "@repo/documents",
        surfaces: [{ command: "documents create", type: "cli" }],
        visibility: "internal",
      })

      const error = yield* Effect.flip(
        checkActionCoverageEffect({
          actions: [action],
          catalog: {
            requiredCliCommandsByOwner: [
              {
                commands: ["documents create"],
                owner: "@repo/documents",
              },
            ],
          },
        })
      )

      assert.instanceOf(error, ActionRequiredCoverageError)
      assert.strictEqual(error.owner, "@repo/documents")
      assert.strictEqual(error.reference, "documents create")
      assert.strictEqual(error.referenceType, "cli command")
      assert.match(error.message, /cli command: documents create/)
    })
  )

  it.effect("rejects missing required API operations with typed failures", () =>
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
            requiredApiOperationIdsByOwner: [
              {
                operationIds: ["createDocument", "createTextDocumentVersion"],
                owner: "@repo/documents",
              },
            ],
          },
        })
      )

      assert.instanceOf(error, ActionRequiredCoverageError)
      assert.strictEqual(error.owner, "@repo/documents")
      assert.strictEqual(error.reference, "createTextDocumentVersion")
      assert.strictEqual(error.referenceType, "api operation")
      assert.match(error.message, /api operation: createTextDocumentVersion/)
    })
  )

  it.effect("rejects missing required CLI commands with typed failures", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "documents.create",
        kind: "query",
        owner: "@repo/documents",
        surfaces: [{ command: "documents create", type: "cli" }],
      })

      const error = yield* Effect.flip(
        checkActionCoverageEffect({
          actions: [action],
          catalog: {
            requiredCliCommandsByOwner: [
              {
                commands: ["documents create", "documents parse-text-version"],
                owner: "@repo/documents",
              },
            ],
          },
        })
      )

      assert.instanceOf(error, ActionRequiredCoverageError)
      assert.strictEqual(error.owner, "@repo/documents")
      assert.strictEqual(error.reference, "documents parse-text-version")
      assert.strictEqual(error.referenceType, "cli command")
      assert.match(error.message, /cli command: documents parse-text-version/)
    })
  )

  it.effect("rejects missing required journeys with typed failures", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "documents.create",
        journeyRequirements: [{ journeyId: "documents.uploaded-text", mode: "api-live" }],
        kind: "query",
        owner: "@repo/documents",
        surfaces: ["api"],
      })

      const error = yield* Effect.flip(
        checkActionCoverageEffect({
          actions: [action],
          catalog: {
            requiredJourneyIdsByOwner: [
              {
                journeyIds: ["documents.uploaded-text", "documents.pdf-import"],
                owner: "@repo/documents",
              },
            ],
          },
        })
      )

      assert.instanceOf(error, ActionRequiredCoverageError)
      assert.strictEqual(error.owner, "@repo/documents")
      assert.strictEqual(error.reference, "documents.pdf-import")
      assert.strictEqual(error.referenceType, "journey")
      assert.match(error.message, /journey: documents.pdf-import/)
    })
  )
})
