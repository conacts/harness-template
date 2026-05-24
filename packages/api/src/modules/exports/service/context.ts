import type { AuditActor } from "@repo/audit"
import type { ApiActorContext, ApiPermissionSet } from "@repo/auth"
import type { ExportAccessAuthorizationInput } from "@repo/exports"
import { Effect } from "effect"

import { ExportsOrganizationForbiddenError } from "../errors.js"

export const assertOrganizationAccessEffect = Effect.fn(
  "api.exports.service.assertOrganizationAccess"
)(function* (actor: ApiActorContext, organizationId: string) {
  if (actor.organizationId !== organizationId) {
    return yield* Effect.fail(
      new ExportsOrganizationForbiddenError({
        actorOrganizationId: actor.organizationId,
        organizationId,
      })
    )
  }
})

export function createAuditActor(actor: ApiActorContext): AuditActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

export function createAccessAuthorization(actor: ApiActorContext): ExportAccessAuthorizationInput {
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
  permissions: ApiPermissionSet
): ExportAccessAuthorizationInput["permissionGrants"] {
  return Object.entries(permissions)
    .map(([resource, actions]) => ({
      permissions: [...new Set(actions)].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}
