import { defineActionRegistry } from "@repo/actions"
import {
  createAccessReadersLayer,
  createActionRegistryAccessReader,
  requireAuthorizedEffect,
  type AccessActionMetadataReader,
  type AccessAgentPermissionSnapshotRecord,
  type AccessApiKeyScopeRecord,
  type AccessMembershipRecord,
  type AccessPermissionGrant,
  AccessReaderError,
  type AccessReaders,
} from "@repo/access"
import { Effect } from "effect"

import { exportActionManifest } from "../actions.js"
import type { ExportsRepository } from "../repository/index.js"
import type { ExportAccessAuthorizationInput } from "./types.js"

export type RequireCreateExportAccessInput = {
  readonly authorization: ExportAccessAuthorizationInput
  readonly organizationId: string
  readonly repository: ExportsRepository
  readonly workspaceId: string | null
}

export const requireCreateExportAccessEffect = Effect.fn("exports.service.requireCreateAccess")(
  function* (input: RequireCreateExportAccessInput) {
    const registry = yield* defineActionRegistry({
      actions: exportActionManifest,
    }).pipe(Effect.orDie)
    const readers = createCreateExportAccessReaders({
      actionMetadata: createActionRegistryAccessReader({ registry }),
      ...input,
    })

    return yield* requireAuthorizedEffect({
      actionId: "exports.create",
      actor: input.authorization.actor,
      organizationId: input.organizationId,
      resource: {
        organizationId: input.organizationId,
        type: "export_artifact",
        workspaceId: input.workspaceId,
      },
      workspaceId: input.workspaceId,
    }).pipe(Effect.provide(createAccessReadersLayer(readers)))
  }
)

function createCreateExportAccessReaders(
  input: RequireCreateExportAccessInput & {
    readonly actionMetadata: AccessActionMetadataReader
  }
): AccessReaders {
  const permissionGrants = normalizePermissionGrants(input.authorization.permissionGrants ?? [])
  const actor = input.authorization.actor

  return {
    actions: input.actionMetadata,
    agentPermissionSnapshots: {
      findAgentPermissionSnapshotEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "agent" ||
            actor.agentRunId !== query.agentRunId ||
            query.organizationId !== input.organizationId
          ) {
            return null
          }

          return {
            allowedActionIds: [...(input.authorization.allowedActionIds ?? [])],
            agentRunId: query.agentRunId,
            id: `export_access_snapshot_${query.agentRunId}`,
            organizationId: input.organizationId,
            permissions: permissionGrants,
            workspaceId: actor.workspaceId ?? null,
          } satisfies AccessAgentPermissionSnapshotRecord
        }),
    },
    apiKeyScopes: {
      getApiKeyScopeEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "api_key" ||
            actor.apiKeyId !== query.apiKeyId ||
            query.organizationId !== input.organizationId
          ) {
            return null
          }

          return {
            apiKeyId: query.apiKeyId,
            configId: actor.configId ?? null,
            environment: actor.environment ?? null,
            organizationId: input.organizationId,
            permissions: permissionGrants,
            workspaceId: actor.workspaceId ?? null,
          } satisfies AccessApiKeyScopeRecord
        }),
    },
    memberships: {
      findMembershipEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "user" ||
            actor.userId !== query.userId ||
            query.organizationId !== input.organizationId
          ) {
            return null
          }

          return {
            id: `export_access_membership_${query.userId}`,
            organizationId: input.organizationId,
            permissions: permissionGrants,
            role: "member",
            userId: query.userId,
          } satisfies AccessMembershipRecord
        }),
    },
    resources: {
      findResourceEffect: () => Effect.succeed(null),
    },
    workspaces: {
      findWorkspaceEffect: (query) =>
        input.repository
          .exportWorkspaceBelongsToOrganizationEffect({
            organizationId: query.organizationId,
            workspaceId: query.workspaceId,
          })
          .pipe(
            Effect.map((belongsToOrganization) =>
              belongsToOrganization
                ? {
                    id: query.workspaceId,
                    name: null,
                    organizationId: query.organizationId,
                    slug: null,
                  }
                : null
            ),
            Effect.mapError(
              (cause) =>
                new AccessReaderError({
                  cause,
                  operation: "exportsWorkspaceBelongsToOrganization",
                })
            )
          ),
    },
  }
}

function normalizePermissionGrants(
  grants: readonly AccessPermissionGrant[]
): readonly AccessPermissionGrant[] {
  return grants.map((grant) => ({
    permissions: [...new Set(grant.permissions)].sort(),
    resource: grant.resource,
  }))
}
