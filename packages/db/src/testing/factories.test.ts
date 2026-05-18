import { describe, expect, it } from "vitest"

import {
  buildMembership,
  buildOrganization,
  buildUser,
  resetFactorySequence,
} from "./factories.js"

describe("database factories", () => {
  it("creates deterministic user inserts with overrides", () => {
    resetFactorySequence()

    expect(buildUser({ email: "connor@example.test" })).toEqual({
      email: "connor@example.test",
      name: "Test User user-0001",
    })
  })

  it("creates unique organization inserts by default", () => {
    resetFactorySequence()

    expect(buildOrganization()).toEqual({
      name: "Test Organization organization-0001",
      slug: "organization-0001",
    })
    expect(buildOrganization()).toEqual({
      name: "Test Organization organization-0002",
      slug: "organization-0002",
    })
  })

  it("creates membership inserts with explicit foreign keys", () => {
    expect(
      buildMembership({
        organizationId: "00000000-0000-0000-0000-000000000002",
        role: "owner",
        userId: "00000000-0000-0000-0000-000000000001",
      })
    ).toEqual({
      organizationId: "00000000-0000-0000-0000-000000000002",
      role: "owner",
      userId: "00000000-0000-0000-0000-000000000001",
    })
  })
})
