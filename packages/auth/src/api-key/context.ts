import {
  type ApiActorContext,
  type ApiPermissionSet,
  resolveApiKeyEnvironment,
  resolveApiKeyReferenceType,
} from "./policy.js"
import { normalizeApiPermissionSet } from "./permissions.js"
import { hasProductPermission } from "../actor.js"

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
  return hasProductPermission(context, required)
}
