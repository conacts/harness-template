import { describe, expect, it } from "vitest"

import {
  betterAuthApiKeyConfigurations,
  disabledBetterAuthApiKeyManagementPaths,
} from "./better-auth-config.js"
import { apiKeyConfigDefinitions, apiKeyConstraints, defaultApiKeyPermissions } from "./config.js"

describe("Better Auth API key configuration", () => {
  it("disables every raw API key plugin endpoint owned by the product", () => {
    expect(disabledBetterAuthApiKeyManagementPaths).toEqual([
      "/api-key/create",
      "/api-key/delete",
      "/api-key/get",
      "/api-key/list",
      "/api-key/update",
      "/api-key/verify",
    ])
  })

  it("aligns every configuration with the product limits and security contract", () => {
    expect(betterAuthApiKeyConfigurations).toHaveLength(3)

    for (const config of betterAuthApiKeyConfigurations) {
      expect(config).toMatchObject({
        disableKeyHashing: false,
        enableSessionForAPIKeys: false,
        keyExpiration: {
          disableCustomExpiresTime: false,
          maxExpiresIn: apiKeyConstraints.expiration.maximumDays,
          minExpiresIn: apiKeyConstraints.expiration.minimumDays,
        },
        maximumNameLength: apiKeyConstraints.name.maximumLength,
        minimumNameLength: apiKeyConstraints.name.minimumLength,
        permissions: {
          defaultPermissions: defaultApiKeyPermissions,
        },
        requireName: true,
        startingCharactersConfig: {
          charactersLength: apiKeyConstraints.startingCharactersLength,
          shouldStore: true,
        },
      })
    }
  })

  it("preserves environment-specific defaults while bounding custom expiration", () => {
    expect(
      betterAuthApiKeyConfigurations.map((config) => ({
        configId: config.configId,
        defaultExpiresIn: config.keyExpiration?.defaultExpiresIn,
        prefix: config.defaultPrefix,
        rateLimit: config.rateLimit,
        references: config.references,
      }))
    ).toEqual([
      {
        configId: "org_live",
        defaultExpiresIn: null,
        prefix: "org_live_",
        rateLimit: apiKeyConfigDefinitions.orgLive.rateLimit,
        references: "organization",
      },
      {
        configId: "org_test",
        defaultExpiresIn: apiKeyConfigDefinitions.orgTest.keyExpirationSeconds,
        prefix: "org_test_",
        rateLimit: apiKeyConfigDefinitions.orgTest.rateLimit,
        references: "organization",
      },
      {
        configId: "user_dev",
        defaultExpiresIn: apiKeyConfigDefinitions.userDev.keyExpirationSeconds,
        prefix: "usr_dev_",
        rateLimit: apiKeyConfigDefinitions.userDev.rateLimit,
        references: "user",
      },
    ])
  })
})
