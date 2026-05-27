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
        trustedActorTypes: ["system"],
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
        trustedActorTypes: ["system"],
        visibility: "public",
      })
      assert.deepStrictEqual(actionDefinitionToAccessActionMetadata(action), metadata)
    })
  )

  it.effect(
    "allows trusted workflow and system actors only when action metadata declares them",
    () =>
      Effect.gen(function* () {
        const workflowAction = defineAction({
          id: "workflows.resume",
          kind: "workflow",
          owner: "@repo/workflows",
          surfaces: ["workflow"],
          trustedActorTypes: ["workflow"],
          visibility: "internal",
        })
        const systemAction = defineAction({
          id: "system.maintenance.run",
          kind: "system",
          owner: "@repo/workflows",
          surfaces: ["cron"],
          trustedActorTypes: ["system"],
          visibility: "internal",
        })
        const untrustedWorkflowAction = defineAction({
          id: "workflows.pause",
          kind: "workflow",
          owner: "@repo/workflows",
          requiredPermissions: [{ permissions: ["pause"], resource: "workflow" }],
          surfaces: ["workflow"],
        })
        const registry = yield* defineActionRegistry({
          actions: [workflowAction, systemAction, untrustedWorkflowAction],
        })
        const memory = createMemoryAccessReaders()
        const layer = createAccessReadersLayer({
          ...memory.readers,
          actions: createActionRegistryAccessReader({ registry }),
        })

        const workflowAllowed = yield* authorizeEffect({
          actionId: "workflows.resume",
          actor: {
            organizationId: "org_123",
            type: "workflow",
            workflowId: "workflow_123",
          },
          organizationId: "org_123",
        }).pipe(Effect.provide(layer))
        const workflowDenied = yield* authorizeEffect({
          actionId: "workflows.pause",
          actor: {
            organizationId: "org_123",
            type: "workflow",
            workflowId: "workflow_123",
          },
          organizationId: "org_123",
        }).pipe(Effect.provide(layer))
        const systemAllowed = yield* authorizeEffect({
          actionId: "system.maintenance.run",
          actor: {
            organizationId: "org_123",
            systemId: "scheduler",
            type: "system",
          },
          organizationId: "org_123",
        }).pipe(Effect.provide(layer))

        assert.strictEqual(workflowAllowed.allowed, true)
        assert.strictEqual(workflowAllowed.safeSummary, "Access allowed for trusted actor.")
        assert.strictEqual(systemAllowed.allowed, true)
        assert.strictEqual(systemAllowed.safeSummary, "Access allowed for trusted actor.")
        assert.strictEqual(workflowDenied.allowed, false)
        assert.strictEqual(workflowDenied.reasonCode, "trusted_actor_required")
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
