import {
  AccessInputError,
  actionDefinitionToAccessActionMetadata,
  createAccessReadersLayer,
  requireAuthorizedEffect,
  type AccessActionMetadataRecord,
  type AccessAgentPermissionSnapshotRecord,
  type AccessApiKeyScopeRecord,
  type AccessMembershipRecord,
  type AccessPermissionGrant,
  type AccessReaders,
} from "@repo/access"
import { Effect } from "effect"

import { workspaceActionManifest } from "./actions.js"
import type { WorkspaceAccessAuthorizationInput } from "./actors.js"

export type WorkspaceActionId =
  | "workspaces.create"
  | "workspaces.delete"
  | "workspaces.get"
  | "workspaces.list"
  | "workspaces.update"

type RequireWorkspaceActionAccessInput = {
  readonly actionId: WorkspaceActionId
  readonly authorization: WorkspaceAccessAuthorizationInput | undefined
  readonly organizationId: string
}

const workspaceActionMetadata = workspaceActionManifest.map(actionDefinitionToAccessActionMetadata)

export const requireWorkspaceActionAccessEffect = Effect.fn(
  "workspaces.service.requireActionAccess"
)(function* (input: RequireWorkspaceActionAccessInput) {
  if (!input.authorization) {
    return yield* Effect.fail(
      new AccessInputError({
        field: "authorization",
        message: "Workspace action authorization is required.",
      })
    )
  }

  const readers = createWorkspaceAccessReaders(input.authorization)

  return yield* requireAuthorizedEffect({
    actionId: input.actionId,
    actor: input.authorization.actor,
    organizationId: input.organizationId,
    resource: {
      id: null,
      organizationId: input.organizationId,
      type: "workspace",
      workspaceId: null,
    },
  }).pipe(Effect.provide(createAccessReadersLayer(readers)))
})

function createWorkspaceAccessReaders(
  authorization: WorkspaceAccessAuthorizationInput
): AccessReaders {
  const actor = authorization.actor
  const permissionGrants = normalizePermissionGrants(authorization.permissionGrants ?? [])

  return {
    actions: {
      getActionMetadataEffect: (query) =>
        Effect.sync(() => findWorkspaceActionMetadata(query.actionId)),
    },
    agentPermissionSnapshots: {
      findAgentPermissionSnapshotEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "agent" ||
            actor.agentRunId !== query.agentRunId ||
            actor.organizationId !== query.organizationId
          ) {
            return null
          }

          return {
            allowedActionIds: [...(authorization.allowedActionIds ?? [])],
            agentRunId: query.agentRunId,
            id: `workspace_access_snapshot_${query.agentRunId}`,
            organizationId: query.organizationId,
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
            actor.organizationId !== query.organizationId
          ) {
            return null
          }

          return {
            apiKeyId: query.apiKeyId,
            configId: actor.configId ?? null,
            environment: actor.environment ?? null,
            organizationId: query.organizationId,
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
            actor.organizationId !== query.organizationId
          ) {
            return null
          }

          return {
            id: `workspace_access_membership_${query.userId}`,
            organizationId: query.organizationId,
            permissions: permissionGrants,
            role: "member",
            userId: query.userId,
          } satisfies AccessMembershipRecord
        }),
    },
    resources: {
      findResourceEffect: (query) =>
        Effect.sync(() => {
          if (query.resourceType !== "workspace") {
            return null
          }

          return {
            id: query.resourceId,
            organizationId: query.organizationId,
            type: "workspace",
            workspaceId: null,
          }
        }),
    },
    workspaces: {
      findWorkspaceEffect: (query) =>
        Effect.sync(() => ({
          id: query.workspaceId,
          name: null,
          organizationId: query.organizationId,
          slug: null,
        })),
    },
  }
}

function findWorkspaceActionMetadata(actionId: string): AccessActionMetadataRecord | null {
  return workspaceActionMetadata.find((action) => action.id === actionId) ?? null
}

function normalizePermissionGrants(
  grants: readonly AccessPermissionGrant[]
): readonly AccessPermissionGrant[] {
  return grants.map((grant) => ({
    permissions: [...new Set(grant.permissions)].sort(),
    resource: grant.resource,
  }))
}
