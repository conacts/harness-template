import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createAuthorizationAccessReaders } from "./authorization-readers.js"
import { AccessReaderError } from "./errors.js"
import {
  AccessResourcesReaderService,
  accessReadersEffect,
  createAccessReadersLayer,
} from "./readers.js"
import {
  buildAccessActionMetadataRecord,
  buildAccessAgentPermissionSnapshotRecord,
  buildAccessApiKeyScopeRecord,
  buildAccessMembershipRecord,
  buildAccessPermissionGrant,
  buildAccessResourceOwnershipRecord,
  buildAccessWorkspaceRecord,
  createMemoryAccessReaders,
  memoryAccessReadersBuilder,
} from "./testing/index.js"
import { createAccessPermissionKey } from "./vocabulary.js"

describe("access reader ports", () => {
  it.effect("injects all access reader dependencies through an Effect layer", () =>
    Effect.gen(function* () {
      const membership = buildAccessMembershipRecord({
        permissions: [buildAccessPermissionGrant({ permissions: ["read"], resource: "workspace" })],
      })
      const workspace = buildAccessWorkspaceRecord()
      const apiKeyScope = buildAccessApiKeyScopeRecord({
        permissions: [buildAccessPermissionGrant({ permissions: ["read"], resource: "workspace" })],
      })
      const snapshot = buildAccessAgentPermissionSnapshotRecord({
        allowedActionIds: ["workspaces.get"],
        permissions: [buildAccessPermissionGrant({ permissions: ["read"], resource: "workspace" })],
      })
      const resource = buildAccessResourceOwnershipRecord()
      const action = buildAccessActionMetadataRecord({
        requiredPermissions: [
          buildAccessPermissionGrant({ permissions: ["read"], resource: "workspace" }),
        ],
      })
      const memory = memoryAccessReadersBuilder()
        .withMembership(membership)
        .withWorkspace(workspace)
        .withApiKeyScope(apiKeyScope)
        .withAgentPermissionSnapshot(snapshot)
        .withResource(resource)
        .withAction(action)
        .build()

      const result = yield* Effect.gen(function* () {
        const readers = yield* accessReadersEffect

        return {
          action: yield* readers.actions.getActionMetadataEffect({ actionId: action.id }),
          apiKeyScope: yield* readers.apiKeyScopes.getApiKeyScopeEffect({
            apiKeyId: apiKeyScope.apiKeyId,
            organizationId: "org_123",
          }),
          membership: yield* readers.memberships.findMembershipEffect({
            organizationId: "org_123",
            userId: "user_123",
          }),
          resource: yield* readers.resources.findResourceEffect({
            organizationId: "org_123",
            resourceId: "workspace_123",
            resourceType: "workspace",
          }),
          snapshot: yield* readers.agentPermissionSnapshots.findAgentPermissionSnapshotEffect({
            agentRunId: "agent_run_123",
            organizationId: "org_123",
          }),
          workspace: yield* readers.workspaces.findWorkspaceEffect({
            organizationId: "org_123",
            workspaceId: "workspace_123",
          }),
        }
      }).pipe(Effect.provide(memory.layer))

      assert.deepStrictEqual(result, {
        action,
        apiKeyScope,
        membership,
        resource,
        snapshot,
        workspace,
      })
      assert.deepStrictEqual(memory.calls.findMembership, [
        {
          organizationId: "org_123",
          userId: "user_123",
        },
      ])
      assert.deepStrictEqual(memory.calls.getActionMetadata, [{ actionId: "workspaces.get" }])
    })
  )

  it.effect("lets unit tests inject reader failures without product persistence", () =>
    Effect.gen(function* () {
      const memory = createMemoryAccessReaders()
      const readerError = new AccessReaderError({
        cause: new Error("reader unavailable"),
        operation: "findResource",
      })
      const layer = createAccessReadersLayer({
        ...memory.readers,
        resources: {
          findResourceEffect: () => Effect.fail(readerError),
        },
      })

      const error = yield* Effect.flip(
        Effect.gen(function* () {
          const resources = yield* AccessResourcesReaderService

          return yield* resources.findResourceEffect({
            organizationId: "org_123",
            resourceId: "workspace_123",
            resourceType: "workspace",
          })
        }).pipe(Effect.provide(layer))
      )

      assert.strictEqual(error, readerError)
      assert.strictEqual(error._tag, "AccessReaderError")
      assert.strictEqual(error.operation, "findResource")
    })
  )

  it.effect("models allow and deny scenarios through memory reader facts", () =>
    Effect.gen(function* () {
      const memory = createMemoryAccessReaders({
        actions: [
          buildAccessActionMetadataRecord({
            id: "workspaces.get",
            requiredPermissions: [
              buildAccessPermissionGrant({ permissions: ["read"], resource: "workspace" }),
            ],
          }),
          buildAccessActionMetadataRecord({
            id: "workspaces.update",
            kind: "mutation",
            requiredPermissions: [
              buildAccessPermissionGrant({ permissions: ["update"], resource: "workspace" }),
            ],
          }),
        ],
        agentPermissionSnapshots: [
          buildAccessAgentPermissionSnapshotRecord({
            allowedActionIds: ["workspaces.get"],
            permissions: [
              buildAccessPermissionGrant({ permissions: ["read"], resource: "workspace" }),
            ],
          }),
        ],
        memberships: [
          buildAccessMembershipRecord({
            permissions: [
              buildAccessPermissionGrant({ permissions: ["read"], resource: "workspace" }),
            ],
          }),
        ],
      })

      const facts = yield* Effect.gen(function* () {
        const readers = yield* accessReadersEffect

        return {
          allowedAction: yield* readers.actions.getActionMetadataEffect({
            actionId: "workspaces.get",
          }),
          deniedAction: yield* readers.actions.getActionMetadataEffect({
            actionId: "workspaces.update",
          }),
          membership: yield* readers.memberships.findMembershipEffect({
            organizationId: "org_123",
            userId: "user_123",
          }),
          snapshot: yield* readers.agentPermissionSnapshots.findAgentPermissionSnapshotEffect({
            agentRunId: "agent_run_123",
            organizationId: "org_123",
          }),
        }
      }).pipe(Effect.provide(memory.layer))

      assert.ok(facts.allowedAction)
      assert.ok(facts.deniedAction)
      assert.ok(facts.membership)
      assert.ok(facts.snapshot)
      assert.strictEqual(
        hasPermissionGrant(facts.membership.permissions, {
          permission: "read",
          resource: "workspace",
        }),
        true
      )
      assert.strictEqual(
        hasPermissionGrant(facts.membership.permissions, {
          permission: "update",
          resource: "workspace",
        }),
        false
      )
      assert.strictEqual(facts.snapshot.allowedActionIds.includes("workspaces.get"), true)
      assert.strictEqual(facts.snapshot.allowedActionIds.includes("workspaces.update"), false)
    })
  )

  it.effect("creates authorization-backed actor fact readers with normalized grants", () =>
    Effect.gen(function* () {
      const action = buildAccessActionMetadataRecord({
        id: "documents.create",
        requiredPermissions: [
          buildAccessPermissionGrant({
            permissions: ["create", "read"],
            resource: "document",
          }),
        ],
      })
      const readers = createAuthorizationAccessReaders({
        actionMetadata: {
          getActionMetadataEffect: () => Effect.succeed(action),
        },
        authorization: {
          actor: {
            apiKeyId: "key_123",
            configId: "org_test",
            environment: "test",
            organizationId: "org_123",
            type: "api_key",
          },
          permissionGrants: [
            buildAccessPermissionGrant({
              permissions: ["read", "create", "create"],
              resource: "document",
            }),
          ],
        },
        organizationId: "org_123",
        recordIdPrefix: "test_access",
      })

      const scope = yield* readers.apiKeyScopes.getApiKeyScopeEffect({
        apiKeyId: "key_123",
        organizationId: "org_123",
      })
      const missingScope = yield* readers.apiKeyScopes.getApiKeyScopeEffect({
        apiKeyId: "key_other",
        organizationId: "org_123",
      })
      const resource = yield* readers.resources.findResourceEffect({
        organizationId: "org_123",
        resourceId: "document_123",
        resourceType: "document",
      })

      assert.deepStrictEqual(scope?.permissions, [
        {
          permissions: ["create", "read"],
          resource: "document",
        },
      ])
      assert.strictEqual(missingScope, null)
      assert.strictEqual(resource, null)
    })
  )

  it("keeps memory reader adapters read-only", () => {
    const memory = createMemoryAccessReaders()
    const mutationMethodPattern = /^(create|delete|insert|remove|save|update|upsert)/
    const readMethodPattern = /^(find|get|list|resolve).+Effect$/

    for (const reader of Object.values(memory.readers)) {
      const methodNames = Object.keys(reader)

      assert.ok(methodNames.length > 0)

      for (const methodName of methodNames) {
        assert.match(methodName, readMethodPattern)
        assert.notMatch(methodName, mutationMethodPattern)
      }
    }
  })
})

function hasPermissionGrant(
  grants: readonly ReturnType<typeof buildAccessPermissionGrant>[],
  required: { readonly permission: string; readonly resource: string }
): boolean {
  const grantedKeys = new Set(
    grants.flatMap((grant) =>
      grant.permissions.map((permission) =>
        createAccessPermissionKey({
          permission,
          resource: grant.resource,
        })
      )
    )
  )

  return grantedKeys.has(createAccessPermissionKey(required))
}
