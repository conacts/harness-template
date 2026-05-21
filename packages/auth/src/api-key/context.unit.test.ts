import { describe, expect, it } from "vitest"

import { createApiActorContext, hasApiPermission } from "./context.js"

describe("auth context", () => {
  it("normalizes an organization-owned API key into actor context", () => {
    expect(
      createApiActorContext({
        configId: "org_live",
        id: "key_123",
        permissions: JSON.stringify({
          organization: ["read"],
        }),
        referenceId: "org_123",
      })
    ).toEqual({
      actorType: "api_key",
      apiKeyId: "key_123",
      configId: "org_live",
      environment: "live",
      organizationId: "org_123",
      permissions: {
        organization: ["read"],
      },
    })
  })

  it("does not treat user dev keys as organization actors", () => {
    expect(
      createApiActorContext({
        configId: "user_dev",
        id: "key_123",
        referenceId: "user_123",
      }).organizationId
    ).toBeNull()
  })

  it("does not treat unknown API key configs as organization actors", () => {
    expect(
      createApiActorContext({
        configId: "unknown",
        id: "key_123",
        referenceId: "org_123",
      })
    ).toMatchObject({
      environment: "internal",
      organizationId: null,
    })
  })

  it("fails closed for malformed API key permissions", () => {
    expect(
      createApiActorContext({
        configId: "org_test",
        id: "key_123",
        permissions: "not-json",
        referenceId: "org_123",
      }).permissions
    ).toEqual({})
    expect(
      createApiActorContext({
        configId: "org_test",
        id: "key_123",
        permissions: JSON.stringify({
          organization: "read",
        }),
        referenceId: "org_123",
      }).permissions
    ).toEqual({})
    expect(
      createApiActorContext({
        configId: "org_test",
        id: "key_123",
        permissions: {
          organization: ["read", 1 as unknown as string],
        },
        referenceId: "org_123",
      }).permissions
    ).toEqual({})
  })

  it("checks required API permissions", () => {
    expect(
      hasApiPermission(
        {
          permissions: {
            organization: ["read", "write"],
          },
        },
        {
          organization: ["read"],
        }
      )
    ).toBe(true)
    expect(
      hasApiPermission(
        {
          permissions: {
            organization: ["read"],
          },
        },
        {
          organization: ["write"],
        }
      )
    ).toBe(false)
  })
})
