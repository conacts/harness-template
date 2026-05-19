import { describe, expect, it } from "vitest"

import {
  apiKeyConfigIds,
  apiKeyPrefixes,
  defaultApiKeyPermissions,
  resolveApiKeyEnvironment,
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

  it("starts API keys with narrow read permissions", () => {
    expect(defaultApiKeyPermissions).toEqual({
      member: ["read"],
      organization: ["read"],
    })
  })
})
