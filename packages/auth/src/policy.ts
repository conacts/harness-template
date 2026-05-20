import { apiKeyConfigs, findApiKeyConfig } from "./api-key-configs.js"
import type {
  ApiKeyConfigId,
  ApiKeyEnvironment,
  ApiKeyReferenceType,
  ApiPermissionSet,
} from "./api-key-configs.js"

export {
  apiKeyConfigDefinitions,
  apiKeyConfigIds,
  apiKeyConfigs,
  apiKeyEnvironments,
  apiKeyPermissions,
  apiKeyPrefixes,
  defaultApiKeyPermissions,
} from "./api-key-configs.js"

export type {
  ApiKeyConfigId,
  ApiKeyEnvironment,
  ApiKeyReferenceType,
  ApiPermissionSet,
} from "./api-key-configs.js"

export type ApiActorContext = {
  actorType: "api_key"
  apiKeyId: string
  configId: string
  environment: ApiKeyEnvironment
  organizationId: string | null
  permissions: ApiPermissionSet
}

export function isApiKeyConfigId(configId: string): configId is ApiKeyConfigId {
  return findApiKeyConfig(configId) !== null
}

export function resolveApiKeyEnvironment(configId: string): ApiKeyEnvironment {
  return findApiKeyConfig(configId)?.environment ?? "internal"
}

export function resolveApiKeyConfigIdFromKey(key: string): ApiKeyConfigId | null {
  for (const config of apiKeyConfigs) {
    if (key.startsWith(config.prefix)) {
      return config.configId
    }
  }

  return null
}

export function resolveApiKeyReferenceType(configId: string): ApiKeyReferenceType | null {
  return findApiKeyConfig(configId)?.referenceType ?? null
}
