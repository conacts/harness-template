import { createAccessPermissionGrants, type AccessAuthorizationReaderInput } from "@repo/access"
import type { ProductActorContext } from "@repo/auth"

export function createProductActorAccessAuthorization(
  actor: ProductActorContext
): AccessAuthorizationReaderInput {
  const permissionGrants = createAccessPermissionGrants(actor.permissions)

  switch (actor.actorType) {
    case "api_key":
      return {
        actor: {
          apiKeyId: actor.apiKeyId,
          configId: actor.configId,
          environment: actor.environment,
          organizationId: actor.organizationId,
          type: "api_key",
        },
        permissionGrants,
      }
    case "user":
      return {
        actor: {
          organizationId: actor.organizationId,
          type: "user",
          userId: actor.userId,
        },
        permissionGrants,
      }
  }

  const exhaustive: never = actor
  return exhaustive
}
