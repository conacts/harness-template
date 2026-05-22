import { Effect } from "effect"

import { recordMessageCitationRecordedAuditEffect } from "../audit/index.js"
import {
  ensureConversationActiveEffect,
  ensureConversationInContextEffect,
  getConversationMessageRecordEffect,
  getConversationRecordEffect,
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
): Pick<
  ChatService,
  "attachConversationMessageResourceEffect" | "recordConversationMessageCitationEffect"
> {
  const attachConversationMessageResourceEffect = Effect.fn("chat.service.attachMessageResource")(
    function* (context: ChatOrganizationContext, input: AttachChatMessageResourceInput) {
      const normalizedContext = yield* normalizeContextEffect(context)
      const repository = yield* dependencies.resolveRepositoryEffect()

      const conversation = yield* getConversationRecordEffect(repository, {
        conversationId: input.conversationId,
        organizationId: normalizedContext.organizationId,
      })
      yield* ensureConversationInContextEffect(normalizedContext, conversation)
      yield* ensureConversationActiveEffect(conversation, "attach resource to")
      const message = yield* getConversationMessageRecordEffect(repository, {
        conversationId: input.conversationId,
        conversationMessageId: input.conversationMessageId,
        organizationId: normalizedContext.organizationId,
      })
      const attachment = yield* repository.attachConversationMessageResourceEffect({
        conversationId: message.conversationId,
        conversationMessageId: message.id,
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

  const recordConversationMessageCitationEffect = Effect.fn("chat.service.recordMessageCitation")(
    function* (context: ChatOrganizationContext, input: RecordChatMessageCitationInput) {
      const normalizedContext = yield* normalizeContextEffect(context)
      const repository = yield* dependencies.resolveRepositoryEffect()

      const conversation = yield* getConversationRecordEffect(repository, {
        conversationId: input.conversationId,
        organizationId: normalizedContext.organizationId,
      })
      yield* ensureConversationInContextEffect(normalizedContext, conversation)
      yield* ensureConversationActiveEffect(conversation, "record citation on")
      const message = yield* getConversationMessageRecordEffect(repository, {
        conversationId: input.conversationId,
        conversationMessageId: input.conversationMessageId,
        organizationId: normalizedContext.organizationId,
      })
      const citation = yield* repository.recordConversationMessageCitationEffect({
        conversationId: message.conversationId,
        conversationMessageId: message.id,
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
    attachConversationMessageResourceEffect,
    recordConversationMessageCitationEffect,
  }
}
