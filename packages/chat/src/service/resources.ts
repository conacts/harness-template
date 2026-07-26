import { Effect } from "effect"

import { requireChatActionAccessEffect } from "../access.js"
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
  validateMessagePartIndexEffect,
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
      yield* requireChatActionAccessEffect({
        actionId: "chats.attachment.attach",
        authorization: normalizedContext.authorization,
        organizationId: normalizedContext.organizationId,
        workspaceId: normalizedContext.workspaceId,
      })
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
      const resourceId = yield* normalizeRequiredTextEffect("resourceId", input.resourceId)
      const resourceType = yield* normalizeRequiredTextEffect("resourceType", input.resourceType)
      const storageObjectId = yield* normalizeOptionalTextEffect(
        "storageObjectId",
        input.storageObjectId
      )
      const workspaceId = yield* resolveWorkspaceIdEffect(
        normalizedContext,
        input.workspaceId,
        message
      )

      yield* dependencies.linkedResources.validateAttachmentEffect({
        authorization: normalizedContext.authorization,
        organizationId: message.organizationId,
        resourceId,
        resourceType,
        storageObjectId,
        workspaceId,
      })

      const attachment = yield* repository.attachChatMessageResourceEffect({
        chatId: message.chatId,
        chatMessageId: message.id,
        createdAt: dependencies.now(),
        id: yield* normalizeRequiredTextEffect("attachmentId", dependencies.createAttachmentId()),
        label: yield* normalizeOptionalTextEffect("label", input.label),
        metadata: yield* normalizeMetadataEffect(input.metadata),
        organizationId: message.organizationId,
        resourceId,
        resourceType,
        storageObjectId,
        workspaceId,
      })

      return attachment
    }
  )

  const recordChatMessageCitationEffect = Effect.fn("chat.service.recordMessageCitation")(
    function* (context: ChatOrganizationContext, input: RecordChatMessageCitationInput) {
      const normalizedContext = yield* normalizeContextEffect(context)
      yield* requireChatActionAccessEffect({
        actionId: "chats.citation.record",
        authorization: normalizedContext.authorization,
        organizationId: normalizedContext.organizationId,
        workspaceId: normalizedContext.workspaceId,
      })
      const createdAt = dependencies.now()
      const documentChunkId = yield* normalizeOptionalTextEffect(
        "documentChunkId",
        input.documentChunkId
      )
      const documentId = yield* normalizeOptionalTextEffect("documentId", input.documentId)
      const documentSourceSpanId = yield* normalizeOptionalTextEffect(
        "documentSourceSpanId",
        input.documentSourceSpanId
      )
      const citationId = yield* normalizeRequiredTextEffect(
        "citationId",
        dependencies.createCitationId()
      )
      const metadata = yield* normalizeMetadataEffect(input.metadata)
      const partIndex = yield* normalizeOptionalNonNegativeIntegerEffect(
        "partIndex",
        input.partIndex
      )
      const quoteHash = yield* normalizeOptionalTextEffect("quoteHash", input.quoteHash)
      const resourceId = yield* normalizeRequiredTextEffect("resourceId", input.resourceId)
      const resourceType = yield* normalizeRequiredTextEffect("resourceType", input.resourceType)

      const resolvedRepository = yield* dependencies.resolveRepositoryEffect()
      const currentChat = yield* getChatRecordEffect(resolvedRepository, {
        chatId: input.chatId,
        organizationId: normalizedContext.organizationId,
      })
      yield* ensureChatInContextEffect(normalizedContext, currentChat)
      yield* ensureChatActiveEffect(currentChat, "record citation on")
      const currentMessage = yield* getChatMessageRecordEffect(resolvedRepository, {
        chatId: input.chatId,
        chatMessageId: input.chatMessageId,
        organizationId: normalizedContext.organizationId,
      })
      yield* validateMessagePartIndexEffect({
        message: currentMessage,
        partIndex,
      })
      const resolvedWorkspaceId = yield* resolveWorkspaceIdEffect(
        normalizedContext,
        input.workspaceId,
        currentMessage
      )
      yield* dependencies.linkedResources.validateCitationEffect({
        authorization: normalizedContext.authorization,
        documentChunkId,
        documentId,
        documentSourceSpanId,
        organizationId: currentMessage.organizationId,
        resourceId,
        resourceType,
        workspaceId: resolvedWorkspaceId,
      })

      const citation = yield* dependencies.runLifecycleTransactionEffect(
        ({ auditService, repository }) =>
          Effect.gen(function* () {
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
            yield* validateMessagePartIndexEffect({
              message,
              partIndex,
            })
            const workspaceId = yield* resolveWorkspaceIdEffect(
              normalizedContext,
              input.workspaceId,
              message
            )

            const record = yield* repository.recordChatMessageCitationEffect({
              chatId: message.chatId,
              chatMessageId: message.id,
              createdAt,
              documentChunkId,
              documentId,
              documentSourceSpanId,
              id: citationId,
              metadata,
              organizationId: message.organizationId,
              partIndex,
              quoteHash,
              resourceId,
              resourceType,
              workspaceId,
            })

            yield* recordMessageCitationRecordedAuditEffect(auditService, {
              actor: normalizedContext.actor,
              citation: record,
              context: normalizedContext.auditContext,
            })

            return record
          })
      )

      return citation
    }
  )

  return {
    attachChatMessageResourceEffect,
    recordChatMessageCitationEffect,
  }
}
