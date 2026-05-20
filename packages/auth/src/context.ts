import {
  type ApiActorContext,
  type ApiPermissionSet,
  resolveApiKeyEnvironment,
  resolveApiKeyReferenceType,
} from "./policy.js"
import { normalizeApiPermissionSet } from "./permission-set.js"

type VerifiedApiKey = {
  configId: string
  id: string
  permissions?: ApiPermissionSet | string | null
  referenceId: string
}

export function createApiActorContext(apiKey: VerifiedApiKey): ApiActorContext {
  const environment = resolveApiKeyEnvironment(apiKey.configId)
  const referenceType = resolveApiKeyReferenceType(apiKey.configId)

  return {
    actorType: "api_key",
    apiKeyId: apiKey.id,
    configId: apiKey.configId,
    environment,
    organizationId: referenceType === "organization" ? apiKey.referenceId : null,
    permissions: normalizeApiPermissionSet(apiKey.permissions) ?? {},
  }
}

export function hasApiPermission(
  context: Pick<ApiActorContext, "permissions">,
  required: ApiPermissionSet
): boolean {
  return Object.entries(required).every(([resource, actions]) => {
    const grantedActions = context.permissions[resource] ?? []

    return actions.every((action) => grantedActions.includes(action))
  })
}
