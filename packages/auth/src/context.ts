import {
  type ApiActorContext,
  type ApiPermissionSet,
  resolveApiKeyEnvironment,
  resolveApiKeyReferenceType,
} from "./policy.js"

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
    permissions: normalizePermissions(apiKey.permissions),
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

function normalizePermissions(permissions: VerifiedApiKey["permissions"]): ApiPermissionSet {
  if (!permissions) {
    return {}
  }

  if (typeof permissions === "string") {
    try {
      const parsed = JSON.parse(permissions)

      return isPermissionSet(parsed) ? parsed : {}
    } catch {
      return {}
    }
  }

  return isPermissionSet(permissions) ? permissions : {}
}

function isPermissionSet(value: unknown): value is ApiPermissionSet {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false
  }

  return Object.values(value).every(
    (actions) => Array.isArray(actions) && actions.every((action) => typeof action === "string")
  )
}
