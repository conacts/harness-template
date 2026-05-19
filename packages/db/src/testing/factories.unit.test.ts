import { beforeEach, describe, expect, it } from "vitest"

import {
  buildMember,
  buildOrganization,
  buildProject,
  buildUser,
  resetFactorySequence,
} from "./factories/index.js"

describe("database factories", () => {
  beforeEach(() => {
    resetFactorySequence()
  })

  it("creates deterministic user inserts with overrides", () => {
    expect(buildUser({ email: "connor@example.test" })).toEqual({
      email: "connor@example.test",
      emailVerified: false,
      id: "user-0001",
      name: "Test User user-0001",
    })
  })

  it("creates unique organization inserts by default", () => {
    expect(buildOrganization()).toEqual({
      id: "organization-0001",
      name: "Test Organization organization-0001",
      slug: "organization-0001",
    })
    expect(buildOrganization()).toEqual({
      id: "organization-0002",
      name: "Test Organization organization-0002",
      slug: "organization-0002",
    })
  })

  it("creates member inserts with explicit foreign keys", () => {
    expect(
      buildMember({
        organizationId: "organization-0001",
        role: "owner",
        userId: "user-0001",
      })
    ).toEqual({
      id: "member-0001",
      organizationId: "organization-0001",
      role: "owner",
      userId: "user-0001",
    })
  })

  it("creates project inserts with explicit organization ownership", () => {
    expect(
      buildProject({
        organizationId: "organization-0001",
      })
    ).toEqual({
      id: "project-0001",
      name: "Test Project project-0001",
      organizationId: "organization-0001",
      slug: "project-0001",
    })
  })
})
