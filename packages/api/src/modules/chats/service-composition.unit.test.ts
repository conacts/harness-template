import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import {
  ChatLinkedResourceNotFoundError,
  type ChatLinkedResourceValidator,
  type ChatService,
  type CreateChatServiceOptions,
} from "@repo/chat"
import type { CreateOwnerPackageChatLinkedResourceValidatorOptions } from "@repo/chat/owner-validation"
import { chatTestDate, createMemoryChatRepository } from "@repo/chat/testing"
import { createEvidenceService } from "@repo/evidence"
import { buildEvidenceClaimRecord, createMemoryEvidenceRepository } from "@repo/evidence/testing"
import { Effect } from "effect"
import { assert, beforeEach, describe, it, vi } from "vitest"

const compositionMocks = vi.hoisted(() => ({
  createChatService: vi.fn<(options?: CreateChatServiceOptions) => ChatService>(),
  createOwnerPackageChatLinkedResourceValidator:
    vi.fn<
      (
        options?: CreateOwnerPackageChatLinkedResourceValidatorOptions
      ) => ChatLinkedResourceValidator
    >(),
}))

vi.mock("@repo/chat", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@repo/chat")>()

  return {
    ...actual,
    createChatService: compositionMocks.createChatService,
  }
})

vi.mock("@repo/chat/owner-validation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@repo/chat/owner-validation")>()

  return {
    ...actual,
    createOwnerPackageChatLinkedResourceValidator:
      compositionMocks.createOwnerPackageChatLinkedResourceValidator,
  }
})

import { createChatsApiService } from "./service.js"

const linkedResourceActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    chat: ["create", "read", "write"],
    chat_message: ["create", "read"],
    chat_message_attachment: ["create"],
    evidence_citation: ["read"],
    evidence_claim: ["read"],
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("createChatsApiService default composition", () => {
  beforeEach(() => {
    compositionMocks.createChatService.mockReset()
    compositionMocks.createOwnerPackageChatLinkedResourceValidator.mockReset()
  })

  it("uses owner-backed validation for supported linked resources", async () => {
    const actualChat = await vi.importActual<typeof import("@repo/chat")>("@repo/chat")
    const actualOwnerValidation = await vi.importActual<
      typeof import("@repo/chat/owner-validation")
    >("@repo/chat/owner-validation")
    const repository = createMemoryChatRepository()
    const audit = createAuditService({
      createId: createIdSequence(["audit_1", "audit_2"]),
      getRepository: () => createMemoryAuditEventRepository(),
      now: () => chatTestDate,
    })
    const evidence = createEvidenceService({
      getRepository: () =>
        createMemoryEvidenceRepository({
          claims: [
            buildEvidenceClaimRecord({
              id: "eclaim_allowed",
              organizationId: "org_123",
              workspaceId: "workspace_123",
            }),
            buildEvidenceClaimRecord({
              id: "eclaim_sibling",
              organizationId: "org_123",
              workspaceId: "workspace_456",
            }),
          ],
          workspaceLinks: [
            { id: "workspace_123", organizationId: "org_123" },
            { id: "workspace_456", organizationId: "org_123" },
          ],
        }),
      persistenceMode: "direct",
    })
    const linkedResources = actualOwnerValidation.createOwnerPackageChatLinkedResourceValidator({
      evidence,
    })

    compositionMocks.createOwnerPackageChatLinkedResourceValidator.mockReturnValue(linkedResources)
    compositionMocks.createChatService.mockImplementation(
      (options: CreateChatServiceOptions = {}): ChatService =>
        actualChat.createChatService({
          audit,
          createAttachmentId: () => "chatatt_1",
          createChatId: () => "chat_1",
          createMessageId: () => "chatmsg_1",
          executionLinks: options.executionLinks,
          getRepository: () => repository,
          linkedResources: options.linkedResources,
          now: () => chatTestDate,
          persistenceMode: "direct",
        })
    )

    const service = createChatsApiService()
    const chat = await Effect.runPromise(
      service.createChatEffect(linkedResourceActor, {
        ownerUserId: "user_123",
        title: "Evidence review",
        workspaceId: "workspace_123",
      })
    )
    const message = await Effect.runPromise(
      service.postMessageEffect(linkedResourceActor, {
        chatId: chat.id,
        values: {
          parts: [{ text: "Review these claims.", type: "text" }],
          role: "user",
          source: "human",
          workspaceId: "workspace_123",
        },
      })
    )
    const attachment = await Effect.runPromise(
      service.attachResourceEffect(linkedResourceActor, {
        chatId: chat.id,
        values: {
          chatMessageId: message.id,
          resourceId: "eclaim_allowed",
          resourceType: "evidence_claim",
          workspaceId: "workspace_123",
        },
      })
    )
    const siblingError = await Effect.runPromise(
      Effect.flip(
        service.attachResourceEffect(linkedResourceActor, {
          chatId: chat.id,
          values: {
            chatMessageId: message.id,
            resourceId: "eclaim_sibling",
            resourceType: "evidence_claim",
            workspaceId: "workspace_123",
          },
        })
      )
    )

    assert.strictEqual(
      compositionMocks.createOwnerPackageChatLinkedResourceValidator.mock.calls.length,
      1
    )
    assert.deepStrictEqual(
      compositionMocks.createOwnerPackageChatLinkedResourceValidator.mock.calls[0],
      []
    )
    assert.strictEqual(
      compositionMocks.createChatService.mock.calls[0]?.[0]?.linkedResources,
      linkedResources
    )
    assert.strictEqual(attachment.resourceId, "eclaim_allowed")
    assert.ok(siblingError instanceof ChatLinkedResourceNotFoundError)
    assert.deepStrictEqual(
      repository.listAttachments().map((record) => record.resourceId),
      ["eclaim_allowed"]
    )
  })
})

function createIdSequence(values: readonly string[]): () => string {
  const remaining = [...values]

  return () => {
    const value = remaining.shift()

    if (value === undefined || value.length === 0) {
      throw new Error("No ids remain in test id sequence.")
    }

    return value
  }
}
