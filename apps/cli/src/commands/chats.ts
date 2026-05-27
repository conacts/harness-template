import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { Effect } from "effect"

import type { CliResult } from "../output.js"
import { type CommandOptions, runApiCommandEffect } from "./shared.js"

export type ChatResponse = OperationResponse<"createChat", 201>
export type ChatListResponse = OperationResponse<"listChats", 200>
export type ChatParticipantResponse = OperationResponse<"addChatParticipant", 201>
export type ChatMessageResponse = OperationResponse<"postChatMessage", 201>
export type ChatMessageListResponse = OperationResponse<"listChatMessages", 200>
export type ChatAttachmentResponse = OperationResponse<"attachChatResource", 201>
export type ChatCitationResponse = OperationResponse<"recordChatCitation", 201>
export type ChatStreamResponse = OperationResponse<"startChatStream", 201>

export type ChatCreateOptions = CommandOptions & OperationRequestBody<"createChat">
export type ChatListOptions = CommandOptions & OperationQuery<"listChats">
export type ChatGetOptions = CommandOptions & OperationPathParams<"getChat">
export type ChatArchiveOptions = CommandOptions & OperationPathParams<"archiveChat">
export type ChatParticipantAddOptions = CommandOptions &
  OperationPathParams<"addChatParticipant"> &
  OperationRequestBody<"addChatParticipant">
export type ChatMessagePostOptions = CommandOptions &
  OperationPathParams<"postChatMessage"> &
  OperationRequestBody<"postChatMessage">
export type ChatMessageListOptions = CommandOptions & OperationPathParams<"listChatMessages">
export type ChatResourceAttachOptions = CommandOptions &
  OperationPathParams<"attachChatResource"> &
  OperationRequestBody<"attachChatResource">
export type ChatCitationRecordOptions = CommandOptions &
  OperationPathParams<"recordChatCitation"> &
  OperationRequestBody<"recordChatCitation">
export type ChatStreamStartOptions = CommandOptions &
  OperationPathParams<"startChatStream"> &
  OperationRequestBody<"startChatStream">
export type ChatStreamCompleteOptions = CommandOptions &
  OperationPathParams<"completeChatStream"> &
  OperationRequestBody<"completeChatStream">
export type ChatStreamFailOptions = CommandOptions &
  OperationPathParams<"failChatStream"> &
  OperationRequestBody<"failChatStream">
export type ChatStreamCancelOptions = CommandOptions & OperationPathParams<"cancelChatStream">

export function runChatCreate(options: ChatCreateOptions): Promise<CliResult<ChatResponse>> {
  return Effect.runPromise(runChatCreateEffect(options))
}

export function runChatList(options: ChatListOptions): Promise<CliResult<ChatListResponse>> {
  return Effect.runPromise(runChatListEffect(options))
}

export function runChatGet(options: ChatGetOptions): Promise<CliResult<ChatResponse>> {
  return Effect.runPromise(runChatGetEffect(options))
}

export function runChatArchive(options: ChatArchiveOptions): Promise<CliResult<ChatResponse>> {
  return Effect.runPromise(runChatArchiveEffect(options))
}

export function runChatParticipantAdd(
  options: ChatParticipantAddOptions
): Promise<CliResult<ChatParticipantResponse>> {
  return Effect.runPromise(runChatParticipantAddEffect(options))
}

export function runChatMessagePost(
  options: ChatMessagePostOptions
): Promise<CliResult<ChatMessageResponse>> {
  return Effect.runPromise(runChatMessagePostEffect(options))
}

export function runChatMessageList(
  options: ChatMessageListOptions
): Promise<CliResult<ChatMessageListResponse>> {
  return Effect.runPromise(runChatMessageListEffect(options))
}

export function runChatResourceAttach(
  options: ChatResourceAttachOptions
): Promise<CliResult<ChatAttachmentResponse>> {
  return Effect.runPromise(runChatResourceAttachEffect(options))
}

