import { describe, expect, it } from "vitest"

import {
  apiKeyConfigDefinitions,
  apiKeyConfigs,
  apiKeyConfigIds,
  apiKeyEnvironments,
  apiKeyPrefixes,
  defaultApiKeyPermissions,
  isApiKeyConfigId,
  organizationApiKeyGrantVocabulary,
  organizationApiKeySelectableGrants,
  resolveApiKeyConfigIdFromKey,
  resolveApiKeyEnvironment,
  resolveApiKeyReferenceType,
} from "./policy.js"

describe("auth policy", () => {
  it("uses explicit config ids and recognizable prefixes", () => {
    expect(apiKeyConfigIds).toEqual({
      orgLive: "org_live",
      orgTest: "org_test",
      userDev: "user_dev",
    })
    expect(apiKeyPrefixes).toEqual({
      org_live: "org_live_",
      org_test: "org_test_",
      user_dev: "usr_dev_",
    })
  })

  it("derives policy helpers from canonical api key config definitions", () => {
    expect(apiKeyConfigs).toEqual(Object.values(apiKeyConfigDefinitions))
    expect(
      apiKeyConfigs.map((config) => ({
        configId: config.configId,
        environment: config.environment,
        prefix: config.prefix,
        referenceType: config.referenceType,
      }))
    ).toEqual([
      {
        configId: "org_live",
        environment: "live",
        prefix: "org_live_",
        referenceType: "organization",
      },
      {
        configId: "org_test",
        environment: "test",
        prefix: "org_test_",
        referenceType: "organization",
      },
      {
        configId: "user_dev",
        environment: "dev",
        prefix: "usr_dev_",
        referenceType: "user",
      },
    ])
  })

  it("keeps config ids, prefixes, and environments aligned", () => {
    const configIds = apiKeyConfigs.map((config) => config.configId)

    expect(new Set(configIds).size).toBe(configIds.length)
    expect(Object.values(apiKeyConfigIds)).toEqual(configIds)
    expect(Object.keys(apiKeyPrefixes)).toEqual(configIds)
    expect(Object.keys(apiKeyEnvironments)).toEqual(configIds)

    for (const config of apiKeyConfigs) {
      expect(apiKeyPrefixes[config.configId]).toBe(config.prefix)
      expect(apiKeyEnvironments[config.configId]).toBe(config.environment)
    }
  })

  it("maps api key configs to runtime environments", () => {
    expect(resolveApiKeyEnvironment("org_live")).toBe("live")
    expect(resolveApiKeyEnvironment("org_test")).toBe("test")
    expect(resolveApiKeyEnvironment("user_dev")).toBe("dev")
    expect(resolveApiKeyEnvironment("unknown")).toBe("internal")
  })

  it("maps api key configs to owner reference types", () => {
    expect(resolveApiKeyReferenceType("org_live")).toBe("organization")
    expect(resolveApiKeyReferenceType("org_test")).toBe("organization")
    expect(resolveApiKeyReferenceType("user_dev")).toBe("user")
    expect(resolveApiKeyReferenceType("unknown")).toBeNull()
  })

  it("identifies known api key config ids", () => {
    expect(isApiKeyConfigId("org_live")).toBe(true)
    expect(isApiKeyConfigId("org_test")).toBe(true)
    expect(isApiKeyConfigId("user_dev")).toBe(true)
    expect(isApiKeyConfigId("unknown")).toBe(false)
  })

  it("infers api key configs from configured prefixes", () => {
    expect(resolveApiKeyConfigIdFromKey("org_live_secret")).toBe("org_live")
    expect(resolveApiKeyConfigIdFromKey("org_test_secret")).toBe("org_test")
    expect(resolveApiKeyConfigIdFromKey("usr_dev_secret")).toBe("user_dev")
    expect(resolveApiKeyConfigIdFromKey("unknown_secret")).toBeNull()
    expect(resolveApiKeyConfigIdFromKey("org_live")).toBeNull()
    expect(resolveApiKeyConfigIdFromKey("org_test")).toBeNull()
    expect(resolveApiKeyConfigIdFromKey("usr_dev")).toBeNull()
  })

  it("starts API keys with narrow read permissions", () => {
    expect(defaultApiKeyPermissions).toEqual({
      member: ["read"],
      organization: ["read"],
    })
  })

  it("publishes one organization-key grant vocabulary for every product boundary", () => {
    expect(organizationApiKeyGrantVocabulary).toEqual({
      member: ["read"],
      organization: ["read", "write"],
      workspace: ["create", "delete", "read", "update"],
    })
    expect(organizationApiKeySelectableGrants).toHaveLength(6)
  })
})
