import { Effect, Schema } from "effect"

import {
  chatActorSchema,
  chatJsonObjectSchema,
  chatMessagePartsSchema,
  type ChatActor,
  type ChatMessageRecord,
  type ChatMessageRole,
  type ChatMessageSource,
  type ChatParticipantType,
  type ChatRecord,
  type ChatStreamRecord,
} from "../chat.js"
import { ChatInputError, ChatInvalidStateError, ChatNotFoundError } from "../errors.js"
import type { ChatRepository } from "../repository/index.js"
import type { ChatOrganizationContext } from "./types.js"
import type { ChatAccessAuthorizationInput } from "../access.js"

type ChatRecordReader = Pick<ChatRepository, "getChatEffect">
type ChatMessageRecordReader = Pick<ChatRepository, "getChatMessageEffect">
type ChatStreamRecordReader = Pick<ChatRepository, "getChatStreamEffect">

export type NormalizedChatContext = {
  readonly actor: ChatActor
  readonly auditContext: ChatOrganizationContext["context"]
  readonly authorization: ChatAccessAuthorizationInput
  readonly organizationId: string
  readonly workspaceId: string | null
}

const defaultChatListLimit = 100
export const maxChatListLimit = 500

export const getChatRecordEffect = Effect.fn("chat.service.getChatRecord")(function* (
  repository: ChatRecordReader,
  input: {
    readonly chatId: string
    readonly organizationId: string
  }
) {
  const chatId = yield* normalizeRequiredTextEffect("chatId", input.chatId)
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const chat = yield* repository.getChatEffect({
    chatId,
    organizationId,
  })

  if (!chat) {
    return yield* Effect.fail(
      new ChatNotFoundError({
        resourceId: chatId,
        resourceType: "chat",
      })
    )
  }

  return chat
})

export const getChatMessageRecordEffect = Effect.fn("chat.service.getMessageRecord")(function* (
  repository: ChatMessageRecordReader,
  input: {
    readonly chatId: string
    readonly chatMessageId: string
    readonly organizationId: string
  }
) {
  const chatId = yield* normalizeRequiredTextEffect("chatId", input.chatId)
  const chatMessageId = yield* normalizeRequiredTextEffect("chatMessageId", input.chatMessageId)
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const message = yield* repository.getChatMessageEffect({
    chatId,
    chatMessageId,
    organizationId,
  })

  if (!message) {
    return yield* Effect.fail(
      new ChatNotFoundError({
        resourceId: chatMessageId,
        resourceType: "chat_message",
      })
    )
  }

  return message
})

export const getChatStreamRecordEffect = Effect.fn("chat.service.getStreamRecord")(function* (
  repository: ChatStreamRecordReader,
  input: {
    readonly chatId: string
    readonly organizationId: string
    readonly streamId: string
  }
) {
  const chatId = yield* normalizeRequiredTextEffect("chatId", input.chatId)
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const streamId = yield* normalizeRequiredTextEffect("streamId", input.streamId)
  const stream = yield* repository.getChatStreamEffect({
    chatId,
    organizationId,
    streamId,
  })

  if (!stream) {
    return yield* Effect.fail(
      new ChatNotFoundError({
        resourceId: streamId,
        resourceType: "chat_stream",
      })
    )
  }

  return stream
})

export const failInvalidStreamTransitionEffect = Effect.fn(
  "chat.service.failInvalidStreamTransition"
)(function* (
  repository: ChatStreamRecordReader,
  input: {
    readonly chatId: string
    readonly organizationId: string
    readonly streamId: string
    readonly transition: "cancel" | "complete" | "fail"
  }
) {
  const stream = yield* getChatStreamRecordEffect(repository, input)

  return yield* Effect.fail(
    new ChatInvalidStateError({
      currentStatus: stream.status,
      expectedStatus: "streaming",
      resourceId: stream.id,
      resourceType: "chat_stream",
      transition: input.transition,
    })
  )
})

export const ensureChatActiveEffect = Effect.fn("chat.service.ensureChatActive")(function* (
  chat: ChatRecord,
  transition: string
) {
  if (chat.status === "active") {
    return chat
  }

  return yield* Effect.fail(
    new ChatInvalidStateError({
      currentStatus: chat.status,
      expectedStatus: "active",
      resourceId: chat.id,
      resourceType: "chat",
      transition,
    })
  )
})

export const ensureChatInContextEffect = Effect.fn("chat.service.ensureChatInContext")(function* (
  context: NormalizedChatContext,
  chat: ChatRecord
) {
  if (hasText(context.workspaceId) && chat.workspaceId !== context.workspaceId) {
    return yield* Effect.fail(
      new ChatNotFoundError({
        resourceId: chat.id,
        resourceType: "chat",
      })
    )
  }

  if (isChatVisibleToContext(context, chat)) {
    return chat
  }

  return yield* Effect.fail(
    new ChatNotFoundError({
      resourceId: chat.id,
      resourceType: "chat",
    })
  )
})

export const validateChatOwnerVisibilityEffect = Effect.fn(
  "chat.service.validateChatOwnerVisibility"
)(function* (input: {
  readonly context: NormalizedChatContext
  readonly ownerUserId: string
  readonly visibility: ChatRecord["visibility"]
}) {
  if (input.visibility !== "private" || isOwnerUserActor(input.context, input.ownerUserId)) {
    return
  }

  return yield* Effect.fail(
    new ChatInputError({
      field: "ownerUserId",
      message: "Private chats must be owned by the user actor creating them.",
    })
  )
})

export function isChatVisibleToContext(context: NormalizedChatContext, chat: ChatRecord): boolean {
  return chat.visibility === "organization" || isOwnerUserActor(context, chat.ownerUserId)
}

