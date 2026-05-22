import { Effect, Schema } from "effect"

import {
  conversationActorSchema,
  conversationJsonObjectSchema,
  conversationMessagePartsSchema,
  type ConversationActor,
  type ConversationMessageRecord,
  type ConversationMessageRole,
  type ConversationMessageSource,
  type ConversationParticipantType,
  type ConversationRecord,
} from "../chat.js"
import { ChatInputError, ChatInvalidStateError, ChatNotFoundError } from "../errors.js"
import type { ChatRepository } from "../repository/index.js"
import type { ChatOrganizationContext } from "./types.js"

export type NormalizedChatContext = {
  readonly actor: ConversationActor
  readonly auditContext: ChatOrganizationContext["context"]
  readonly organizationId: string
  readonly workspaceId: string | null
}

const defaultConversationListLimit = 100
const maxConversationListLimit = 500

export const getConversationRecordEffect = Effect.fn("chat.service.getConversationRecord")(
  function* (
    repository: ChatRepository,
    input: {
      readonly conversationId: string
      readonly organizationId: string
    }
  ) {
    const conversationId = yield* normalizeRequiredTextEffect(
      "conversationId",
      input.conversationId
    )
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const conversation = yield* repository.getConversationEffect({
      conversationId,
      organizationId,
    })

    if (!conversation) {
      return yield* Effect.fail(
        new ChatNotFoundError({
          resourceId: conversationId,
          resourceType: "conversation",
        })
      )
    }

    return conversation
  }
)

export const getConversationMessageRecordEffect = Effect.fn("chat.service.getMessageRecord")(
  function* (
    repository: ChatRepository,
    input: {
      readonly conversationId: string
      readonly conversationMessageId: string
      readonly organizationId: string
    }
  ) {
    const conversationId = yield* normalizeRequiredTextEffect(
      "conversationId",
      input.conversationId
    )
    const conversationMessageId = yield* normalizeRequiredTextEffect(
      "conversationMessageId",
      input.conversationMessageId
    )
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const message = yield* repository.getConversationMessageEffect({
      conversationId,
      conversationMessageId,
      organizationId,
    })

    if (!message) {
      return yield* Effect.fail(
        new ChatNotFoundError({
          resourceId: conversationMessageId,
          resourceType: "conversation_message",
        })
      )
    }

    return message
  }
)

const getConversationStreamRecordEffect = Effect.fn("chat.service.getStreamRecord")(function* (
  repository: ChatRepository,
  input: {
    readonly conversationId: string
    readonly organizationId: string
    readonly streamId: string
  }
) {
  const conversationId = yield* normalizeRequiredTextEffect("conversationId", input.conversationId)
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const streamId = yield* normalizeRequiredTextEffect("streamId", input.streamId)
  const stream = yield* repository.getConversationStreamEffect({
    conversationId,
    organizationId,
    streamId,
  })

  if (!stream) {
    return yield* Effect.fail(
      new ChatNotFoundError({
        resourceId: streamId,
        resourceType: "conversation_stream",
      })
    )
  }

  return stream
})

export const failInvalidStreamTransitionEffect = Effect.fn(
  "chat.service.failInvalidStreamTransition"
)(function* (
  repository: ChatRepository,
  input: {
    readonly conversationId: string
    readonly organizationId: string
    readonly streamId: string
    readonly transition: "cancel" | "complete" | "fail"
  }
) {
  const stream = yield* getConversationStreamRecordEffect(repository, input)

  return yield* Effect.fail(
    new ChatInvalidStateError({
      currentStatus: stream.status,
      expectedStatus: "streaming",
      resourceId: stream.id,
      resourceType: "conversation_stream",
      transition: input.transition,
    })
  )
})

export const ensureConversationActiveEffect = Effect.fn("chat.service.ensureConversationActive")(
  function* (conversation: ConversationRecord, transition: string) {
    if (conversation.status === "active") {
      return conversation
    }

    return yield* Effect.fail(
      new ChatInvalidStateError({
        currentStatus: conversation.status,
        expectedStatus: "active",
        resourceId: conversation.id,
        resourceType: "conversation",
        transition,
      })
    )
  }
)

