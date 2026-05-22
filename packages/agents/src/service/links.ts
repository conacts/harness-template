import { Effect } from "effect"

import type { AgentOrganizationContext } from "../agents.js"
import {
  conversationMessageResourceType,
  conversationResourceType,
  conversationStreamResourceType,
} from "../agents.js"
import {
  AgentsLinkMismatchError,
  AgentsNotFoundError,
  AgentsScopeMismatchError,
} from "../errors.js"
import type {
  AgentConversationLinkRecord,
  AgentConversationMessageLinkRecord,
  AgentConversationStreamLinkRecord,
  AgentsRepository,
} from "../repository/index.js"
import {
  assertConversationLinkScopeEffect,
  assertWorkspaceInputMatchesContextEffect,
} from "./scope.js"

export type ConversationScopeInput = {
  readonly conversationId?: string | null
  readonly conversationStreamId?: string | null
  readonly triggerMessageId?: string | null
  readonly workspaceId?: string | null
}

type ConversationLinkScope = {
  readonly conversationId: string | null
  readonly workspaceId: string | null
}

export const resolveConversationLinkScopeEffect = Effect.fn(
  "agents.service.resolveConversationLinks"
)(function* (
  repository: AgentsRepository,
  context: AgentOrganizationContext,
  input: ConversationScopeInput
) {
  const conversationLink = yield* getOptionalConversationLinkEffect(
    repository,
    context,
    input.conversationId ?? null
  )
  const messageLink = yield* getOptionalConversationMessageLinkEffect(
    repository,
    context,
    input.triggerMessageId ?? null
  )
  const streamLink = yield* getOptionalConversationStreamLinkEffect(
    repository,
    context,
    input.conversationStreamId ?? null
  )
  const conversationId = yield* resolveConversationIdEffect({
    conversationLink,
    messageLink,
    streamLink,
  })
  const workspaceId = yield* resolveWorkspaceIdEffect(context, input.workspaceId, [
    conversationLink,
    messageLink,
    streamLink,
  ])

  return {
    conversationId,
    workspaceId,
  } satisfies ConversationLinkScope
})

export const assertConversationMessageLinkEffect = Effect.fn("agents.service.assertMessageLink")(
  function* (
    repository: AgentsRepository,
    context: AgentOrganizationContext,
    conversationMessageId: string | null,
    expectedConversationId: string | null
  ) {
    if (!conversationMessageId) {
      return
    }

    const message = yield* getOptionalConversationMessageLinkEffect(
      repository,
      context,
      conversationMessageId
    )

    if (!message) {
      return
    }

    if (expectedConversationId && message.conversationId !== expectedConversationId) {
      return yield* Effect.fail(
        new AgentsLinkMismatchError({
          leftResourceId: message.id,
          leftResourceType: conversationMessageResourceType,
          rightResourceId: expectedConversationId,
          rightResourceType: conversationResourceType,
        })
      )
    }
  }
)

const getOptionalConversationLinkEffect = Effect.fn("agents.service.getConversationLink")(
  function* (
    repository: AgentsRepository,
    context: AgentOrganizationContext,
    conversationId: string | null
  ) {
    if (!conversationId) {
      return null
    }

    const link = yield* repository.findConversationByIdEffect({ conversationId })

    if (!link) {
      return yield* Effect.fail(
        new AgentsNotFoundError({
          resourceId: conversationId,
          resourceType: conversationResourceType,
        })
      )
    }

    yield* assertConversationLinkScopeEffect(context, {
      resourceId: link.id,
      resourceType: conversationResourceType,
      organizationId: link.organizationId,
      workspaceId: link.workspaceId,
    })

    return link
  }
)

const getOptionalConversationMessageLinkEffect = Effect.fn("agents.service.getMessageLink")(
  function* (
    repository: AgentsRepository,
    context: AgentOrganizationContext,
    conversationMessageId: string | null
  ) {
    if (!conversationMessageId) {
      return null
    }

    const link = yield* repository.findConversationMessageByIdEffect({ conversationMessageId })

    if (!link) {
      return yield* Effect.fail(
        new AgentsNotFoundError({
          resourceId: conversationMessageId,
          resourceType: conversationMessageResourceType,
        })
      )
    }

    yield* assertConversationLinkScopeEffect(context, {
      resourceId: link.id,
      resourceType: conversationMessageResourceType,
      organizationId: link.organizationId,
      workspaceId: link.workspaceId,
    })

    return link
  }
)

const getOptionalConversationStreamLinkEffect = Effect.fn("agents.service.getStreamLink")(
  function* (
    repository: AgentsRepository,
    context: AgentOrganizationContext,
    conversationStreamId: string | null
  ) {
    if (!conversationStreamId) {
      return null
    }

    const link = yield* repository.findConversationStreamByIdEffect({ conversationStreamId })

    if (!link) {
      return yield* Effect.fail(
        new AgentsNotFoundError({
          resourceId: conversationStreamId,
          resourceType: conversationStreamResourceType,
        })
      )
    }

    yield* assertConversationLinkScopeEffect(context, {
      resourceId: link.id,
      resourceType: conversationStreamResourceType,
      organizationId: link.organizationId,
      workspaceId: link.workspaceId,
    })

    return link
  }
)

const resolveConversationIdEffect = Effect.fn("agents.service.resolveConversationId")(
  function* (input: {
    readonly conversationLink: AgentConversationLinkRecord | null
    readonly messageLink: AgentConversationMessageLinkRecord | null
    readonly streamLink: AgentConversationStreamLinkRecord | null
  }) {
    const conversationId =
      input.conversationLink?.id ??
      input.messageLink?.conversationId ??
      input.streamLink?.conversationId ??
      null

    if (
      conversationId &&
      input.messageLink &&
      input.messageLink.conversationId !== conversationId
    ) {
      return yield* Effect.fail(
        new AgentsLinkMismatchError({
          leftResourceId: input.messageLink.id,
          leftResourceType: conversationMessageResourceType,
          rightResourceId: conversationId,
          rightResourceType: conversationResourceType,
        })
      )
    }

    if (conversationId && input.streamLink && input.streamLink.conversationId !== conversationId) {
      return yield* Effect.fail(
        new AgentsLinkMismatchError({
          leftResourceId: input.streamLink.id,
          leftResourceType: conversationStreamResourceType,
          rightResourceId: conversationId,
          rightResourceType: conversationResourceType,
        })
      )
    }

    return conversationId
  }
)

const resolveWorkspaceIdEffect = Effect.fn("agents.service.resolveWorkspaceId")(function* (
  context: AgentOrganizationContext,
  inputWorkspaceId: string | null | undefined,
  links: readonly (
    | AgentConversationLinkRecord
    | AgentConversationMessageLinkRecord
    | AgentConversationStreamLinkRecord
    | null
  )[]
) {
  let workspaceId = inputWorkspaceId ?? context.workspaceId ?? null

  yield* assertWorkspaceInputMatchesContextEffect(context, workspaceId)

  for (const link of links) {
    if (link?.workspaceId && workspaceId && link.workspaceId !== workspaceId) {
      return yield* Effect.fail(
        new AgentsScopeMismatchError({
          actualOrganizationId: link.organizationId,
          actualWorkspaceId: link.workspaceId,
          expectedOrganizationId: context.organizationId,
          expectedWorkspaceId: workspaceId,
          resourceId: link.id,
          resourceType: conversationResourceType,
        })
      )
    }

    if (link?.workspaceId && !workspaceId) {
      workspaceId = link.workspaceId
    }
  }

  return workspaceId
})
