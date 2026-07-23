import { Effect } from "effect"

import type {
  AccessActionMetadataReader,
  AccessAgentPermissionSnapshotRecord,
  AccessApiKeyScopeRecord,
  AccessMembershipRecord,
  AccessPermissionGrant,
  AccessReaders,
  AccessResourcesReader,
  AccessWorkspacesReader,
} from "./readers.js"
import type { AccessActorInput } from "./vocabulary.js"

export type AccessAuthorizationReaderInput = {
  readonly actor: AccessActorInput
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly AccessPermissionGrant[]
}

export type AccessPermissionSet = Readonly<Record<string, readonly string[]>>

export type CreateAuthorizationAccessReadersInput = {
  readonly actionMetadata: AccessActionMetadataReader
  readonly authorization: AccessAuthorizationReaderInput
  readonly organizationId: string
  readonly recordIdPrefix: string
  readonly resources?: AccessResourcesReader
  readonly workspaces?: AccessWorkspacesReader
}

export function createAuthorizationAccessReaders(
  input: CreateAuthorizationAccessReadersInput
): AccessReaders {
  const actor = input.authorization.actor
  const permissionGrants = normalizeAccessPermissionGrants(
    input.authorization.permissionGrants ?? []
  )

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
            id: `${input.recordIdPrefix}_snapshot_${query.agentRunId}`,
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
            query.organizationId !== input.organizationId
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
            query.organizationId !== input.organizationId
          ) {
            return null
          }

          return {
            id: `${input.recordIdPrefix}_membership_${query.userId}`,
            organizationId: query.organizationId,
            permissions: permissionGrants,
            role: "member",
            userId: query.userId,
          } satisfies AccessMembershipRecord
        }),
    },
    resources: input.resources ?? denyAccessReaders.resources,
    workspaces: input.workspaces ?? denyAccessReaders.workspaces,
  }
}

export const denyAccessReaders: Pick<AccessReaders, "resources" | "workspaces"> = {
  resources: {
    findResourceEffect: () => Effect.succeed(null),
  },
  workspaces: {
    findWorkspaceEffect: () => Effect.succeed(null),
  },
}

export function normalizeAccessPermissionGrants(
  grants: readonly AccessPermissionGrant[]
): readonly AccessPermissionGrant[] {
  return grants.map((grant) => ({
    permissions: [...new Set(grant.permissions)].sort(),
    resource: grant.resource,
  }))
}

export function createAccessPermissionGrants(
  permissions: AccessPermissionSet
): readonly AccessPermissionGrant[] {
  return [
    ...normalizeAccessPermissionGrants(
      Object.entries(permissions).map(([resource, actions]) => ({
        permissions: actions,
        resource,
      }))
    ),
  ].sort((left, right) => left.resource.localeCompare(right.resource))
}