export const ensureConversationInContextEffect = Effect.fn(
  "chat.service.ensureConversationInContext"
)(function* (context: NormalizedChatContext, conversation: ConversationRecord) {
  if (!context.workspaceId || conversation.workspaceId === context.workspaceId) {
    return conversation
  }

  return yield* Effect.fail(
    new ChatNotFoundError({
      resourceId: conversation.id,
      resourceType: "conversation",
    })
  )
})

export const validateMessageRoleSourceEffect = Effect.fn("chat.service.validateMessageRoleSource")(
  function* (input: {
    readonly role: ConversationMessageRole
    readonly source: ConversationMessageSource
  }) {
    if (isValidMessageRoleSource(input)) {
      return
    }

    return yield* Effect.fail(
      new ChatInputError({
        field: "source",
        message: `Chat message source ${input.source} cannot be used with role ${input.role}.`,
      })
    )
  }
)

export const validateMessageExecutionReferencesEffect = Effect.fn(
  "chat.service.validateMessageExecutionReferences"
)(function* (input: {
  readonly agentRunId: string | null
  readonly aiGenerationId: string | null
  readonly source: ConversationMessageSource
}) {
  if (input.source === "ai" && !input.aiGenerationId) {
    return yield* Effect.fail(
      new ChatInputError({
        field: "aiGenerationId",
        message: "Chat AI-sourced messages require an aiGenerationId.",
      })
    )
  }

  if ((input.source === "agent" || input.source === "tool") && !input.agentRunId) {
    return yield* Effect.fail(
      new ChatInputError({
        field: "agentRunId",
        message: "Chat agent and tool messages require an agentRunId.",
      })
    )
  }
})

export const validateParticipantIdentityEffect = Effect.fn(
  "chat.service.validateParticipantIdentity"
)(function* (input: {
  readonly agentProfileId: string | null
  readonly participantType: ConversationParticipantType
  readonly userId: string | null
}) {
  if (input.participantType === "user") {
    if (input.userId && !input.agentProfileId) {
      return
    }

    return yield* Effect.fail(
      new ChatInputError({
        field: "userId",
        message: "Chat user participants require userId and must not include agentProfileId.",
      })
    )
  }

  if (input.participantType === "agent") {
    if (input.agentProfileId && !input.userId) {
      return
    }

    return yield* Effect.fail(
      new ChatInputError({
        field: "agentProfileId",
        message: "Chat agent participants require agentProfileId and must not include userId.",
      })
    )
  }

  if (!input.userId && !input.agentProfileId) {
    return
  }

  return yield* Effect.fail(
    new ChatInputError({
      field: "participantType",
      message: "Chat assistant and system participants must not include userId or agentProfileId.",
    })
  )
})

export const validateStreamResponseMessageEffect = Effect.fn(
  "chat.service.validateStreamResponseMessage"
)(function* (message: ConversationMessageRecord) {
  if (message.role === "assistant" && (message.source === "ai" || message.source === "agent")) {
    return message
  }

  return yield* Effect.fail(
    new ChatInputError({
      field: "responseMessageId",
      message: "Chat stream responses must reference an assistant message from AI or an agent.",
    })
  )
})

export const normalizeContextEffect = Effect.fn("chat.service.normalizeContext")(function* (
  context: ChatOrganizationContext
) {
  return {
    actor: yield* Schema.decodeUnknownEffect(conversationActorSchema)(
      structuredClone(context.actor)
    ).pipe(
      Effect.mapError(
        () =>
          new ChatInputError({
            field: "actor",
            message: "Chat actor is invalid.",
          })
      )
    ),
    auditContext: context.context,
    organizationId: yield* normalizeRequiredTextEffect("organizationId", context.organizationId),
    workspaceId: yield* normalizeOptionalTextEffect("workspaceId", context.workspaceId),
  } satisfies NormalizedChatContext
})

export const normalizeMessagePartsEffect = Effect.fn("chat.service.normalizeMessageParts")(
  function* (value: unknown) {
    return yield* Schema.decodeUnknownEffect(conversationMessagePartsSchema)(
      structuredClone(value)
    ).pipe(
      Effect.mapError(
        () =>
          new ChatInputError({
            field: "parts",
            message: "Chat message parts must be a non-empty array of typed JSON parts.",
          })
      )
    )
  }
)

