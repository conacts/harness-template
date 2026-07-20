import type { AccessPermissionGrant } from "@repo/access"
import { getProductActorId, type ProductActorContext, type ProductPermissionSet } from "@repo/auth"
import type { WorkspaceAccessAuthorizationInput, WorkspaceActorContext } from "@repo/workspaces"

export function createWorkspaceActorContext(actor: ProductActorContext): WorkspaceActorContext {
  const context: WorkspaceActorContext = {
    actorId: getProductActorId(actor),
    actorType: actor.actorType,
    authorization: createWorkspaceAccessAuthorization(actor),
    organizationId: actor.organizationId,
  }

  return actor.actorType === "api_key"
    ? {
        ...context,
        configId: actor.configId,
        environment: actor.environment,
      }
    : context
}

function createWorkspaceAccessAuthorization(
  actor: ProductActorContext
): WorkspaceAccessAuthorizationInput {
  if (actor.actorType === "user") {
    return {
      actor: {
        organizationId: actor.organizationId,
        type: "user",
        userId: actor.userId,
      },
      permissionGrants: createAccessPermissionGrants(actor.permissions),
    }
  }

  return {
    actor: {
      apiKeyId: actor.apiKeyId,
      configId: actor.configId,
      environment: actor.environment,
      organizationId: actor.organizationId,
      type: "api_key",
    },
    permissionGrants: createAccessPermissionGrants(actor.permissions),
  }
}

function createAccessPermissionGrants(
  permissions: ProductPermissionSet
): readonly AccessPermissionGrant[] {
  return Object.entries(permissions)
    .map(([resource, actions]) => ({
      permissions: [...new Set(actions)].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}
