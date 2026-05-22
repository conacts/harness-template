import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { defineAction } from "./action.js"
import { ActionDefinitionError, ActionNotFoundError } from "./errors.js"
import { defineActionRegistry } from "./registry.js"

describe("defineActionRegistry", () => {
  it.effect("lists and resolves action definitions", () =>
    Effect.gen(function* () {
      const firstAction = defineAction({
        id: "documents.list",
        kind: "query",
        owner: "@repo/documents",
        surfaces: ["api", "sdk"],
      })
      const secondAction = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        journeyRequirements: [{ journeyId: "agent-linked-chat", mode: "api-live" }],
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: ["api", "cli", "tool"],
      })
      const registry = yield* defineActionRegistry({
        actions: [firstAction, secondAction],
      })

      const listedActions = yield* registry.listActionsEffect()
      const resolvedAction = yield* registry.getActionEffect("documents.create")

      assert.deepStrictEqual(listedActions, [firstAction, secondAction])
      assert.deepStrictEqual(resolvedAction, secondAction)
    })
  )

  it.effect("rejects invalid action ids", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "Documents.Create",
        kind: "mutation",
        owner: "@repo/documents",
        surfaces: ["api"],
      })
      const error = yield* Effect.flip(defineActionRegistry({ actions: [action] }))

      assert.instanceOf(error, ActionDefinitionError)
      assert.strictEqual(error.actionId, "Documents.Create")
    })
  )

  it.effect("rejects duplicate action ids", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        surfaces: ["api"],
      })
      const error = yield* Effect.flip(defineActionRegistry({ actions: [action, action] }))

      assert.instanceOf(error, ActionDefinitionError)
      assert.strictEqual(error.actionId, "documents.create")
      assert.strictEqual(error.reason, "Action ids must be unique.")
    })
  )

  it.effect("rejects invalid owners and empty surfaces", () =>
    Effect.gen(function* () {
      const invalidOwnerAction = defineAction({
        id: "documents.create",
        kind: "mutation",
        owner: "documents",
        surfaces: ["api"],
      })
      const missingSurfaceAction = defineAction({
        id: "documents.archive",
        kind: "mutation",
        owner: "@repo/documents",
        surfaces: [],
      })
      const ownerError = yield* Effect.flip(defineActionRegistry({ actions: [invalidOwnerAction] }))
      const surfaceError = yield* Effect.flip(
        defineActionRegistry({ actions: [missingSurfaceAction] })
      )

      assert.instanceOf(ownerError, ActionDefinitionError)
      assert.strictEqual(ownerError.actionId, "documents.create")
      assert.instanceOf(surfaceError, ActionDefinitionError)
      assert.strictEqual(surfaceError.actionId, "documents.archive")
    })
  )

  it.effect("rejects duplicate surfaces and invalid permission metadata", () =>
    Effect.gen(function* () {
      const duplicateSurfaceAction = defineAction({
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        surfaces: ["api", "api"],
      })
      const invalidPermissionAction = defineAction({
        id: "documents.delete",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["Delete"], resource: "organization" }],
        surfaces: ["api"],
      })
      const duplicateSurfaceError = yield* Effect.flip(
        defineActionRegistry({ actions: [duplicateSurfaceAction] })
      )
      const invalidPermissionError = yield* Effect.flip(
        defineActionRegistry({ actions: [invalidPermissionAction] })
      )

      assert.instanceOf(duplicateSurfaceError, ActionDefinitionError)
      assert.strictEqual(duplicateSurfaceError.actionId, "documents.create")
      assert.instanceOf(invalidPermissionError, ActionDefinitionError)
      assert.strictEqual(invalidPermissionError.actionId, "documents.delete")
    })
  )

  it.effect("rejects invalid audit and journey metadata", () =>
    Effect.gen(function* () {
      const invalidAuditAction = defineAction({
        auditExpectations: [{ action: "Document.Created" }],
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        surfaces: ["api"],
      })
      const invalidJourneyAction = defineAction({
        id: "documents.parse",
        journeyRequirements: [{ journeyId: "Documents.Parse" }],
        kind: "workflow",
        owner: "@repo/documents",
        surfaces: ["workflow"],
      })
      const auditError = yield* Effect.flip(defineActionRegistry({ actions: [invalidAuditAction] }))
      const journeyError = yield* Effect.flip(
        defineActionRegistry({ actions: [invalidJourneyAction] })
      )

      assert.instanceOf(auditError, ActionDefinitionError)
      assert.strictEqual(auditError.actionId, "documents.create")
      assert.instanceOf(journeyError, ActionDefinitionError)
      assert.strictEqual(journeyError.actionId, "documents.parse")
    })
  )

  it.effect("returns typed not-found failures", () =>
    Effect.gen(function* () {
      const registry = yield* defineActionRegistry({ actions: [] })
      const error = yield* Effect.flip(registry.getActionEffect("documents.create"))

      assert.instanceOf(error, ActionNotFoundError)
      assert.strictEqual(error.actionId, "documents.create")
    })
  )
})
