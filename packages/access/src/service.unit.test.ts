import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

import { AccessDeniedError } from "./errors.js"
import { authorizeEffect, requireAuthorizedEffect, requirePermissionEffect } from "./service.js"
import {
  buildAccessActionMetadataRecord,
  buildAccessAgentPermissionSnapshotRecord,
  buildAccessApiKeyScopeRecord,
  buildAccessMembershipRecord,
  buildAccessPermissionGrant,
  buildAccessResourceOwnershipRecord,
  buildAccessWorkspaceRecord,
  createMemoryAccessReaders,
} from "./testing/index.js"

describe("access authorization service", () => {
  it.effect(
    "allows a user action when membership, workspace, resource, and permissions match",
    () =>
      Effect.gen(function* () {
        const memory = createMemoryAccessReaders({
          actions: [
            buildAccessActionMetadataRecord({
              id: "workspaces.get",
              requiredPermissions: [
                buildAccessPermissionGrant({
                  permissions: ["read"],
                  resource: "workspace",
                }),
              ],
            }),
          ],
          memberships: [
            buildAccessMembershipRecord({
              permissions: [
                buildAccessPermissionGrant({
                  permissions: ["read"],
                  resource: "workspace",
                }),
              ],
            }),
          ],
          resources: [buildAccessResourceOwnershipRecord()],
          workspaces: [buildAccessWorkspaceRecord()],
        })

        const decision = yield* authorizeEffect({
          actionId: " workspaces.get ",
          actor: {
            organizationId: " org_123 ",
            type: " user ",
            userId: " user_123 ",
          },
          organizationId: " org_123 ",
          resource: {
            id: " workspace_123 ",
            organizationId: " org_123 ",
            type: " workspace ",
            workspaceId: " workspace_123 ",
          },
        }).pipe(Effect.provide(memory.layer))

        assert.deepStrictEqual(decision, {
          actionId: "workspaces.get",
          actorType: "user",
          allowed: true,
          organizationId: "org_123",
          reasonCode: "allowed",
          resourceId: "workspace_123",
          resourceType: "workspace",
          safeSummary: "Access allowed.",
          workspaceId: "workspace_123",
        })
        assert.deepStrictEqual(memory.calls.findWorkspace, [
          {
            organizationId: "org_123",
            workspaceId: "workspace_123",
          },
        ])
        assert.deepStrictEqual(memory.calls.findResource, [
          {
            organizationId: "org_123",
            resourceId: "workspace_123",
            resourceType: "workspace",
          },
        ])
      })
  )

  it.effect("denies user access with stable membership and permission reason codes", () =>
    Effect.gen(function* () {
      const noMembership = createMemoryAccessReaders({
        actions: [buildAccessActionMetadataRecord()],
      })
      const missingMembershipDecision = yield* authorizeEffect({
        actionId: "workspaces.get",
        actor: {
          type: "user",
          userId: "user_123",
        },
        organizationId: "org_123",
      }).pipe(Effect.provide(noMembership.layer))

      const missingPermission = createMemoryAccessReaders({
        actions: [
          buildAccessActionMetadataRecord({
            requiredPermissions: [
              buildAccessPermissionGrant({
                permissions: ["update"],
                resource: "workspace",
              }),
            ],
          }),
        ],
        memberships: [
          buildAccessMembershipRecord({
            permissions: [
              buildAccessPermissionGrant({
                permissions: ["read"],
                resource: "workspace",
              }),
            ],
          }),
        ],
      })
      const missingPermissionDecision = yield* authorizeEffect({
        actionId: "workspaces.get",
        actor: {
          type: "user",
          userId: "user_123",
        },
        organizationId: "org_123",
      }).pipe(Effect.provide(missingPermission.layer))

      assert.deepStrictEqual(missingMembershipDecision, {
        actionId: "workspaces.get",
        actorType: "user",
        allowed: false,
        organizationId: "org_123",
        reasonCode: "membership_missing",
        resourceId: null,
        resourceType: null,
        safeSummary: "Actor is not a member of this organization.",
        workspaceId: null,
      })
      assert.deepStrictEqual(missingPermissionDecision, {
        actionId: "workspaces.get",
        actorType: "user",
        allowed: false,
        organizationId: "org_123",
        reasonCode: "permission_missing",
        resourceId: null,
        resourceType: null,
        safeSummary: "Actor is missing required permission workspace:update.",
        workspaceId: null,
      })
    })
  )

  it.effect("denies missing action metadata and missing action permission declarations", () =>
    Effect.gen(function* () {
      const missingActionMetadata = createMemoryAccessReaders()
      const missingActionMetadataDecision = yield* authorizeEffect({
        actor: {
          type: "user",
          userId: "user_123",
        },
        organizationId: "org_123",
      }).pipe(Effect.provide(missingActionMetadata.layer))
      const actionWithoutPermissions = createMemoryAccessReaders({
        actions: [
          buildAccessActionMetadataRecord({
            id: "workspaces.get",
            requiredPermissions: [],
          }),
        ],
      })
      const actionPermissionMissingDecision = yield* authorizeEffect({
        actionId: "workspaces.get",
        actor: {
          type: "user",
          userId: "user_123",
        },
        organizationId: "org_123",
        requiredPermissions: [
          {
            permissions: ["read"],
            resource: "workspace",
          },
        ],
      }).pipe(Effect.provide(actionWithoutPermissions.layer))

      assert.strictEqual(missingActionMetadataDecision.allowed, false)
      assert.strictEqual(missingActionMetadataDecision.reasonCode, "action_metadata_missing")
      assert.strictEqual(
        missingActionMetadataDecision.safeSummary,
        "Access request must include an action id or explicit permission requirements."
      )
      assert.strictEqual(actionPermissionMissingDecision.allowed, false)
      assert.strictEqual(actionPermissionMissingDecision.reasonCode, "action_permission_missing")
      assert.strictEqual(
        actionPermissionMissingDecision.safeSummary,
        "Action does not declare permission requirements."
      )
    })
  )

  it.effect("fails requireAuthorizedEffect with AccessDeniedError on deny decisions", () =>
    Effect.gen(function* () {
      const memory = createMemoryAccessReaders({
        actions: [
          buildAccessActionMetadataRecord({
            id: "exports.create",
            requiredPermissions: [
              buildAccessPermissionGrant({
                permissions: ["create"],
                resource: "export_artifact",
              }),
            ],
          }),
        ],
        apiKeyScopes: [
          buildAccessApiKeyScopeRecord({
            permissions: [
              buildAccessPermissionGrant({
                permissions: ["read"],
                resource: "export_artifact",
              }),
            ],
          }),
        ],
      })

      const error = yield* Effect.flip(
        requireAuthorizedEffect({
          actionId: "exports.create",
          actor: {
            apiKeyId: "key_123",
            configId: "org_test",
            organizationId: "org_123",
            type: "api_key",
          },
          organizationId: "org_123",
        }).pipe(Effect.provide(memory.layer))
      )

      expect(error).toBeInstanceOf(AccessDeniedError)
      if (!(error instanceof AccessDeniedError)) {
        throw new Error("Expected AccessDeniedError.")
      }
      assert.strictEqual(error.reasonCode, "api_key_scope_denied")
      assert.strictEqual(
        error.safeSummary,
        "API key is missing required permission export_artifact:create."
      )
      assert.strictEqual(
        error.message,
        "API key is missing required permission export_artifact:create."
      )
    })
  )

  it.effect("checks direct permissions when no action manifest is involved", () =>
    Effect.gen(function* () {
      const memory = createMemoryAccessReaders({
        memberships: [
          buildAccessMembershipRecord({
            permissions: [
              buildAccessPermissionGrant({
                permissions: ["create"],
                resource: "export_artifact",
              }),
            ],
          }),
        ],
      })

      const allowed = yield* requirePermissionEffect({
        actor: {
          type: "user",
          userId: "user_123",
        },
        organizationId: "org_123",
        permission: " create ",
        permissionResource: " export_artifact ",
      }).pipe(Effect.provide(memory.layer))
      const denied = yield* authorizeEffect({
        actor: {
          type: "user",
          userId: "user_123",
        },
        organizationId: "org_123",
        requiredPermissions: [
          {
            permissions: ["delete"],
            resource: "export_artifact",
          },
        ],
      }).pipe(Effect.provide(memory.layer))

      assert.strictEqual(allowed.allowed, true)
      assert.strictEqual(allowed.actionId, null)
      assert.deepStrictEqual(memory.calls.getActionMetadata, [])
      assert.strictEqual(denied.allowed, false)
      assert.strictEqual(denied.reasonCode, "permission_missing")
      assert.strictEqual(
        denied.safeSummary,
        "Actor is missing required permission export_artifact:delete."
      )
    })
  )

  it.effect(
    "denies agent actions outside the run snapshot before checking delegated permissions",
    () =>
      Effect.gen(function* () {
        const memory = createMemoryAccessReaders({
          actions: [
            buildAccessActionMetadataRecord({
              id: "workspaces.update",
              kind: "mutation",
              requiredPermissions: [
                buildAccessPermissionGrant({
                  permissions: ["update"],
                  resource: "workspace",
                }),
              ],
            }),
          ],
          agentPermissionSnapshots: [
            buildAccessAgentPermissionSnapshotRecord({
              allowedActionIds: ["workspaces.get"],
              permissions: [
                buildAccessPermissionGrant({
                  permissions: ["update"],
                  resource: "workspace",
                }),
              ],
            }),
          ],
        })

        const decision = yield* authorizeEffect({
          actionId: "workspaces.update",
          actor: {
            agentRunId: "agent_run_123",
            organizationId: "org_123",
            type: "agent",
          },
          organizationId: "org_123",
        }).pipe(Effect.provide(memory.layer))

        assert.strictEqual(decision.allowed, false)
        assert.strictEqual(decision.reasonCode, "agent_action_denied")
        assert.strictEqual(decision.safeSummary, "Agent run is not allowed to invoke this action.")
      })
  )

  it.effect("denies resource and trusted actor scope failures with safe summaries", () =>
    Effect.gen(function* () {
      const resourceTenantMismatch = createMemoryAccessReaders({
        actions: [buildAccessActionMetadataRecord()],
        memberships: [buildAccessMembershipRecord()],
      })
      const resourceDecision = yield* authorizeEffect({
        actionId: "workspaces.get",
        actor: {
          type: "user",
          userId: "user_123",
        },
        organizationId: "org_123",
        resource: {
          id: "workspace_123",
          organizationId: "org_other",
          type: "workspace",
        },
      }).pipe(Effect.provide(resourceTenantMismatch.layer))
      const trustedActorMissing = createMemoryAccessReaders({
        actions: [
          buildAccessActionMetadataRecord({
            id: "workflows.resume",
            kind: "system",
            requiredPermissions: [
              buildAccessPermissionGrant({
                permissions: ["resume"],
                resource: "workflow",
              }),
            ],
          }),
        ],
      })
      const trustedActorDecision = yield* authorizeEffect({
        actionId: "workflows.resume",
        actor: {
          organizationId: "org_123",
          systemId: "system_123",
          type: "system",
        },
        organizationId: "org_123",
      }).pipe(Effect.provide(trustedActorMissing.layer))

      assert.strictEqual(resourceDecision.allowed, false)
      assert.strictEqual(resourceDecision.reasonCode, "resource_tenant_mismatch")
      assert.strictEqual(
        resourceDecision.safeSummary,
        "Resource is outside the requested organization."
      )
      assert.strictEqual(trustedActorDecision.allowed, false)
      assert.strictEqual(trustedActorDecision.reasonCode, "trusted_actor_required")
      assert.strictEqual(
        trustedActorDecision.safeSummary,
        "Action requires an explicitly trusted actor."
      )
    })
  )
})
