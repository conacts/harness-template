export const apiKeyConfigIds = {
  orgLive: "org_live",
  orgTest: "org_test",
  userDev: "user_dev",
} as const

export const apiKeyPrefixes = {
  [apiKeyConfigIds.orgLive]: "org_live_",
  [apiKeyConfigIds.orgTest]: "org_test_",
  [apiKeyConfigIds.userDev]: "usr_dev_",
} as const

export const apiKeyEnvironments = {
  [apiKeyConfigIds.orgLive]: "live",
  [apiKeyConfigIds.orgTest]: "test",
  [apiKeyConfigIds.userDev]: "dev",
} as const

export const apiKeyPermissions = {
  apiKey: ["create", "read", "update", "delete"],
  member: ["read", "write"],
  organization: ["read", "write"],
} as const

export const defaultApiKeyPermissions = {
  member: ["read"],
  organization: ["read"],
} satisfies ApiPermissionSet

export type ApiKeyConfigId =
  (typeof apiKeyConfigIds)[keyof typeof apiKeyConfigIds]

export type ApiKeyEnvironment =
  | (typeof apiKeyEnvironments)[keyof typeof apiKeyEnvironments]
  | "internal"

export type ApiPermissionSet = Record<string, string[]>

export type ApiKeyReferenceType = "organization" | "user"

export type ApiActorContext = {
  actorType: "api_key"
  apiKeyId: string
  configId: string
  environment: ApiKeyEnvironment
  organizationId: string | null
  permissions: ApiPermissionSet
}

export function resolveApiKeyEnvironment(configId: string): ApiKeyEnvironment {
  if (configId in apiKeyEnvironments) {
    return apiKeyEnvironments[configId as ApiKeyConfigId]
  }

  return "internal"
}

export function resolveApiKeyConfigIdFromKey(
  key: string
): ApiKeyConfigId | null {
  for (const [configId, prefix] of Object.entries(apiKeyPrefixes)) {
    if (key.startsWith(prefix)) {
      return configId as ApiKeyConfigId
    }
  }

  return null
}

export function resolveApiKeyReferenceType(
  configId: string
): ApiKeyReferenceType {
  return configId === apiKeyConfigIds.userDev ? "user" : "organization"
}
