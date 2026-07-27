import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { defineAction } from "./action.js"
import { ActionDefinitionError, ActionNotFoundError } from "./errors.js"
import { defineActionRegistry } from "./registry.js"
import type { ActionSurfaceReference } from "./vocabulary.js"

describe("defineActionRegistry", () => {
  it.effect("passes for a valid registry", () =>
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
        tool: {
          id: "documents.create",
          toolName: "documents_create",
        },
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

  it.effect("passes for structured surface references while preserving shorthand", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: [
          {
            operationId: "createDocument",
            type: "api",
          },
          "sdk",
          {
            command: "documents create",
            type: "cli",
          },
          {
            id: "documents.create",
            toolName: "documents_create",
            type: "tool",
          },
        ],
      })
      const registry = yield* defineActionRegistry({ actions: [action] })

      assert.deepStrictEqual(yield* registry.getActionEffect("documents.create"), action)
    })
  )

  it.effect("rejects invalid action ids", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "Documents.Create",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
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
        kind: "query",
        owner: "@repo/documents",
        surfaces: ["api"],
      })
      const error = yield* Effect.flip(defineActionRegistry({ actions: [action, action] }))

      assert.instanceOf(error, ActionDefinitionError)
      assert.strictEqual(error.actionId, "documents.create")
      assert.strictEqual(error.reason, "Action ids must be unique.")
    })
  )

  it.effect("rejects invalid owners", () =>
    Effect.gen(function* () {
      const invalidOwnerAction = defineAction({
        id: "documents.create",
        kind: "query",
        owner: "documents",
        surfaces: ["api"],
      })
      const ownerError = yield* Effect.flip(defineActionRegistry({ actions: [invalidOwnerAction] }))

      assert.instanceOf(ownerError, ActionDefinitionError)
      assert.strictEqual(ownerError.actionId, "documents.create")
    })
  )

  it.effect("rejects malformed surface declarations", () =>
    Effect.gen(function* () {
      const emptySurfaceAction = defineAction({
        id: "documents.archive",
        kind: "query",
        owner: "@repo/documents",
        surfaces: [],
      })
      const duplicateSurfaceAction = defineAction({
        id: "documents.create",
        kind: "query",
        owner: "@repo/documents",
        surfaces: ["api", "api"],
      })
      const duplicateMixedSurfaceAction = defineAction({
        id: "documents.export",
        kind: "query",
        owner: "@repo/documents",
        surfaces: [
          "api",
          {
            operationId: "exportDocument",
            type: "api",
          },
        ],
      })
      const malformedSurfaces: ["api"] = ["api"]
      const invalidSurfaceAction = defineAction({
        id: "documents.list",
        kind: "query",
        owner: "@repo/documents",
        surfaces: malformedSurfaces,
      })
      const invalidStructuredSurfaces: ActionSurfaceReference[] = [
        {
          operationId: "Create Document",
          type: "api",
        },
      ]
      const invalidStructuredSurfaceAction = defineAction({
        id: "documents.get",
        kind: "query",
        owner: "@repo/documents",
        surfaces: invalidStructuredSurfaces,
      })
      Reflect.set(malformedSurfaces, 0, "http")

      const emptySurfaceError = yield* Effect.flip(
        defineActionRegistry({ actions: [emptySurfaceAction] })
      )
      const duplicateSurfaceError = yield* Effect.flip(
        defineActionRegistry({ actions: [duplicateSurfaceAction] })
      )
      const duplicateMixedSurfaceError = yield* Effect.flip(
        defineActionRegistry({ actions: [duplicateMixedSurfaceAction] })
      )
      const invalidSurfaceError = yield* Effect.flip(
        defineActionRegistry({ actions: [invalidSurfaceAction] })
      )
      const invalidStructuredSurfaceError = yield* Effect.flip(
        defineActionRegistry({ actions: [invalidStructuredSurfaceAction] })
      )

      assert.instanceOf(emptySurfaceError, ActionDefinitionError)
      assert.strictEqual(emptySurfaceError.actionId, "documents.archive")
      assert.instanceOf(duplicateSurfaceError, ActionDefinitionError)
      assert.strictEqual(duplicateSurfaceError.actionId, "documents.create")
      assert.instanceOf(duplicateMixedSurfaceError, ActionDefinitionError)
      assert.strictEqual(duplicateMixedSurfaceError.actionId, "documents.export")
      assert.instanceOf(invalidSurfaceError, ActionDefinitionError)
      assert.strictEqual(invalidSurfaceError.actionId, "documents.list")
      assert.instanceOf(invalidStructuredSurfaceError, ActionDefinitionError)
      assert.strictEqual(invalidStructuredSurfaceError.actionId, "documents.get")
    })
  )

  it.effect("rejects invalid permission metadata", () =>
    Effect.gen(function* () {
      const invalidPermissionAction = defineAction({
        id: "documents.delete",
        kind: "mutation",
        owner: "@repo/documents",
        auditOptOutReason: "Delete actions are recorded through the provider audit trail.",
        requiredPermissions: [{ permissions: ["Delete"], resource: "organization" }],
        surfaces: ["api"],
      })
      const invalidPermissionError = yield* Effect.flip(
        defineActionRegistry({ actions: [invalidPermissionAction] })
      )

      assert.instanceOf(invalidPermissionError, ActionDefinitionError)
      assert.strictEqual(invalidPermissionError.actionId, "documents.delete")
    })
  )

  it.effect("accepts canonical camelCase permission resources", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "api_keys.list",
        kind: "query",
        owner: "@repo/auth",
        requiredPermissions: [{ permissions: ["read"], resource: "apiKey" }],
        surfaces: ["api"],
      })
      const registry = yield* defineActionRegistry({ actions: [action] })

      assert.deepStrictEqual(yield* registry.getActionEffect("api_keys.list"), action)
    })
  )

  it.effect("rejects trusted actor metadata outside workflow and system actors", () =>
    Effect.gen(function* () {
      const disallowedActorTypes = ["user", "api_key", "agent"] as const

      for (const actorType of disallowedActorTypes) {
        const action = {
          ...defineAction({
            id: `documents.${actorType}.trusted`,
            kind: "query",
            owner: "@repo/documents",
            surfaces: ["api"],
          }),
          id: `documents.${actorType}.trusted`,
          trustedActorTypes: [actorType],
        }
        const error = yield* Effect.flip(defineActionRegistry({ actions: [action] }))

        assert.instanceOf(error, ActionDefinitionError)
        assert.strictEqual(error.actionId, `documents.${actorType}.trusted`)
        assert.strictEqual(error.reason, `Trusted actor type ${actorType} is invalid.`)
      }
    })
  )

  it.effect("rejects duplicate trusted actor metadata", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "workflows.resume",
        kind: "workflow",
        owner: "@repo/workflows",
        surfaces: ["workflow"],
        trustedActorTypes: ["workflow", "workflow"],
        visibility: "internal",
      })
      const error = yield* Effect.flip(defineActionRegistry({ actions: [action] }))

      assert.instanceOf(error, ActionDefinitionError)
      assert.strictEqual(error.actionId, "workflows.resume")
      assert.strictEqual(
        error.reason,
        "Trusted actor types must be unique. Duplicate value: workflow."
      )
    })
  )

  it.effect("rejects invalid audit and journey metadata", () =>
    Effect.gen(function* () {
      const invalidAuditAction = defineAction({
        auditExpectations: [{ action: "Document.Created" }],
        id: "documents.create",
        kind: "query",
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

  it.effect("allows internal actions without invocation surfaces", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "documents.cleanup",
        kind: "system",
        owner: "@repo/documents",
        visibility: "internal",
      })
      const registry = yield* defineActionRegistry({ actions: [action] })
      const resolvedAction = yield* registry.getActionEffect("documents.cleanup")

      assert.deepStrictEqual(resolvedAction, action)
    })
  )

  it.effect("requires mutations to declare permission expectations", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        surfaces: ["api"],
      })
      const error = yield* Effect.flip(defineActionRegistry({ actions: [action] }))

      assert.instanceOf(error, ActionDefinitionError)
      assert.strictEqual(error.actionId, "documents.create")
      assert.strictEqual(error.reason, "Mutation actions must declare permission expectations.")
    })
  )

  it.effect("requires mutations to declare audit expectations or an opt-out reason", () =>
    Effect.gen(function* () {
      const action = defineAction({
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: ["api"],
      })
      const error = yield* Effect.flip(defineActionRegistry({ actions: [action] }))

      assert.instanceOf(error, ActionDefinitionError)
      assert.strictEqual(error.actionId, "documents.create")
      assert.strictEqual(
        error.reason,
        "Mutation actions must declare audit expectations or explicitly opt out with an audit opt-out reason."
      )
    })
  )

  it.effect("allows mutations to opt out of audit with an explicit reason", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditOptOutReason:
          "This mutation proxies an upstream provider action with its own audit log.",
        id: "documents.provider_sync",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: ["workflow"],
      })
      const registry = yield* defineActionRegistry({ actions: [action] })

      assert.deepStrictEqual(yield* registry.getActionEffect("documents.provider_sync"), action)
    })
  )

  it.effect("rejects empty or contradictory audit opt-out reasons", () =>
    Effect.gen(function* () {
      const emptyReasonAction = defineAction({
        auditOptOutReason: " ",
        id: "documents.provider_sync",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: ["workflow"],
      })
      const contradictoryAction = defineAction({
        auditExpectations: [{ action: "document.created", outcomes: ["success"] }],
        auditOptOutReason: "This should not exist with audit expectations.",
        id: "documents.create",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: ["api"],
      })
      const emptyReasonError = yield* Effect.flip(
        defineActionRegistry({ actions: [emptyReasonAction] })
      )
      const contradictoryError = yield* Effect.flip(
        defineActionRegistry({ actions: [contradictoryAction] })
      )

      assert.instanceOf(emptyReasonError, ActionDefinitionError)
      assert.strictEqual(emptyReasonError.actionId, "documents.provider_sync")
      assert.instanceOf(contradictoryError, ActionDefinitionError)
      assert.strictEqual(contradictoryError.actionId, "documents.create")
    })
  )

  it.effect("requires tool-linked actions to reference a tool id and name", () =>
    Effect.gen(function* () {
      const missingToolAction = defineAction({
        auditExpectations: [{ action: "document.parse.completed", outcomes: ["success"] }],
        id: "documents.parse",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: ["tool"],
      })
      const invalidToolAction = defineAction({
        auditExpectations: [{ action: "document.parse.completed", outcomes: ["success"] }],
        id: "documents.parse_text",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: ["tool"],
        tool: {
          id: "Documents.Parse",
          toolName: "Documents.Parse",
        },
      })
      const mismatchedToolAction = defineAction({
        auditExpectations: [{ action: "document.parse.completed", outcomes: ["success"] }],
        id: "documents.parse_upload",
        kind: "mutation",
        owner: "@repo/documents",
        requiredPermissions: [{ permissions: ["write"], resource: "organization" }],
        surfaces: [
          {
            id: "documents.parse_upload",
            toolName: "documents_parse_upload",
            type: "tool",
          },
        ],
        tool: {
          id: "documents.parse_upload",
          toolName: "documents_parse_uploaded_text",
        },
      })
      const missingToolError = yield* Effect.flip(
        defineActionRegistry({ actions: [missingToolAction] })
      )
      const invalidToolError = yield* Effect.flip(
        defineActionRegistry({ actions: [invalidToolAction] })
      )
      const mismatchedToolError = yield* Effect.flip(
        defineActionRegistry({ actions: [mismatchedToolAction] })
      )

      assert.instanceOf(missingToolError, ActionDefinitionError)
      assert.strictEqual(missingToolError.actionId, "documents.parse")
      assert.instanceOf(invalidToolError, ActionDefinitionError)
      assert.strictEqual(invalidToolError.actionId, "documents.parse_text")
      assert.instanceOf(mismatchedToolError, ActionDefinitionError)
      assert.strictEqual(mismatchedToolError.actionId, "documents.parse_upload")
    })
  )
})
