import { beforeEach, describe, expect, it } from "vitest"

import {
  buildAiGeneration,
  buildChat,
  buildChatMessage,
  buildChatStream,
  buildMember,
  buildOrganization,
  buildWorkspace,
  buildStorageObject,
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
      id: "user_0001",
      name: "Test User user_0001",
    })
  })

  it("creates unique organization inserts by default", () => {
    expect(buildOrganization()).toEqual({
      id: "organization_0001",
      name: "Test Organization organization_0001",
      slug: "organization-0001",
    })
    expect(buildOrganization()).toEqual({
      id: "organization_0002",
      name: "Test Organization organization_0002",
      slug: "organization-0002",
    })
  })

  it("creates member inserts with explicit foreign keys", () => {
    expect(
      buildMember({
        organizationId: "organization_0001",
        role: "owner",
        userId: "user_0001",
      })
    ).toEqual({
      id: "member_0001",
      organizationId: "organization_0001",
      role: "owner",
      userId: "user_0001",
    })
  })

  it("creates AI generation inserts with fake defaults", () => {
    expect(
      buildAiGeneration({
        organizationId: "organization_0001",
      })
    ).toEqual({
      id: "ai_gen_0001",
      mode: "fake",
      model: "fake-model",
      modelProfile: "default",
      operationKind: "generate_text",
      organizationId: "organization_0001",
      provider: "fake",
      status: "pending",
    })
  })

  it("creates chat inserts with explicit organization and owner", () => {
    expect(
      buildChat({
        organizationId: "organization_0001",
        ownerUserId: "user_0001",
      })
    ).toEqual({
      createdByActorId: "user_0001",
      createdByActorType: "user",
      id: "chat_0001",
      organizationId: "organization_0001",
      origin: "user",
      ownerUserId: "user_0001",
      status: "active",
      title: "Test Chat chat_0001",
      visibility: "private",
    })
  })

  it("creates immutable chat message inserts with text parts", () => {
    expect(
      buildChatMessage({
        chatId: "chat_0001",
        organizationId: "organization_0001",
      })
    ).toEqual({
      chatId: "chat_0001",
      createdByActorType: "user",
      id: "chatmsg_0001",
      organizationId: "organization_0001",
      partsJson: [{ text: "Hello", type: "text" }],
      role: "user",
      source: "human",
    })
  })

  it("creates pending chat stream inserts", () => {
    expect(
      buildChatStream({
        chatId: "chat_0001",
        organizationId: "organization_0001",
      })
    ).toEqual({
      chatId: "chat_0001",
      id: "chatstream_0001",
      organizationId: "organization_0001",
      status: "pending",
    })
  })

  it("creates workspace inserts with explicit organization ownership", () => {
    expect(
      buildWorkspace({
        organizationId: "organization_0001",
      })
    ).toEqual({
      id: "workspace_0001",
      name: "Test Workspace workspace_0001",
      organizationId: "organization_0001",
      slug: "workspace-0001",
    })
  })

  it("creates storage object inserts with owner metadata", () => {
    expect(
      buildStorageObject({
        contentType: "text/csv",
        ownerId: "organization_0001",
        ownerType: "organization",
        purpose: "export",
      })
    ).toEqual({
      byteSize: 1024,
      contentType: "text/csv",
      id: "obj_0001",
      objectKey: "orgs/organization_0001/exports/obj_0001",
      ownerId: "organization_0001",
      ownerType: "organization",
      purpose: "export",
    })
  })
})
