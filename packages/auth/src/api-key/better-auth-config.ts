import type { ApiKeyConfigurationOptions } from "@better-auth/api-key"

import { apiKeyConfigs, apiKeyConstraints, type ApiKeyConfig } from "./config.js"

export const disabledBetterAuthApiKeyManagementPaths: string[] = [
  "/api-key/create",
  "/api-key/delete",
  "/api-key/get",
  "/api-key/list",
  "/api-key/update",
  "/api-key/verify",
]

export const betterAuthApiKeyConfigurations = apiKeyConfigs.map(createBetterAuthApiKeyConfig)

function createBetterAuthApiKeyConfig(config: ApiKeyConfig): ApiKeyConfigurationOptions {
  return {
    configId: config.configId,
    defaultPrefix: config.prefix,
    disableKeyHashing: false,
    enableMetadata: true,
    enableSessionForAPIKeys: false,
    keyExpiration: {
      defaultExpiresIn: "keyExpirationSeconds" in config ? config.keyExpirationSeconds : null,
      disableCustomExpiresTime: false,
      maxExpiresIn: apiKeyConstraints.expiration.maximumDays,
      minExpiresIn: apiKeyConstraints.expiration.minimumDays,
    },
    maximumNameLength: apiKeyConstraints.name.maximumLength,
    minimumNameLength: apiKeyConstraints.name.minimumLength,
    permissions: {
      defaultPermissions: config.defaultPermissions,
    },
    rateLimit: config.rateLimit,
    references: config.referenceType,
    requireName: true,
    startingCharactersConfig: {
      charactersLength: apiKeyConstraints.startingCharactersLength,
      shouldStore: true,
    },
  }
}
