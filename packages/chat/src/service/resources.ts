import { Effect } from "effect"

import { recordMessageCitationRecordedAuditEffect } from "../audit/index.js"
import {
  ensureChatActiveEffect,
  ensureChatInContextEffect,
  getChatMessageRecordEffect,
  getChatRecordEffect,
  normalizeContextEffect,
  normalizeMetadataEffect,
  normalizeOptionalNonNegativeIntegerEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
  resolveWorkspaceIdEffect,
} from "./context.js"
import type { ChatServiceDependencies } from "./dependencies.js"
import type {
  AttachChatMessageResourceInput,
  ChatOrganizationContext,
  ChatService,
  RecordChatMessageCitationInput,
} from "./types.js"

export function createResourceOperations(
  dependencies: ChatServiceDependencies
): Pick<ChatService, "attachChatMessageResourceEffect" | "recordChatMessageCitationEffect"> {
  const attachChatMessageResourceEffect = Effect.fn("chat.service.attachMessageResource")(
    function* (context: ChatOrganizationContext, input: AttachChatMessageResourceInput) {
      const normalizedContext = yield* normalizeContextEffect(context)
      const repository = yield* dependencies.resolveRepositoryEffect()

      const chat = yield* getChatRecordEffect(repository, {
        chatId: input.chatId,
        organizationId: normalizedContext.organizationId,
      })
      yield* ensureChatInContextEffect(normalizedContext, chat)
      yield* ensureChatActiveEffect(chat, "attach resource to")
      const message = yield* getChatMessageRecordEffect(repository, {
        chatId: input.chatId,
        chatMessageId: input.chatMessageId,
        organizationId: normalizedContext.organizationId,
      })
      const attachment = yield* repository.attachChatMessageResourceEffect({
        chatId: message.chatId,
        chatMessageId: message.id,
        createdAt: dependencies.now(),
        id: yield* normalizeRequiredTextEffect("attachmentId", dependencies.createAttachmentId()),
        label: yield* normalizeOptionalTextEffect("label", input.label),
        metadata: yield* normalizeMetadataEffect(input.metadata),
        organizationId: message.organizationId,
        resourceId: yield* normalizeRequiredTextEffect("resourceId", input.resourceId),
        resourceType: yield* normalizeRequiredTextEffect("resourceType", input.resourceType),
        storageObjectId: yield* normalizeOptionalTextEffect(
          "storageObjectId",
          input.storageObjectId
        ),
        workspaceId: yield* resolveWorkspaceIdEffect(normalizedContext, input.workspaceId, message),
      })

      return attachment
    }
  )

  const recordChatMessageCitationEffect = Effect.fn("chat.service.recordMessageCitation")(
    function* (context: ChatOrganizationContext, input: RecordChatMessageCitationInput) {
      const normalizedContext = yield* normalizeContextEffect(context)
      const repository = yield* dependencies.resolveRepositoryEffect()

      const chat = yield* getChatRecordEffect(repository, {
        chatId: input.chatId,
        organizationId: normalizedContext.organizationId,
      })
      yield* ensureChatInContextEffect(normalizedContext, chat)
      yield* ensureChatActiveEffect(chat, "record citation on")
      const message = yield* getChatMessageRecordEffect(repository, {
        chatId: input.chatId,
        chatMessageId: input.chatMessageId,
        organizationId: normalizedContext.organizationId,
      })
      const citation = yield* repository.recordChatMessageCitationEffect({
        chatId: message.chatId,
        chatMessageId: message.id,
        createdAt: dependencies.now(),
        documentChunkId: yield* normalizeOptionalTextEffect(
          "documentChunkId",
          input.documentChunkId
        ),
        documentId: yield* normalizeOptionalTextEffect("documentId", input.documentId),
        documentSourceSpanId: yield* normalizeOptionalTextEffect(
          "documentSourceSpanId",
          input.documentSourceSpanId
        ),
        id: yield* normalizeRequiredTextEffect("citationId", dependencies.createCitationId()),
        metadata: yield* normalizeMetadataEffect(input.metadata),
        organizationId: message.organizationId,
        partIndex: yield* normalizeOptionalNonNegativeIntegerEffect("partIndex", input.partIndex),
        quoteHash: yield* normalizeOptionalTextEffect("quoteHash", input.quoteHash),
        resourceId: yield* normalizeRequiredTextEffect("resourceId", input.resourceId),
        resourceType: yield* normalizeRequiredTextEffect("resourceType", input.resourceType),
        workspaceId: yield* resolveWorkspaceIdEffect(normalizedContext, input.workspaceId, message),
      })

      yield* recordMessageCitationRecordedAuditEffect(dependencies.auditService, {
        actor: normalizedContext.actor,
        citation,
        context: normalizedContext.auditContext,
      })

      return citation
    }
  )

  return {
    attachChatMessageResourceEffect,
    recordChatMessageCitationEffect,
  }
}
