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

import { connectorActionManifest } from "../actions.js"
import type { ConnectorAccessAuthorizationInput } from "./types.js"

type ConnectorActionId =
  | "connectors.artifact.fetch"
  | "connectors.artifact.materialize"
  | "connectors.connection.create"
  | "connectors.connection.get"
  | "connectors.connection.health_check"
  | "connectors.connection.list"
  | "connectors.resources.list"
  | "connectors.sync.start"

type ConnectorAccessResourceType =
  | "connector_connection"
  | "connector_external_artifact"
  | "connector_external_resource"
  | "connector_sync_job"
  | "document_version"
  | "storage_object"

type RequireConnectorActionAccessInput = {
  readonly actionId: ConnectorActionId
  readonly authorization: ConnectorAccessAuthorizationInput | undefined
  readonly organizationId: string
  readonly resourceType: ConnectorAccessResourceType
}

const connectorActionMetadata = connectorActionManifest.map(actionDefinitionToAccessActionMetadata)

export const requireConnectorActionAccessEffect = Effect.fn(
  "connectors.service.requireActionAccess"
)(function* (input: RequireConnectorActionAccessInput) {
  if (!input.authorization) {
    return yield* Effect.fail(
      new AccessInputError({
        field: "authorization",
        message: "Connector action authorization is required.",
      })
    )
  }

  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const readers = createConnectorAccessReaders(input.authorization, organizationId)

  return yield* requireAuthorizedEffect({
    actionId: input.actionId,
    actor: input.authorization.actor,
    organizationId,
    resource: {
      id: null,
      organizationId,
      type: input.resourceType,
      workspaceId: null,
    },
  }).pipe(Effect.provide(createAccessReadersLayer(readers)))
})

function createConnectorAccessReaders(
  authorization: ConnectorAccessAuthorizationInput,
  organizationId: string
): AccessReaders {
  const actor = authorization.actor
  const permissionGrants = normalizePermissionGrants(authorization.permissionGrants ?? [])

  return {
    actions: {
      getActionMetadataEffect: (query) =>
        Effect.sync(() => findConnectorActionMetadata(query.actionId)),
    },
    agentPermissionSnapshots: {
      findAgentPermissionSnapshotEffect: (query) =>
        Effect.sync(() => {
          if (
            actor.type !== "agent" ||
            actor.agentRunId !== query.agentRunId ||
            query.organizationId !== organizationId
          ) {
            return null
          }

          return {
            allowedActionIds: [...(authorization.allowedActionIds ?? [])],
            agentRunId: query.agentRunId,
            id: `connector_access_snapshot_${query.agentRunId}`,
            organizationId,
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
            query.organizationId !== organizationId
          ) {
            return null
          }

          return {
            apiKeyId: query.apiKeyId,
            configId: actor.configId ?? null,
            environment: actor.environment ?? null,
            organizationId,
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
            query.organizationId !== organizationId
          ) {
            return null
          }

          return {
            id: `connector_access_membership_${query.userId}`,
            organizationId,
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
      findWorkspaceEffect: () => Effect.succeed(null),
    },
  }
}

function findConnectorActionMetadata(actionId: string): AccessActionMetadataRecord | null {
  return connectorActionMetadata.find((action) => action.id === actionId) ?? null
}

function normalizePermissionGrants(
  grants: readonly AccessPermissionGrant[]
): readonly AccessPermissionGrant[] {
  return grants.map((grant) => ({
    permissions: [...new Set(grant.permissions)].sort(),
    resource: grant.resource,
  }))
}

const normalizeRequiredTextEffect = Effect.fn("connectors.service.access.normalizeRequiredText")(
  function* (field: string, value: string) {
    const normalized = value.trim()

    if (!normalized) {
      return yield* Effect.fail(
        new AccessInputError({
          field,
          message: `${field} is required.`,
        })
      )
    }

    return normalized
  }
)
