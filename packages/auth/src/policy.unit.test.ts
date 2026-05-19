import { describe, expect, it } from "vitest"

import {
  apiKeyConfigIds,
  apiKeyPrefixes,
  defaultApiKeyPermissions,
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
    expect(resolveApiKeyReferenceType("unknown")).toBe("organization")
  })

  it("infers api key configs from configured prefixes", () => {
    expect(resolveApiKeyConfigIdFromKey("org_live_secret")).toBe("org_live")
    expect(resolveApiKeyConfigIdFromKey("org_test_secret")).toBe("org_test")
    expect(resolveApiKeyConfigIdFromKey("usr_dev_secret")).toBe("user_dev")
    expect(resolveApiKeyConfigIdFromKey("unknown_secret")).toBeNull()
  })

  it("starts API keys with narrow read permissions", () => {
    expect(defaultApiKeyPermissions).toEqual({
      member: ["read"],
      organization: ["read"],
    })
  })
})
