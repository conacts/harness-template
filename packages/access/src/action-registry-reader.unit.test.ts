import { readFileSync } from "node:fs"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { defineAction, defineActionRegistry } from "@repo/actions"

import {
  actionDefinitionToAccessActionMetadata,
  createActionRegistryAccessReader,
} from "./action-registry-reader.js"
import { createAccessReadersLayer } from "./readers.js"
import { authorizeEffect } from "./service.js"
import {
  buildAccessMembershipRecord,
  buildAccessPermissionGrant,
  createMemoryAccessReaders,
} from "./testing/index.js"

describe("action registry access reader", () => {
  it.effect("maps @repo/actions definitions into access action metadata", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditOptOutReason: "Unit test action does not mutate product state.",
        id: "exports.create",
        kind: "mutation",
        owner: "@repo/exports",
        requiredPermissions: [{ permissions: ["create"], resource: "export_artifact" }],
        surfaces: [
          { id: "exports.create_markdown", toolName: "createMarkdownExport", type: "tool" },
        ],
      })
      const registry = yield* defineActionRegistry({ actions: [action] })
      const reader = createActionRegistryAccessReader({ registry })
      const metadata = yield* reader.getActionMetadataEffect({ actionId: "exports.create" })

      assert.deepStrictEqual(metadata, {
        id: "exports.create",
        kind: "mutation",
        owner: "@repo/exports",
        requiredPermissions: [{ permissions: ["create"], resource: "export_artifact" }],
        tool: {
          id: "exports.create_markdown",
          toolName: "createMarkdownExport",
        },
        trustedActorTypes: [],
        visibility: "public",
      })
      assert.deepStrictEqual(actionDefinitionToAccessActionMetadata(action), metadata)
    })
  )

  it.effect("drives access decisions from injected action registry permission metadata", () =>
    Effect.gen(function* () {
      const readAction = defineAction({
        id: "workspaces.get",
        kind: "query",
        owner: "@repo/workspaces",
        requiredPermissions: [{ permissions: ["read"], resource: "workspace" }],
        surfaces: [{ operationId: "getWorkspace", type: "api" }],
      })
      const updateAction = defineAction({
        auditOptOutReason: "Unit test action does not mutate product state.",
        id: "workspaces.get",
        kind: "mutation",
        owner: "@repo/workspaces",
        requiredPermissions: [{ permissions: ["update"], resource: "workspace" }],
        surfaces: [{ operationId: "updateWorkspace", type: "api" }],
      })
      const readRegistry = yield* defineActionRegistry({ actions: [readAction] })
      const updateRegistry = yield* defineActionRegistry({ actions: [updateAction] })
      const memory = createMemoryAccessReaders({
        memberships: [
          buildAccessMembershipRecord({
            permissions: [
              buildAccessPermissionGrant({ permissions: ["read"], resource: "workspace" }),
            ],
          }),
        ],
      })
      const readLayer = createAccessReadersLayer({
        ...memory.readers,
        actions: createActionRegistryAccessReader({ registry: readRegistry }),
      })
      const updateLayer = createAccessReadersLayer({
        ...memory.readers,
        actions: createActionRegistryAccessReader({ registry: updateRegistry }),
      })
      const input = {
        actionId: "workspaces.get",
        actor: {
          type: "user",
          userId: "user_123",
        },
        organizationId: "org_123",
      } as const

      const readDecision = yield* authorizeEffect(input).pipe(Effect.provide(readLayer))
      const updateDecision = yield* authorizeEffect(input).pipe(Effect.provide(updateLayer))

      assert.strictEqual(readDecision.allowed, true)
      assert.strictEqual(updateDecision.allowed, false)
      assert.strictEqual(updateDecision.reasonCode, "permission_missing")
      assert.strictEqual(
        updateDecision.safeSummary,
        "Actor is missing required permission workspace:update."
      )
    })
  )

  it.effect(
    "returns null for missing registry actions so authorizeEffect denies action_not_found",
    () =>
      Effect.gen(function* () {
        const registry = yield* defineActionRegistry({ actions: [] })
        const memory = createMemoryAccessReaders({
          memberships: [buildAccessMembershipRecord()],
        })
        const layer = createAccessReadersLayer({
          ...memory.readers,
          actions: createActionRegistryAccessReader({ registry }),
        })
        const decision = yield* authorizeEffect({
          actionId: "workspaces.get",
          actor: {
            type: "user",
            userId: "user_123",
          },
          organizationId: "org_123",
        }).pipe(Effect.provide(layer))

        assert.strictEqual(decision.allowed, false)
        assert.strictEqual(decision.reasonCode, "action_not_found")
        assert.strictEqual(
          decision.safeSummary,
          "Action workspaces.get is not registered for access checks."
        )
      })
  )

  it("does not import the root action manifest from the access package", () => {
    const sourceFiles = [
      "action-registry-reader.ts",
      "index.ts",
      "readers.ts",
      "service.ts",
      "vocabulary.ts",
    ]

    for (const sourceFile of sourceFiles) {
      const source = readFileSync(new URL(sourceFile, import.meta.url), "utf8")

      assert.notMatch(source, /actions\.manifest/)
    }
  })
})
