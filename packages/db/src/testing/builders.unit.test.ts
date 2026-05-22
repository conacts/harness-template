import { beforeEach, describe, expect, it } from "vitest"

import {
  aiGenerationBuilder,
  conversationBuilder,
  conversationMessageBuilder,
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

  it("builds completed AI generations from organization, workspace, and user references", () => {
    const testOrganization = organizationBuilder().id("org_1").build()
    const testWorkspace = workspaceBuilder()
      .id("workspace_1")
      .forOrganization(testOrganization)
      .name("Control Plane")
      .build()
    const testUser = userBuilder().id("user_1").email("owner@example.test").build()
    const generation = aiGenerationBuilder()
      .id("ai_gen_1")
      .forOrganization(testOrganization)
      .forWorkspace(testWorkspace)
      .createdBy(testUser)
      .generateObject()
      .live()
      .model({
        model: "openai/gpt-4.1-mini",
        profile: "document-extraction",
        provider: "ai_gateway",
      })
      .completed({
        inputTokens: 10,
        outputHash: "sha256:output",
        outputTokens: 20,
      })
      .build()

    expect(generation).toEqual({
      completedAt: new Date("2026-01-01T00:00:00.000Z"),
      createdByUserId: "user_1",
      id: "ai_gen_1",
      inputTokens: 10,
      mode: "live",
      model: "openai/gpt-4.1-mini",
      modelProfile: "document-extraction",
      operationKind: "generate_object",
      organizationId: "org_1",
      outputHash: "sha256:output",
      outputTokens: 20,
      provider: "ai_gateway",
      status: "completed",
      totalTokens: 30,
      workspaceId: "workspace_1",
    })
  })

  it("fails loudly when an AI generation is missing organization ownership", () => {
    expect(() => aiGenerationBuilder().build()).toThrow(
      "aiGenerationBuilder requires organizationId before build()."
    )
  })

  it("builds organization-visible forked conversations from owner references", () => {
    const testOrganization = organizationBuilder().id("org_1").build()
    const testWorkspace = workspaceBuilder()
      .id("workspace_1")
      .forOrganization(testOrganization)
      .name("Control Plane")
      .build()
    const testUser = userBuilder().id("user_1").email("owner@example.test").build()
    const sourceConversation = conversationBuilder()
      .id("conv_source")
      .forOrganization(testOrganization)
      .ownedBy(testUser)
      .title("Original")
      .build()
    const conversation = conversationBuilder()
      .id("conv_1")
      .forOrganization(testOrganization)
      .forWorkspace(testWorkspace)
      .ownedBy(testUser)
      .title("Fork")
      .forkedFrom(sourceConversation)
      .sharedWithOrganization()
      .build()

    expect(conversation).toEqual({
      createdByActorId: "user_1",
      createdByActorType: "user",
      forkedFromConversationId: "conv_source",
      id: "conv_1",
      organizationId: "org_1",
      origin: "user",
      ownerUserId: "user_1",
      status: "active",
      title: "Fork",
      visibility: "organization",
      workspaceId: "workspace_1",
    })
  })

  it("builds assistant messages with AI generation references", () => {
    const testOrganization = organizationBuilder().id("org_1").build()
    const conversation = conversationBuilder()
      .id("conv_1")
      .forOrganization(testOrganization)
      .ownedBy("user_1")
      .build()
    const message = conversationMessageBuilder()
      .id("convmsg_1")
      .forConversation(conversation)
      .forOrganization(testOrganization)
      .assistant({ aiGenerationId: "ai_gen_1" })
      .parts([{ text: "Done", type: "text" }])
      .build()

    expect(message).toEqual({
      aiGenerationId: "ai_gen_1",
      conversationId: "conv_1",
      createdByActorType: "agent",
      id: "convmsg_1",
      organizationId: "org_1",
      partsJson: [{ text: "Done", type: "text" }],
      role: "assistant",
      source: "ai",
    })
  })

  it("fails loudly when conversation fixtures are missing required ownership", () => {
    expect(() => conversationBuilder().build()).toThrow(
      "conversationBuilder requires organizationId, ownerUserId before build()."
    )
  })

  it("fails loudly when conversation messages are missing required references", () => {
    expect(() => conversationMessageBuilder().build()).toThrow(
      "conversationMessageBuilder requires conversationId, organizationId before build()."
    )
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
