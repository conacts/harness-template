import { beforeEach, describe, expect, it } from "vitest"

import {
  memberBuilder,
  organizationBuilder,
  workspaceBuilder,
  resetFactorySequence,
  storageObjectBuilder,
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
      id: "user_0001",
      name: "Connor",
      role: "admin",
    })
  })

  it("builds organizations through a fluent scenario API", () => {
    const organization = organizationBuilder().id("org_acme").name("Acme").slug("acme").build()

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

  it("builds workspaces from organization references", () => {
    const testOrganization = organizationBuilder().id("org_1").build()
    const workspace = workspaceBuilder()
      .id("workspace_1")
      .forOrganization(testOrganization)
      .name("Control Plane")
      .slug("control-plane")
      .description("Harness-owned workspace")
      .build()

    expect(workspace).toEqual({
      description: "Harness-owned workspace",
      id: "workspace_1",
      name: "Control Plane",
      organizationId: "org_1",
      slug: "control-plane",
    })
  })

  it("fails loudly when a workspace is missing required fields", () => {
    expect(() => workspaceBuilder().build()).toThrow(
      "workspaceBuilder requires name and organizationId before build()."
    )
  })

  it("builds storage objects from owner references", () => {
    const testOrganization = organizationBuilder().id("org_1").build()
    const testUser = userBuilder().id("user_1").email("owner@example.test").build()
    const storageObject = storageObjectBuilder()
      .id("obj_1")
      .forOrganization(testOrganization)
      .createdBy(testUser)
      .file({
        byteSize: 2048,
        contentType: "application/pdf",
        originalFilename: "policy.pdf",
      })
      .purpose("document")
      .status("available")
      .build()

    expect(storageObject).toEqual({
      byteSize: 2048,
      contentType: "application/pdf",
      createdByUserId: "user_1",
      id: "obj_1",
      objectKey: "orgs/org_1/documents/obj_1",
      organizationId: "org_1",
      originalFilename: "policy.pdf",
      ownerId: "org_1",
      ownerType: "organization",
      purpose: "document",
      status: "available",
    })
  })

  it("fails loudly when a storage object is missing required fields", () => {
    expect(() => storageObjectBuilder().build()).toThrow(
      "storageObjectBuilder requires contentType, ownerId, ownerType, purpose before build()."
    )
  })
})
