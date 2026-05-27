import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { Effect } from "effect"

import type { CliResult } from "../output.js"
import { type CommandOptions, runApiOperationCommandEffect } from "./shared.js"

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
  return yield* runApiOperationCommandEffect<ChatResponse>("chats create", options, (client) =>
    client.chats.createEffect({
      forkedFromChatId: options.forkedFromChatId,
      origin: options.origin,
      ownerUserId: options.ownerUserId,
      title: options.title,
      visibility: options.visibility,
      workspaceId: options.workspaceId,
    })
  )
})

const runChatListEffect = Effect.fn("cli.commands.chats.list")(function* (
  options: ChatListOptions
) {
  return yield* runApiOperationCommandEffect<ChatListResponse>("chats list", options, (client) =>
    client.chats.listEffect({
      limit: options.limit,
      ownerUserId: options.ownerUserId,
      status: options.status,
      visibility: options.visibility,
      workspaceId: options.workspaceId,
    })
  )
})

const runChatGetEffect = Effect.fn("cli.commands.chats.get")(function* (options: ChatGetOptions) {
  return yield* runApiOperationCommandEffect<ChatResponse>("chats get", options, (client) =>
    client.chats.getEffect({
      chatId: options.chatId,
    })
  )
})

const runChatArchiveEffect = Effect.fn("cli.commands.chats.archive")(function* (
  options: ChatArchiveOptions
) {
  return yield* runApiOperationCommandEffect<ChatResponse>("chats archive", options, (client) =>
    client.chats.archiveEffect({
      chatId: options.chatId,
    })
  )
})

const runChatParticipantAddEffect = Effect.fn("cli.commands.chats.addParticipant")(function* (
  options: ChatParticipantAddOptions
) {
  return yield* runApiOperationCommandEffect<ChatParticipantResponse>(
    "chats add-participant",
    options,
    (client) =>
      client.chats.addParticipantEffect({
        agentProfileId: options.agentProfileId,
        chatId: options.chatId,
        displayName: options.displayName,
        participantType: options.participantType,
        userId: options.userId,
        workspaceId: options.workspaceId,
      })
  )
})

const runChatMessagePostEffect = Effect.fn("cli.commands.chats.postMessage")(function* (
  options: ChatMessagePostOptions
) {
  return yield* runApiOperationCommandEffect<ChatMessageResponse>(
    "chats post-message",
    options,
    (client) =>
      client.chats.postMessageEffect({
        agentRunId: options.agentRunId,
        aiGenerationId: options.aiGenerationId,
        chatId: options.chatId,
        metadata: options.metadata,
        parts: options.parts,
        role: options.role,
        source: options.source,
        workspaceId: options.workspaceId,
      })
  )
})

const runChatMessageListEffect = Effect.fn("cli.commands.chats.listMessages")(function* (
  options: ChatMessageListOptions
) {
  return yield* runApiOperationCommandEffect<ChatMessageListResponse>(
    "chats list-messages",
    options,
    (client) =>
      client.chats.listMessagesEffect({
        chatId: options.chatId,
      })
  )
})

const runChatResourceAttachEffect = Effect.fn("cli.commands.chats.attachResource")(function* (
  options: ChatResourceAttachOptions
) {
  return yield* runApiOperationCommandEffect<ChatAttachmentResponse>(
    "chats attach-resource",
    options,
    (client) =>
      client.chats.attachResourceEffect({
        chatId: options.chatId,
        chatMessageId: options.chatMessageId,
        label: options.label,
        metadata: options.metadata,
        resourceId: options.resourceId,
        resourceType: options.resourceType,
        storageObjectId: options.storageObjectId,
        workspaceId: options.workspaceId,
      })
  )
})

const runChatCitationRecordEffect = Effect.fn("cli.commands.chats.recordCitation")(function* (
  options: ChatCitationRecordOptions
) {
  return yield* runApiOperationCommandEffect<ChatCitationResponse>(
    "chats record-citation",
    options,
    (client) =>
      client.chats.recordCitationEffect({
        chatId: options.chatId,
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
      })
  )
})

const runChatStreamStartEffect = Effect.fn("cli.commands.chats.startStream")(function* (
  options: ChatStreamStartOptions
) {
  return yield* runApiOperationCommandEffect<ChatStreamResponse>(
    "chats start-stream",
    options,
    (client) =>
      client.chats.startStreamEffect({
        agentRunId: options.agentRunId,
        aiGenerationId: options.aiGenerationId,
        chatId: options.chatId,
        workspaceId: options.workspaceId,
      })
  )
})

const runChatStreamCompleteEffect = Effect.fn("cli.commands.chats.completeStream")(function* (
  options: ChatStreamCompleteOptions
) {
  return yield* runApiOperationCommandEffect<ChatStreamResponse>(
    "chats complete-stream",
    options,
    (client) =>
      client.chats.completeStreamEffect({
        chatId: options.chatId,
        responseMessageId: options.responseMessageId,
        streamId: options.streamId,
      })
  )
})

const runChatStreamFailEffect = Effect.fn("cli.commands.chats.failStream")(function* (
  options: ChatStreamFailOptions
) {
  return yield* runApiOperationCommandEffect<ChatStreamResponse>(
    "chats fail-stream",
    options,
    (client) =>
      client.chats.failStreamEffect({
        chatId: options.chatId,
        errorCode: options.errorCode,
        errorMessage: options.errorMessage,
        streamId: options.streamId,
      })
  )
})

const runChatStreamCancelEffect = Effect.fn("cli.commands.chats.cancelStream")(function* (
  options: ChatStreamCancelOptions
) {
  return yield* runApiOperationCommandEffect<ChatStreamResponse>(
    "chats cancel-stream",
    options,
    (client) =>
      client.chats.cancelStreamEffect({
        chatId: options.chatId,
        streamId: options.streamId,
      })
  )
})
