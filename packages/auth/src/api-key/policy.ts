import { apiKeyConfigs, findApiKeyConfig } from "./config.js"
import type { ApiKeyConfigId, ApiKeyEnvironment, ApiKeyReferenceType } from "./config.js"
import type { ApiKeyActorContext } from "../actor.js"

export { normalizeOrganizationApiKeyGrant } from "./permissions.js"

export {
  apiKeyConfigDefinitions,
  apiKeyConstraints,
  apiKeyConfigIds,
  apiKeyConfigs,
  apiKeyEnvironments,
  apiKeyPermissions,
  apiKeyPrefixes,
  defaultApiKeyPermissions,
  organizationApiKeyGrantVocabulary,
  organizationApiKeySelectableGrants,
} from "./config.js"

export type {
  ApiKeyConfigId,
  ApiKeyEnvironment,
  ApiKeyReferenceType,
  ApiPermissionSet,
  OrganizationApiKeyGrantResource,
  OrganizationApiKeyGrantSelection,
  OrganizationApiKeySelectableGrant,
} from "./config.js"

export type ApiActorContext = ApiKeyActorContext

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
