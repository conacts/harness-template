import {
  actionDefinitionToAccessActionMetadata,
  AccessReaderError,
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
import type { WorkspaceServiceError } from "./errors.js"
import type { WorkspaceRepository } from "./repository.js"

export type WorkspaceActionId =
  | "workspaces.create"
  | "workspaces.delete"
  | "workspaces.get"
  | "workspaces.list"
  | "workspaces.update"

type RequireWorkspaceActionAccessInput = {
  readonly actionId: WorkspaceActionId
  readonly authorization: WorkspaceAccessAuthorizationInput
  readonly getRepositoryEffect: () => Effect.Effect<WorkspaceRepository, WorkspaceServiceError>
  readonly organizationId: string
}

const workspaceActionMetadata = workspaceActionManifest.map(actionDefinitionToAccessActionMetadata)

export const requireWorkspaceActionAccessEffect = Effect.fn(
  "workspaces.service.requireActionAccess"
)(function* (input: RequireWorkspaceActionAccessInput) {
  const readers = createWorkspaceAccessReaders(input.authorization, input.getRepositoryEffect)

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
  authorization: WorkspaceAccessAuthorizationInput,
  getRepositoryEffect: () => Effect.Effect<WorkspaceRepository, WorkspaceServiceError>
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
        Effect.gen(function* () {
          const repository = yield* getRepositoryEffect().pipe(
            Effect.mapError((cause) =>
              createWorkspaceAccessReaderError(cause, "workspaces.getRepositoryForAccess")
            )
          )
          const workspace = yield* repository
            .findWorkspaceByIdEffect({
              organizationId: query.organizationId,
              workspaceId: query.workspaceId,
            })
            .pipe(
              Effect.mapError((cause) =>
                createWorkspaceAccessReaderError(cause, "workspaces.findWorkspaceForAccess")
              )
            )

          return workspace
            ? {
                id: workspace.id,
                name: workspace.name,
                organizationId: workspace.organizationId,
                slug: workspace.slug,
              }
            : null
        }),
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

function createWorkspaceAccessReaderError(cause: unknown, operation: string): AccessReaderError {
  return new AccessReaderError({
    cause,
    operation,
  })
}
