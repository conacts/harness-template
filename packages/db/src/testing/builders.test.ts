import { beforeEach, describe, expect, it } from "vitest"

import {
  memberBuilder,
  organizationBuilder,
  resetFactorySequence,
  userBuilder,
} from "./index.js"

describe("database builders", () => {
  beforeEach(() => {
    resetFactorySequence()
  })

  it("builds users through a fluent scenario API", () => {
    const user = userBuilder()
      .email("connor@example.test")
      .name("Connor")
      .emailVerified()
      .admin()
      .build()

    expect(user).toEqual({
      email: "connor@example.test",
      emailVerified: true,
      id: "user-0001",
      name: "Connor",
      role: "admin",
    })
  })

  it("builds organizations through a fluent scenario API", () => {
    const organization = organizationBuilder()
      .id("org_acme")
      .name("Acme")
      .slug("acme")
      .build()

    expect(organization).toEqual({
      id: "org_acme",
      name: "Acme",
      slug: "acme",
    })
  })

  it("builds members from user and organization references", () => {
    const testUser = userBuilder().id("user_1").build()
    const testOrganization = organizationBuilder().id("org_1").build()
    const membership = memberBuilder()
      .id("member_1")
      .forUser(testUser)
      .forOrganization(testOrganization)
      .admin()
      .build()

    expect(membership).toEqual({
      id: "member_1",
      organizationId: "org_1",
      role: "admin",
      userId: "user_1",
    })
  })

  it("fails loudly when a member is missing required references", () => {
    expect(() => memberBuilder().build()).toThrow(
      "memberBuilder requires organizationId and userId before build()."
    )
  })
})
