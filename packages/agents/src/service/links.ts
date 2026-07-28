import { Effect } from "effect"

import type { AgentOrganizationContext } from "../agents.js"
import { chatMessageResourceType, chatResourceType, chatStreamResourceType } from "../agents.js"
import {
  AgentsLinkMismatchError,
  AgentsNotFoundError,
  AgentsScopeMismatchError,
} from "../errors.js"
import type {
  AgentChatLinkRecord,
  AgentChatMessageLinkRecord,
  AgentChatStreamLinkRecord,
  AgentsRepository,
} from "../repository/index.js"
import { assertChatLinkScopeEffect, assertWorkspaceInputMatchesContextEffect } from "./scope.js"

export type ChatScopeInput = {
  readonly chatId?: string | null
  readonly chatStreamId?: string | null
  readonly triggerMessageId?: string | null
  readonly workspaceId?: string | null
}

type ChatLinkScope = {
  readonly chatId: string | null
  readonly workspaceId: string | null
}

export const resolveChatLinkScopeEffect = Effect.fn("agents.service.resolveChatLinks")(function* (
  repository: AgentsRepository,
  context: AgentOrganizationContext,
  input: ChatScopeInput
) {
  const chatLink = yield* getOptionalChatLinkEffect(repository, context, input.chatId ?? null)
  const messageLink = yield* getOptionalChatMessageLinkEffect(
    repository,
    context,
    input.triggerMessageId ?? null
  )
  const streamLink = yield* getOptionalChatStreamLinkEffect(
    repository,
    context,
    input.chatStreamId ?? null
  )
  const chatId = yield* resolveChatIdEffect({
    chatLink,
    messageLink,
    streamLink,
  })
  const workspaceId = yield* resolveWorkspaceIdEffect(context, input.workspaceId, [
    chatLink,
    messageLink,
    streamLink,
  ])

  return {
    chatId,
    workspaceId,
  } satisfies ChatLinkScope
})

export const assertChatMessageLinkEffect = Effect.fn("agents.service.assertMessageLink")(function* (
  repository: AgentsRepository,
  context: AgentOrganizationContext,
  chatMessageId: string | null,
  expectedChatId: string | null
) {
  if (!hasText(chatMessageId)) {
    return
  }

  const message = yield* getOptionalChatMessageLinkEffect(repository, context, chatMessageId)

  if (!message) {
    return
  }

  if (hasText(expectedChatId) && message.chatId !== expectedChatId) {
    return yield* Effect.fail(
      new AgentsLinkMismatchError({
        leftResourceId: message.id,
        leftResourceType: chatMessageResourceType,
        rightResourceId: expectedChatId,
        rightResourceType: chatResourceType,
      })
    )
  }
})

const getOptionalChatLinkEffect = Effect.fn("agents.service.getChatLink")(function* (
  repository: AgentsRepository,
  context: AgentOrganizationContext,
  chatId: string | null
) {
  if (!hasText(chatId)) {
    return null
  }

  const link = yield* repository.findChatByIdEffect({ chatId })

  if (!link) {
    return yield* Effect.fail(
      new AgentsNotFoundError({
        resourceId: chatId,
        resourceType: chatResourceType,
      })
    )
  }

  yield* assertChatLinkScopeEffect(context, {
    resourceId: link.id,
    resourceType: chatResourceType,
    organizationId: link.organizationId,
    workspaceId: link.workspaceId,
  })

  return link
})

const getOptionalChatMessageLinkEffect = Effect.fn("agents.service.getMessageLink")(function* (
  repository: AgentsRepository,
  context: AgentOrganizationContext,
  chatMessageId: string | null
) {
  if (!hasText(chatMessageId)) {
    return null
  }

  const link = yield* repository.findChatMessageByIdEffect({ chatMessageId })

  if (!link) {
    return yield* Effect.fail(
      new AgentsNotFoundError({
        resourceId: chatMessageId,
        resourceType: chatMessageResourceType,
      })
    )
  }

  yield* assertChatLinkScopeEffect(context, {
    resourceId: link.id,
    resourceType: chatMessageResourceType,
    organizationId: link.organizationId,
    workspaceId: link.workspaceId,
  })

  return link
})

const getOptionalChatStreamLinkEffect = Effect.fn("agents.service.getStreamLink")(function* (
  repository: AgentsRepository,
  context: AgentOrganizationContext,
  chatStreamId: string | null
) {
  if (!hasText(chatStreamId)) {
    return null
  }

  const link = yield* repository.findChatStreamByIdEffect({ chatStreamId })

  if (!link) {
    return yield* Effect.fail(
      new AgentsNotFoundError({
        resourceId: chatStreamId,
        resourceType: chatStreamResourceType,
      })
    )
  }

  yield* assertChatLinkScopeEffect(context, {
    resourceId: link.id,
    resourceType: chatStreamResourceType,
    organizationId: link.organizationId,
    workspaceId: link.workspaceId,
  })

  return link
})

const resolveChatIdEffect = Effect.fn("agents.service.resolveChatId")(function* (input: {
  readonly chatLink: AgentChatLinkRecord | null
  readonly messageLink: AgentChatMessageLinkRecord | null
  readonly streamLink: AgentChatStreamLinkRecord | null
}) {
  const chatId = input.chatLink?.id ?? input.messageLink?.chatId ?? input.streamLink?.chatId ?? null

  if (hasText(chatId) && input.messageLink && input.messageLink.chatId !== chatId) {
    return yield* Effect.fail(
      new AgentsLinkMismatchError({
        leftResourceId: input.messageLink.id,
        leftResourceType: chatMessageResourceType,
        rightResourceId: chatId,
        rightResourceType: chatResourceType,
      })
    )
  }

  if (hasText(chatId) && input.streamLink && input.streamLink.chatId !== chatId) {
    return yield* Effect.fail(
      new AgentsLinkMismatchError({
        leftResourceId: input.streamLink.id,
        leftResourceType: chatStreamResourceType,
        rightResourceId: chatId,
        rightResourceType: chatResourceType,
      })
    )
  }

  return chatId
})

const resolveWorkspaceIdEffect = Effect.fn("agents.service.resolveWorkspaceId")(function* (
  context: AgentOrganizationContext,
  inputWorkspaceId: string | null | undefined,
  links: readonly (
    | AgentChatLinkRecord
    | AgentChatMessageLinkRecord
    | AgentChatStreamLinkRecord
    | null
  )[]
) {
  let workspaceId = inputWorkspaceId ?? context.workspaceId ?? null

  yield* assertWorkspaceInputMatchesContextEffect(context, workspaceId)

  for (const link of links) {
    if (hasText(link?.workspaceId) && hasText(workspaceId) && link.workspaceId !== workspaceId) {
      return yield* Effect.fail(
        new AgentsScopeMismatchError({
          actualOrganizationId: link.organizationId,
          actualWorkspaceId: link.workspaceId,
          expectedOrganizationId: context.organizationId,
          expectedWorkspaceId: workspaceId,
          resourceId: link.id,
          resourceType: chatResourceType,
        })
      )
    }

    if (hasText(link?.workspaceId) && !hasText(workspaceId)) {
      workspaceId = link.workspaceId
    }
  }

  return workspaceId
})

function hasText(value: string | null | undefined): value is string {
  return value !== null && value !== undefined && value.length > 0
}
