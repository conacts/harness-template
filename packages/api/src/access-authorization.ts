import { createAccessPermissionGrants, type AccessAuthorizationReaderInput } from "@repo/access"
import type { ApiActorContext } from "@repo/auth"

export function createApiKeyAccessAuthorization(
  actor: ApiActorContext
): AccessAuthorizationReaderInput {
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