export function runChatCitationRecord(
  options: ChatCitationRecordOptions
): Promise<CliResult<ChatCitationResponse>> {
  return Effect.runPromise(runChatCitationRecordEffect(options))
}

export function runChatStreamStart(
  options: ChatStreamStartOptions
): Promise<CliResult<ChatStreamResponse>> {
  return Effect.runPromise(runChatStreamStartEffect(options))
}

export function runChatStreamComplete(
  options: ChatStreamCompleteOptions
): Promise<CliResult<ChatStreamResponse>> {
  return Effect.runPromise(runChatStreamCompleteEffect(options))
}

export function runChatStreamFail(
  options: ChatStreamFailOptions
): Promise<CliResult<ChatStreamResponse>> {
  return Effect.runPromise(runChatStreamFailEffect(options))
}

export function runChatStreamCancel(
  options: ChatStreamCancelOptions
): Promise<CliResult<ChatStreamResponse>> {
  return Effect.runPromise(runChatStreamCancelEffect(options))
}

const runChatCreateEffect = Effect.fn("cli.commands.chats.create")(function* (
  options: ChatCreateOptions
) {
  return yield* runApiCommandEffect<ChatResponse>("chats create", "/chats", options, {
    body: {
      forkedFromChatId: options.forkedFromChatId,
      origin: options.origin,
      ownerUserId: options.ownerUserId,
      title: options.title,
      visibility: options.visibility,
      workspaceId: options.workspaceId,
    },
    method: "POST",
  })
})

const runChatListEffect = Effect.fn("cli.commands.chats.list")(function* (
  options: ChatListOptions
) {
  return yield* runApiCommandEffect<ChatListResponse>(
    "chats list",
    buildChatListPath(options),
    options
  )
})

const runChatGetEffect = Effect.fn("cli.commands.chats.get")(function* (options: ChatGetOptions) {
  return yield* runApiCommandEffect<ChatResponse>(
    "chats get",
    buildChatPath(options.chatId),
    options
  )
})

const runChatArchiveEffect = Effect.fn("cli.commands.chats.archive")(function* (
  options: ChatArchiveOptions
) {
  return yield* runApiCommandEffect<ChatResponse>(
    "chats archive",
    `${buildChatPath(options.chatId)}/archive`,
    options,
    {
      body: undefined,
      method: "POST",
    }
  )
})

const runChatParticipantAddEffect = Effect.fn("cli.commands.chats.addParticipant")(function* (
  options: ChatParticipantAddOptions
) {
  return yield* runApiCommandEffect<ChatParticipantResponse>(
    "chats add-participant",
    `${buildChatPath(options.chatId)}/participants`,
    options,
    {
      body: {
        agentProfileId: options.agentProfileId,
        displayName: options.displayName,
        participantType: options.participantType,
        userId: options.userId,
        workspaceId: options.workspaceId,
      },
      method: "POST",
    }
  )
})

const runChatMessagePostEffect = Effect.fn("cli.commands.chats.postMessage")(function* (
  options: ChatMessagePostOptions
) {
  return yield* runApiCommandEffect<ChatMessageResponse>(
    "chats post-message",
    `${buildChatPath(options.chatId)}/messages`,
    options,
    {
      body: {
        agentRunId: options.agentRunId,
        aiGenerationId: options.aiGenerationId,
        metadata: options.metadata,
        parts: options.parts,
        role: options.role,
        source: options.source,
        workspaceId: options.workspaceId,
      },
      method: "POST",
    }
  )
})

const runChatMessageListEffect = Effect.fn("cli.commands.chats.listMessages")(function* (
  options: ChatMessageListOptions
) {
  return yield* runApiCommandEffect<ChatMessageListResponse>(
    "chats list-messages",
    `${buildChatPath(options.chatId)}/messages`,
    options
  )
})

