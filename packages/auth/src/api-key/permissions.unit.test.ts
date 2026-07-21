import { describe, expect, it } from "vitest"

import {
  isApiPermissionSet,
  normalizeApiPermissionSet,
  normalizeOrganizationApiKeyGrant,
} from "./permissions.js"

describe("api permission sets", () => {
  it("accepts permission sets as objects or encoded JSON", () => {
    const permissions = {
      member: ["read"],
      organization: ["read", "write"],
    }

    expect(normalizeApiPermissionSet(permissions)).toEqual(permissions)
    expect(normalizeApiPermissionSet(JSON.stringify(permissions))).toEqual(permissions)
    expect(normalizeApiPermissionSet(JSON.stringify(JSON.stringify(permissions)))).toEqual(
      permissions
    )
    expect(isApiPermissionSet(permissions)).toBe(true)
  })

  it("rejects malformed permission sets", () => {
    expect(normalizeApiPermissionSet(null)).toBeNull()
    expect(normalizeApiPermissionSet(undefined)).toBeNull()
    expect(normalizeApiPermissionSet("not-json")).toBeNull()
    expect(normalizeApiPermissionSet(["organization"])).toBeNull()
    expect(
      normalizeApiPermissionSet({
        organization: "read",
      })
    ).toBeNull()
    expect(
      normalizeApiPermissionSet({
        organization: ["read", 1],
      })
    ).toBeNull()
  })

  it("normalizes supported organization grants and adds workspace tenant gates", () => {
    expect(
      normalizeOrganizationApiKeyGrant({
        workspace: [" read ", "create", "read"],
      })
    ).toEqual({
      organization: ["read", "write"],
      workspace: ["create", "read"],
    })
    expect(
      normalizeOrganizationApiKeyGrant({
        member: ["read"],
        organization: ["read"],
      })
    ).toEqual({ member: ["read"], organization: ["read"] })
  })

  it("rejects empty grants and resources or actions outside the issuance vocabulary", () => {
    expect(normalizeOrganizationApiKeyGrant({})).toBeNull()
    expect(normalizeOrganizationApiKeyGrant({ document: ["read"] })).toBeNull()
    expect(normalizeOrganizationApiKeyGrant({ organization: ["delete"] })).toBeNull()
    expect(normalizeOrganizationApiKeyGrant({ workspace: [] })).toBeNull()
  })
})
