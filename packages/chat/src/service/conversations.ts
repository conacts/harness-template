import { Effect } from "effect"

import {
  recordConversationArchivedAuditEffect,
  recordConversationCreatedAuditEffect,
} from "../audit/index.js"
import { ChatNotFoundError } from "../errors.js"
import {
  ensureConversationActiveEffect,
  ensureConversationInContextEffect,
  getConversationRecordEffect,
  normalizeContextEffect,
  normalizeLimitEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
  resolveWorkspaceIdEffect,
} from "./context.js"
import type { ChatServiceDependencies } from "./dependencies.js"
import type {
  ArchiveChatConversationInput,
  ChatOrganizationContext,
  ChatService,
  CreateChatConversationInput,
  GetChatConversationInput,
  ListChatConversationsInput,
} from "./types.js"

export function createConversationOperations(
  dependencies: ChatServiceDependencies
): Pick<
  ChatService,
  | "archiveConversationEffect"
  | "createConversationEffect"
  | "getConversationEffect"
  | "getConversationTranscriptEffect"
  | "listConversationsEffect"
> {
  const createConversationEffect = Effect.fn("chat.service.createConversation")(function* (
    context: ChatOrganizationContext,
    input: CreateChatConversationInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()
    const forkedFromConversationId = yield* normalizeOptionalTextEffect(
      "forkedFromConversationId",
      input.forkedFromConversationId
    )

    const forkedFromConversation = forkedFromConversationId
      ? yield* getConversationRecordEffect(repository, {
          conversationId: forkedFromConversationId,
          organizationId: normalizedContext.organizationId,
        })
      : undefined

    if (forkedFromConversation) {
      yield* ensureConversationInContextEffect(normalizedContext, forkedFromConversation)
    }

    const createdAt = dependencies.now()
    const conversation = yield* repository.createConversationEffect({
      createdAt,
      createdByActor: normalizedContext.actor,
      forkedFromConversationId,
      id: yield* normalizeRequiredTextEffect("conversationId", dependencies.createConversationId()),
      organizationId: normalizedContext.organizationId,
      origin: input.origin ?? "user",
      ownerUserId: yield* normalizeRequiredTextEffect("ownerUserId", input.ownerUserId),
      status: "active",
      title: yield* normalizeRequiredTextEffect("title", input.title),
      updatedAt: createdAt,
      visibility: input.visibility ?? "private",
      workspaceId: yield* resolveWorkspaceIdEffect(
        normalizedContext,
        input.workspaceId,
        forkedFromConversation
      ),
    })

    yield* recordConversationCreatedAuditEffect(dependencies.auditService, {
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      conversation,
    })

    return conversation
  })

  const listConversationsEffect = Effect.fn("chat.service.listConversations")(function* (
    context: ChatOrganizationContext,
    input: ListChatConversationsInput = {}
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* repository.listConversationsEffect({
      limit: yield* normalizeLimitEffect(input.limit),
      organizationId: normalizedContext.organizationId,
      ownerUserId: yield* normalizeOptionalTextEffect("ownerUserId", input.ownerUserId),
      status: input.status,
      visibility: input.visibility,
      workspaceId:
        input.workspaceId === undefined
          ? (normalizedContext.workspaceId ?? undefined)
          : yield* resolveWorkspaceIdEffect(normalizedContext, input.workspaceId),
    })
  })

  const getConversationEffect = Effect.fn("chat.service.getConversation")(function* (
    context: ChatOrganizationContext,
    input: GetChatConversationInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()
    const conversation = yield* getConversationRecordEffect(repository, {
      conversationId: input.conversationId,
      organizationId: normalizedContext.organizationId,
    })

    return yield* ensureConversationInContextEffect(normalizedContext, conversation)
  })

  const getConversationTranscriptEffect = Effect.fn("chat.service.getConversationTranscript")(
    function* (context: ChatOrganizationContext, input: GetChatConversationInput) {
      const normalizedContext = yield* normalizeContextEffect(context)
      const repository = yield* dependencies.resolveRepositoryEffect()
      const conversationId = yield* normalizeRequiredTextEffect(
        "conversationId",
        input.conversationId
      )
      const transcript = yield* repository.getConversationTranscriptEffect({
        conversationId,
        organizationId: normalizedContext.organizationId,
      })

      if (!transcript) {
        return yield* Effect.fail(
          new ChatNotFoundError({
            resourceId: conversationId,
            resourceType: "conversation",
          })
        )
      }

      yield* ensureConversationInContextEffect(normalizedContext, transcript.conversation)

      return transcript
    }
  )

  const archiveConversationEffect = Effect.fn("chat.service.archiveConversation")(function* (
    context: ChatOrganizationContext,
    input: ArchiveChatConversationInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()
    const conversation = yield* getConversationRecordEffect(repository, {
      conversationId: input.conversationId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureConversationInContextEffect(normalizedContext, conversation)
    yield* ensureConversationActiveEffect(conversation, "archive")
    const archived = yield* repository.archiveConversationEffect({
      archivedAt: dependencies.now(),
      conversationId: conversation.id,
      organizationId: conversation.organizationId,
    })

    if (!archived) {
      return yield* Effect.fail(
        new ChatNotFoundError({
          resourceId: conversation.id,
          resourceType: "conversation",
        })
      )
    }

    yield* recordConversationArchivedAuditEffect(dependencies.auditService, {
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      conversation: archived,
    })

    return archived
  })

  return {
    archiveConversationEffect,
    createConversationEffect,
    getConversationEffect,
    getConversationTranscriptEffect,
    listConversationsEffect,
  }
}