export const normalizeMetadataEffect = Effect.fn("chat.service.normalizeMetadata")(function* (
  value: unknown
) {
  if (value === undefined) {
    return null
  }

  return yield* Schema.decodeUnknownEffect(Schema.NullOr(conversationJsonObjectSchema))(
    structuredClone(value)
  ).pipe(
    Effect.mapError(
      () =>
        new ChatInputError({
          field: "metadata",
          message: "Chat metadata must be a JSON object or null.",
        })
    )
  )
})

export const resolveWorkspaceIdEffect = Effect.fn("chat.service.resolveWorkspaceId")(function* (
  context: NormalizedChatContext,
  value: string | null | undefined,
  parent?: Pick<ConversationMessageRecord | ConversationRecord, "workspaceId">
) {
  if (parent) {
    if (context.workspaceId && parent.workspaceId !== context.workspaceId) {
      return yield* Effect.fail(
        new ChatInputError({
          field: "workspaceId",
          message: "Chat parent workspace is outside the scoped context workspace.",
        })
      )
    }

    const workspaceId =
      value === undefined
        ? parent.workspaceId
        : yield* normalizeOptionalTextEffect("workspaceId", value)

    if (workspaceId !== parent.workspaceId) {
      return yield* Effect.fail(
        new ChatInputError({
          field: "workspaceId",
          message: "Chat workspaceId must match the parent conversation workspace.",
        })
      )
    }

    return parent.workspaceId
  }

  if (context.workspaceId) {
    const workspaceId =
      value === undefined
        ? context.workspaceId
        : yield* normalizeOptionalTextEffect("workspaceId", value)

    if (workspaceId !== context.workspaceId) {
      return yield* Effect.fail(
        new ChatInputError({
          field: "workspaceId",
          message: "Chat workspaceId must match the scoped context workspace.",
        })
      )
    }

    return context.workspaceId
  }

  if (value !== undefined) {
    return yield* normalizeOptionalTextEffect("workspaceId", value)
  }

  return null
})

export const normalizeRequiredTextEffect = Effect.fn("chat.service.normalizeRequiredText")(
  function* (field: string, value: string) {
    const normalized = value.trim()

    if (!normalized) {
      return yield* Effect.fail(
        new ChatInputError({
          field,
          message: `Chat ${field} must be a non-empty string.`,
        })
      )
    }

    return normalized
  }
)

export const normalizeOptionalTextEffect = Effect.fn("chat.service.normalizeOptionalText")(
  function* (field: string, value: string | null | undefined) {
    if (value === null || value === undefined) {
      return null
    }

    const normalized = value.trim()

    if (!normalized) {
      return yield* Effect.fail(
        new ChatInputError({
          field,
          message: `Chat ${field} must be omitted or a non-empty string.`,
        })
      )
    }

    return normalized
  }
)

export const normalizeOptionalNonNegativeIntegerEffect = Effect.fn(
  "chat.service.normalizeOptionalNonNegativeInteger"
)(function* (field: string, value: number | null | undefined) {
  if (value === null || value === undefined) {
    return null
  }

  if (!Number.isSafeInteger(value) || value < 0) {
    return yield* Effect.fail(
      new ChatInputError({
        field,
        message: `Chat ${field} must be omitted or a non-negative safe integer.`,
      })
    )
  }

  return value
})

export const normalizeLimitEffect = Effect.fn("chat.service.normalizeLimit")(function* (
  value: number | undefined
) {
  if (value === undefined) {
    return defaultConversationListLimit
  }

  if (!Number.isSafeInteger(value) || value < 1 || value > maxConversationListLimit) {
    return yield* Effect.fail(
      new ChatInputError({
        field: "limit",
        message: `Chat limit must be a safe integer from 1 through ${maxConversationListLimit}.`,
      })
    )
  }

  return value
})

function isValidMessageRoleSource(input: {
  readonly role: ConversationMessageRole
  readonly source: ConversationMessageSource
}): boolean {
  switch (input.source) {
    case "agent":
      return input.role === "agent" || input.role === "assistant"
    case "ai":
      return input.role === "assistant"
    case "human":
      return input.role === "user"
    case "system":
      return input.role === "system"
    case "tool":
      return input.role === "tool"
  }
}