const runChatResourceAttachEffect = Effect.fn("cli.commands.chats.attachResource")(function* (
  options: ChatResourceAttachOptions
) {
  return yield* runApiCommandEffect<ChatAttachmentResponse>(
    "chats attach-resource",
    `${buildChatPath(options.chatId)}/attachments`,
    options,
    {
      body: {
        chatMessageId: options.chatMessageId,
        label: options.label,
        metadata: options.metadata,
        resourceId: options.resourceId,
        resourceType: options.resourceType,
        storageObjectId: options.storageObjectId,
        workspaceId: options.workspaceId,
      },
      method: "POST",
    }
  )
})

const runChatCitationRecordEffect = Effect.fn("cli.commands.chats.recordCitation")(function* (
  options: ChatCitationRecordOptions
) {
  return yield* runApiCommandEffect<ChatCitationResponse>(
    "chats record-citation",
    `${buildChatPath(options.chatId)}/citations`,
    options,
    {
      body: {
        chatMessageId: options.chatMessageId,
        documentChunkId: options.documentChunkId,
        documentId: options.documentId,
        documentSourceSpanId: options.documentSourceSpanId,
        metadata: options.metadata,
        partIndex: options.partIndex,
        quoteHash: options.quoteHash,
        resourceId: options.resourceId,
        resourceType: options.resourceType,
        workspaceId: options.workspaceId,
      },
      method: "POST",
    }
  )
})

const runChatStreamStartEffect = Effect.fn("cli.commands.chats.startStream")(function* (
  options: ChatStreamStartOptions
) {
  return yield* runApiCommandEffect<ChatStreamResponse>(
    "chats start-stream",
    `${buildChatPath(options.chatId)}/streams`,
    options,
    {
      body: {
        agentRunId: options.agentRunId,
        aiGenerationId: options.aiGenerationId,
        workspaceId: options.workspaceId,
      },
      method: "POST",
    }
  )
})

const runChatStreamCompleteEffect = Effect.fn("cli.commands.chats.completeStream")(function* (
  options: ChatStreamCompleteOptions
) {
  return yield* runApiCommandEffect<ChatStreamResponse>(
    "chats complete-stream",
    buildChatStreamActionPath(options.chatId, options.streamId, "complete"),
    options,
    {
      body: {
        responseMessageId: options.responseMessageId,
      },
      method: "POST",
    }
  )
})

const runChatStreamFailEffect = Effect.fn("cli.commands.chats.failStream")(function* (
  options: ChatStreamFailOptions
) {
  return yield* runApiCommandEffect<ChatStreamResponse>(
    "chats fail-stream",
    buildChatStreamActionPath(options.chatId, options.streamId, "fail"),
    options,
    {
      body: {
        errorCode: options.errorCode,
        errorMessage: options.errorMessage,
      },
      method: "POST",
    }
  )
})

const runChatStreamCancelEffect = Effect.fn("cli.commands.chats.cancelStream")(function* (
  options: ChatStreamCancelOptions
) {
  return yield* runApiCommandEffect<ChatStreamResponse>(
    "chats cancel-stream",
    buildChatStreamActionPath(options.chatId, options.streamId, "cancel"),
    options,
    {
      body: undefined,
      method: "POST",
    }
  )
})

function buildChatListPath(options: ChatListOptions): string {
  const query = new URLSearchParams()

  if (options.limit !== undefined) {
    query.set("limit", String(options.limit))
  }

  if (options.ownerUserId !== undefined) {
    query.set("ownerUserId", options.ownerUserId)
  }

  if (options.status !== undefined) {
    query.set("status", options.status)
  }

  if (options.visibility !== undefined) {
    query.set("visibility", options.visibility)
  }

  if (options.workspaceId !== undefined) {
    query.set("workspaceId", options.workspaceId)
  }

  const serialized = query.toString()

  return serialized ? `/chats?${serialized}` : "/chats"
}

function buildChatPath(chatId: string): string {
  return `/chats/${encodeURIComponent(chatId)}`
}

function buildChatStreamActionPath(
  chatId: string,
  streamId: string,
  action: "cancel" | "complete" | "fail"
): string {
  return `${buildChatPath(chatId)}/streams/${encodeURIComponent(streamId)}/${action}`
}
