import { Effect } from "effect"

import { requireChatActionAccessEffect } from "../access.js"
import { recordChatArchivedAuditEffect, recordChatCreatedAuditEffect } from "../audit/index.js"
import { ChatNotFoundError } from "../errors.js"
import {
  ensureChatActiveEffect,
  ensureChatInContextEffect,
  getChatRecordEffect,
  isChatVisibleToContext,
  maxChatListLimit,
  normalizeContextEffect,
  normalizeLimitEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
  resolveWorkspaceIdEffect,
  validateChatOwnerVisibilityEffect,
} from "./context.js"
import type { ChatServiceDependencies } from "./dependencies.js"
import type {
  ArchiveChatChatInput,
  ChatOrganizationContext,
  ChatService,
  CreateChatChatInput,
  GetChatChatInput,
  ListChatChatsInput,
} from "./types.js"

export function createChatOperations(
  dependencies: ChatServiceDependencies
): Pick<
  ChatService,
  | "archiveChatEffect"
  | "createChatEffect"
  | "getChatEffect"
  | "getChatTranscriptEffect"
  | "listChatsEffect"
> {
  const createChatEffect = Effect.fn("chat.service.createChat")(function* (
    context: ChatOrganizationContext,
    input: CreateChatChatInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    yield* requireChatActionAccessEffect({
      actionId: "chats.create",
      authorization: normalizedContext.authorization,
      organizationId: normalizedContext.organizationId,
      workspaceId: normalizedContext.workspaceId,
    })
    const forkedFromChatId = yield* normalizeOptionalTextEffect(
      "forkedFromChatId",
      input.forkedFromChatId
    )

    const createdAt = dependencies.now()
    const chatId = yield* normalizeRequiredTextEffect("chatId", dependencies.createChatId())
    const ownerUserId = yield* normalizeRequiredTextEffect("ownerUserId", input.ownerUserId)
    const title = yield* normalizeRequiredTextEffect("title", input.title)
    const visibility = input.visibility ?? "private"
    yield* validateChatOwnerVisibilityEffect({
      context: normalizedContext,
      ownerUserId,
      visibility,
    })

    const chat = yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const forkedFromChat =
          forkedFromChatId !== null && forkedFromChatId.length > 0
            ? yield* getChatRecordEffect(repository, {
                chatId: forkedFromChatId,
                organizationId: normalizedContext.organizationId,
              })
            : undefined

        if (forkedFromChat) {
          yield* ensureChatInContextEffect(normalizedContext, forkedFromChat)
        }

        const workspaceId = yield* resolveWorkspaceIdEffect(
          normalizedContext,
          input.workspaceId,
          forkedFromChat
        )
        const record = yield* repository.createChatEffect({
          createdAt,
          createdByActor: normalizedContext.actor,
          forkedFromChatId,
          id: chatId,
          organizationId: normalizedContext.organizationId,
          origin: input.origin ?? "user",
          ownerUserId,
          status: "active",
          title,
          updatedAt: createdAt,
          visibility,
          workspaceId,
        })

        yield* recordChatCreatedAuditEffect(auditService, {
          actor: normalizedContext.actor,
          context: normalizedContext.auditContext,
          chat: record,
        })

        return record
      })
    )

    return chat
  })

  const listChatsEffect = Effect.fn("chat.service.listChats")(function* (
    context: ChatOrganizationContext,
    input: ListChatChatsInput = {}
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    yield* requireChatActionAccessEffect({
      actionId: "chats.list",
      authorization: normalizedContext.authorization,
      organizationId: normalizedContext.organizationId,
      workspaceId: normalizedContext.workspaceId,
    })
    const repository = yield* dependencies.resolveRepositoryEffect()
    const limit = yield* normalizeLimitEffect(input.limit)

    const chats = yield* repository.listChatsEffect({
      limit: maxChatListLimit,
      organizationId: normalizedContext.organizationId,
      ownerUserId: yield* normalizeOptionalTextEffect("ownerUserId", input.ownerUserId),
      status: input.status,
      visibility: input.visibility,
      workspaceId:
        input.workspaceId === undefined
          ? (normalizedContext.workspaceId ?? undefined)
          : yield* resolveWorkspaceIdEffect(normalizedContext, input.workspaceId),
    })

    return chats.filter((chat) => isChatVisibleToContext(normalizedContext, chat)).slice(0, limit)
  })

  const getChatEffect = Effect.fn("chat.service.getChat")(function* (
    context: ChatOrganizationContext,
    input: GetChatChatInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    yield* requireChatActionAccessEffect({
      actionId: "chats.get",
      authorization: normalizedContext.authorization,
      organizationId: normalizedContext.organizationId,
      workspaceId: normalizedContext.workspaceId,
    })
    const repository = yield* dependencies.resolveRepositoryEffect()
    const chat = yield* getChatRecordEffect(repository, {
      chatId: input.chatId,
      organizationId: normalizedContext.organizationId,
    })

    return yield* ensureChatInContextEffect(normalizedContext, chat)
  })

  const getChatTranscriptEffect = Effect.fn("chat.service.getChatTranscript")(function* (
    context: ChatOrganizationContext,
    input: GetChatChatInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    yield* requireChatActionAccessEffect({
      actionId: "chats.messages.list",
      authorization: normalizedContext.authorization,
      organizationId: normalizedContext.organizationId,
      workspaceId: normalizedContext.workspaceId,
    })
    const repository = yield* dependencies.resolveRepositoryEffect()
    const chatId = yield* normalizeRequiredTextEffect("chatId", input.chatId)
    const transcript = yield* repository.getChatTranscriptEffect({
      chatId,
      organizationId: normalizedContext.organizationId,
    })

    if (!transcript) {
      return yield* Effect.fail(
        new ChatNotFoundError({
          resourceId: chatId,
          resourceType: "chat",
        })
      )
    }

    yield* ensureChatInContextEffect(normalizedContext, transcript.chat)

    return transcript
  })

  const archiveChatEffect = Effect.fn("chat.service.archiveChat")(function* (
    context: ChatOrganizationContext,
    input: ArchiveChatChatInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    yield* requireChatActionAccessEffect({
      actionId: "chats.archive",
      authorization: normalizedContext.authorization,
      organizationId: normalizedContext.organizationId,
      workspaceId: normalizedContext.workspaceId,
    })
    const archivedAt = dependencies.now()

    const archived = yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, repository }) =>
        Effect.gen(function* () {
          const chat = yield* getChatRecordEffect(repository, {
            chatId: input.chatId,
            organizationId: normalizedContext.organizationId,
          })
          yield* ensureChatInContextEffect(normalizedContext, chat)
          yield* ensureChatActiveEffect(chat, "archive")

          const record = yield* repository.archiveChatEffect({
            archivedAt,
            chatId: chat.id,
            organizationId: chat.organizationId,
          })

          if (!record) {
            return yield* Effect.fail(
              new ChatNotFoundError({
                resourceId: chat.id,
                resourceType: "chat",
              })
            )
          }

          yield* recordChatArchivedAuditEffect(auditService, {
            actor: normalizedContext.actor,
            context: normalizedContext.auditContext,
            chat: record,
          })

          return record
        })
    )

    return archived
  })

  return {
    archiveChatEffect,
    createChatEffect,
    getChatEffect,
    getChatTranscriptEffect,
    listChatsEffect,
  }
}
