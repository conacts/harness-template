import {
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

import { paymentsActionManifest } from "../actions.js"
import type { PaymentsAccessAuthorizationInput } from "./types.js"

export type PaymentsActionId = "payments.checkout_session.create" | "payments.status.get"

type RequirePaymentsActionAccessInput = {
  readonly actionId: PaymentsActionId
  readonly authorization: PaymentsAccessAuthorizationInput
  readonly organizationId: string
}

const paymentsActionMetadata = paymentsActionManifest.map(actionDefinitionToAccessActionMetadata)

export const requirePaymentsActionAccessEffect = Effect.fn("payments.service.requireActionAccess")(
  function* (input: RequirePaymentsActionAccessInput) {
    const readers = createPaymentsAccessReaders(input.authorization)

    return yield* requireAuthorizedEffect({
      actionId: input.actionId,
      actor: input.authorization.actor,
      organizationId: input.organizationId,
      resource: {
        id: null,
        organizationId: input.organizationId,
        type: resolvePaymentsResourceType(input.actionId),
        workspaceId: null,
      },
    }).pipe(Effect.provide(createAccessReadersLayer(readers)))
  }
)

function createPaymentsAccessReaders(
  authorization: PaymentsAccessAuthorizationInput
): AccessReaders {
  const actor = authorization.actor
  const permissionGrants = normalizePermissionGrants(authorization.permissionGrants ?? [])

  return {
    actions: {
      getActionMetadataEffect: (query) =>
        Effect.sync(() => findPaymentsActionMetadata(query.actionId)),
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
            id: `payments_access_snapshot_${query.agentRunId}`,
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
            id: `payments_access_membership_${query.userId}`,
            organizationId: query.organizationId,
            permissions: permissionGrants,
            role: "member",
            userId: query.userId,
          } satisfies AccessMembershipRecord
        }),
    },
    resources: {
      findResourceEffect: (query) =>
        Effect.sync(() => ({
          id: query.resourceId,
          organizationId: query.organizationId,
          type: query.resourceType,
          workspaceId: null,
        })),
    },
    workspaces: {
      findWorkspaceEffect: () => Effect.succeed(null),
    },
  }
}

function findPaymentsActionMetadata(actionId: string): AccessActionMetadataRecord | null {
  return paymentsActionMetadata.find((action) => action.id === actionId) ?? null
}

function resolvePaymentsResourceType(actionId: PaymentsActionId): string {
  switch (actionId) {
    case "payments.checkout_session.create":
      return "billing_checkout_session"
    case "payments.status.get":
      return "billing_status"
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
