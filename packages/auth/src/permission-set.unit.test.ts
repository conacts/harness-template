import { describe, expect, it } from "vitest"

import { isApiPermissionSet, normalizeApiPermissionSet } from "./permission-set.js"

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
})
