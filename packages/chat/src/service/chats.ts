import { Effect } from "effect"

import { recordChatArchivedAuditEffect, recordChatCreatedAuditEffect } from "../audit/index.js"
import { ChatNotFoundError } from "../errors.js"
import {
  ensureChatActiveEffect,
  ensureChatInContextEffect,
  getChatRecordEffect,
  normalizeContextEffect,
  normalizeLimitEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
  resolveWorkspaceIdEffect,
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
    const repository = yield* dependencies.resolveRepositoryEffect()
    const forkedFromChatId = yield* normalizeOptionalTextEffect(
      "forkedFromChatId",
      input.forkedFromChatId
    )

    const forkedFromChat = forkedFromChatId
      ? yield* getChatRecordEffect(repository, {
          chatId: forkedFromChatId,
          organizationId: normalizedContext.organizationId,
        })
      : undefined

    if (forkedFromChat) {
      yield* ensureChatInContextEffect(normalizedContext, forkedFromChat)
    }

    const createdAt = dependencies.now()
    const chat = yield* repository.createChatEffect({
      createdAt,
      createdByActor: normalizedContext.actor,
      forkedFromChatId,
      id: yield* normalizeRequiredTextEffect("chatId", dependencies.createChatId()),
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
        forkedFromChat
      ),
    })

    yield* recordChatCreatedAuditEffect(dependencies.auditService, {
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      chat,
    })

    return chat
  })

  const listChatsEffect = Effect.fn("chat.service.listChats")(function* (
    context: ChatOrganizationContext,
    input: ListChatChatsInput = {}
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* repository.listChatsEffect({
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

  const getChatEffect = Effect.fn("chat.service.getChat")(function* (
    context: ChatOrganizationContext,
    input: GetChatChatInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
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
    const repository = yield* dependencies.resolveRepositoryEffect()
    const chat = yield* getChatRecordEffect(repository, {
      chatId: input.chatId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureChatInContextEffect(normalizedContext, chat)
    yield* ensureChatActiveEffect(chat, "archive")
    const archived = yield* repository.archiveChatEffect({
      archivedAt: dependencies.now(),
      chatId: chat.id,
      organizationId: chat.organizationId,
    })

    if (!archived) {
      return yield* Effect.fail(
        new ChatNotFoundError({
          resourceId: chat.id,
          resourceType: "chat",
        })
      )
    }

    yield* recordChatArchivedAuditEffect(dependencies.auditService, {
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      chat: archived,
    })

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