export const validateMessageRoleSourceEffect = Effect.fn("chat.service.validateMessageRoleSource")(
  function* (input: { readonly role: ChatMessageRole; readonly source: ChatMessageSource }) {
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
  readonly source: ChatMessageSource
}) {
  if (input.source === "ai" && !hasText(input.aiGenerationId)) {
    return yield* Effect.fail(
      new ChatInputError({
        field: "aiGenerationId",
        message: "Chat AI-sourced messages require an aiGenerationId.",
      })
    )
  }

  if ((input.source === "agent" || input.source === "tool") && !hasText(input.agentRunId)) {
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
  readonly participantType: ChatParticipantType
  readonly userId: string | null
}) {
  if (input.participantType === "user") {
    if (hasText(input.userId) && !hasText(input.agentProfileId)) {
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
    if (hasText(input.agentProfileId) && !hasText(input.userId)) {
      return
    }

    return yield* Effect.fail(
      new ChatInputError({
        field: "agentProfileId",
        message: "Chat agent participants require agentProfileId and must not include userId.",
      })
    )
  }

  if (!hasText(input.userId) && !hasText(input.agentProfileId)) {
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
)(function* (input: { readonly message: ChatMessageRecord; readonly stream: ChatStreamRecord }) {
  const { message, stream } = input

  if (message.role === "assistant" && (message.source === "ai" || message.source === "agent")) {
    if (hasText(stream.aiGenerationId) && message.aiGenerationId !== stream.aiGenerationId) {
      return yield* Effect.fail(
        new ChatInputError({
          field: "responseMessageId",
          message: "Chat stream responses must match the stream AI generation.",
        })
      )
    }

    if (hasText(stream.agentRunId) && message.agentRunId !== stream.agentRunId) {
      return yield* Effect.fail(
        new ChatInputError({
          field: "responseMessageId",
          message: "Chat stream responses must match the stream agent run.",
        })
      )
    }

    return message
  }

  return yield* Effect.fail(
    new ChatInputError({
      field: "responseMessageId",
      message: "Chat stream responses must reference an assistant message from AI or an agent.",
    })
  )
})

export const validateMessagePartIndexEffect = Effect.fn("chat.service.validateMessagePartIndex")(
  function* (input: { readonly message: ChatMessageRecord; readonly partIndex: number | null }) {
    if (input.partIndex === null || input.partIndex < input.message.parts.length) {
      return
    }

    return yield* Effect.fail(
      new ChatInputError({
        field: "partIndex",
        message: "Chat citation partIndex must reference an existing message part.",
      })
    )
  }
)

export const normalizeContextEffect = Effect.fn("chat.service.normalizeContext")(function* (
  context: ChatOrganizationContext
) {
  const workspaceId = yield* normalizeContextWorkspaceIdEffect(context)

  return {
    actor: yield* Schema.decodeUnknownEffect(chatActorSchema)(structuredClone(context.actor)).pipe(
      Effect.mapError(
        () =>
          new ChatInputError({
            field: "actor",
            message: "Chat actor is invalid.",
          })
      )
    ),
    auditContext: context.context,
    authorization: context.authorization,
    organizationId: yield* normalizeRequiredTextEffect("organizationId", context.organizationId),
    workspaceId,
  } satisfies NormalizedChatContext
})

const normalizeContextWorkspaceIdEffect = Effect.fn("chat.service.normalizeContextWorkspaceId")(
  function* (context: ChatOrganizationContext) {
    const contextWorkspaceId = yield* normalizeOptionalTextEffect(
      "workspaceId",
      context.workspaceId
    )
    const actorWorkspaceId = yield* normalizeOptionalTextEffect(
      "authorization.actor.workspaceId",
      context.authorization.actor.workspaceId
    )

    if (
      contextWorkspaceId !== null &&
      actorWorkspaceId !== null &&
      contextWorkspaceId !== actorWorkspaceId
    ) {
      return yield* Effect.fail(
        new ChatInputError({
          field: "workspaceId",
          message: "Chat workspaceId must match the authorization actor workspace.",
        })
      )
    }

    return contextWorkspaceId ?? actorWorkspaceId
  }
)

export const normalizeMessagePartsEffect = Effect.fn("chat.service.normalizeMessageParts")(
  function* (value: unknown) {
    return yield* Schema.decodeUnknownEffect(chatMessagePartsSchema)(structuredClone(value)).pipe(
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

  return yield* Schema.decodeUnknownEffect(Schema.NullOr(chatJsonObjectSchema))(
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
  parent?: Pick<ChatMessageRecord | ChatRecord, "workspaceId">
) {
  if (parent) {
    if (hasText(context.workspaceId) && parent.workspaceId !== context.workspaceId) {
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
          message: "Chat workspaceId must match the parent chat workspace.",
        })
      )
    }

    return parent.workspaceId
  }

  if (hasText(context.workspaceId)) {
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
    return defaultChatListLimit
  }

  if (!Number.isSafeInteger(value) || value < 1 || value > maxChatListLimit) {
    return yield* Effect.fail(
      new ChatInputError({
        field: "limit",
        message: `Chat limit must be a safe integer from 1 through ${maxChatListLimit}.`,
      })
    )
  }

  return value
})

function isValidMessageRoleSource(input: {
  readonly role: ChatMessageRole
  readonly source: ChatMessageSource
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

function isOwnerUserActor(context: NormalizedChatContext, ownerUserId: string): boolean {
  return context.actor.type === "user" && context.actor.id === ownerUserId
}

function hasText(value: string | null | undefined): value is string {
  return value !== null && value !== undefined && value.length > 0
}
