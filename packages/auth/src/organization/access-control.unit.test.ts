import { describe, expect, it } from "vitest"

import { resolveOrganizationRolePermissions } from "./access-control.js"

describe("organization role permissions", () => {
  it("preserves the Better Auth owner role and grants full workspace access", () => {
    expect(resolveOrganizationRolePermissions("owner")).toMatchObject({
      organization: ["delete", "read", "update", "write"],
      workspace: ["create", "delete", "read", "update"],
    })
  })

  it("keeps ordinary members read-only for the generic application core", () => {
    expect(resolveOrganizationRolePermissions("member")).toMatchObject({
      member: ["read"],
      organization: ["read"],
      workspace: ["read"],
    })
  })

  it("merges multiple roles and fails closed for unknown roles", () => {
    expect(resolveOrganizationRolePermissions("member,admin").workspace).toEqual([
      "create",
      "delete",
      "read",
      "update",
    ])
    expect(resolveOrganizationRolePermissions("custom-role")).toEqual({})
  })
})
