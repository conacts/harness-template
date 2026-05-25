import type { ApiActorContext, ApiPermissionSet } from "@repo/auth"
import {
  actionDefinitionToAccessActionMetadata,
  createAccessReadersLayer,
  requireAuthorizedEffect,
  type AccessActionMetadataRecord,
  type AccessApiKeyScopeRecord,
  type AccessPermissionGrant,
  type AccessReaders,
} from "@repo/access"
import { paymentsActionManifest } from "@repo/payments"
import { Effect } from "effect"

type PaymentsActionId = "payments.checkout_session.create" | "payments.status.get"

type RequirePaymentsAccessInput = {
  readonly actionId: PaymentsActionId
  readonly actor: ApiActorContext
  readonly organizationId: string
}

const paymentsActionMetadata = paymentsActionManifest.map(actionDefinitionToAccessActionMetadata)

export const requirePaymentsActionAccessEffect = Effect.fn(
  "api.payments.service.requireActionAccess"
)(function* (input: RequirePaymentsAccessInput) {
  const readers = createPaymentsAccessReaders(input)

  return yield* requireAuthorizedEffect({
    actionId: input.actionId,
    actor: {
      apiKeyId: input.actor.apiKeyId,
      configId: input.actor.configId,
      environment: input.actor.environment,
      organizationId: input.actor.organizationId,
      type: "api_key",
    },
    organizationId: input.organizationId,
    resource: {
      id: null,
      organizationId: input.organizationId,
      type: resolvePaymentsResourceType(input.actionId),
      workspaceId: null,
    },
  }).pipe(Effect.provide(createAccessReadersLayer(readers)))
})

function createPaymentsAccessReaders(input: RequirePaymentsAccessInput): AccessReaders {
  const permissionGrants = createAccessPermissionGrants(input.actor.permissions)

  return {
    actions: {
      getActionMetadataEffect: (query) =>
        Effect.sync(() => findPaymentsActionMetadata(query.actionId)),
    },
    agentPermissionSnapshots: {
      findAgentPermissionSnapshotEffect: (query) =>
        Effect.sync(() => {
          void query

          return null
        }),
    },
    apiKeyScopes: {
      getApiKeyScopeEffect: (query) =>
        Effect.sync(() => {
          if (
            input.actor.apiKeyId !== query.apiKeyId ||
            input.actor.organizationId !== query.organizationId
          ) {
            return null
          }

          return {
            apiKeyId: query.apiKeyId,
            configId: input.actor.configId,
            environment: input.actor.environment,
            organizationId: query.organizationId,
            permissions: permissionGrants,
            workspaceId: null,
          } satisfies AccessApiKeyScopeRecord
        }),
    },
    memberships: {
      findMembershipEffect: (query) =>
        Effect.sync(() => {
          void query

          return null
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
      findWorkspaceEffect: (query) =>
        Effect.sync(() => {
          void query

          return null
        }),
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

function createAccessPermissionGrants(
  permissions: ApiPermissionSet
): readonly AccessPermissionGrant[] {
  return Object.entries(permissions)
    .map(([resource, actions]) => ({
      permissions: [...new Set(actions)].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}
