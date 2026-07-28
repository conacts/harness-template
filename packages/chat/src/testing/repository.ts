import { Effect } from "effect"

import type {
  ArchiveChatRecordInput,
  CancelChatStreamRecordInput,
  ChatRepository,
  CompleteChatStreamRecordInput,
  CreateChatMessageAttachmentRecordInput,
  CreateChatMessageCitationRecordInput,
  CreateChatMessageRecordInput,
  CreateChatParticipantRecordInput,
  CreateChatRecordInput,
  CreateChatStreamRecordInput,
  FailChatStreamRecordInput,
  GetChatMessageRecordInput,
  GetChatRecordInput,
  GetChatStreamRecordInput,
  ListChatRecordsInput,
} from "../repository/index.js"
import type {
  ChatMessageAttachmentRecord,
  ChatMessageCitationRecord,
  ChatMessageRecord,
  ChatParticipantRecord,
  ChatRecord,
  ChatStreamRecord,
  ChatTranscript,
} from "../chat.js"
import { chatTestDate } from "./types.js"

export type CreateMemoryChatRepositoryOptions = {
  readonly attachments?: readonly ChatMessageAttachmentRecord[]
  readonly citations?: readonly ChatMessageCitationRecord[]
  readonly chats?: readonly ChatRecord[]
  readonly messages?: readonly ChatMessageRecord[]
  readonly now?: () => Date
  readonly participants?: readonly ChatParticipantRecord[]
  readonly streams?: readonly ChatStreamRecord[]
}

export type MemoryChatRepository = ChatRepository & {
  readonly listAttachments: () => readonly ChatMessageAttachmentRecord[]
  readonly listCitations: () => readonly ChatMessageCitationRecord[]
  readonly listChats: () => readonly ChatRecord[]
  readonly listMessages: () => readonly ChatMessageRecord[]
  readonly listParticipants: () => readonly ChatParticipantRecord[]
  readonly listStreams: () => readonly ChatStreamRecord[]
}

export function createMemoryChatRepository(
  options: CreateMemoryChatRepositoryOptions = {}
): MemoryChatRepository {
  const now = options.now ?? (() => chatTestDate)
  const chats = new Map<string, ChatRecord>(
    (options.chats ?? []).map((record) => [record.id, cloneRecord(record)])
  )
  const participants = new Map<string, ChatParticipantRecord>(
    (options.participants ?? []).map((record) => [record.id, cloneRecord(record)])
  )
  const messages = new Map<string, ChatMessageRecord>(
    (options.messages ?? []).map((record) => [record.id, cloneRecord(record)])
  )
  const attachments = new Map<string, ChatMessageAttachmentRecord>(
    (options.attachments ?? []).map((record) => [record.id, cloneRecord(record)])
  )
  const citations = new Map<string, ChatMessageCitationRecord>(
    (options.citations ?? []).map((record) => [record.id, cloneRecord(record)])
  )
  const streams = new Map<string, ChatStreamRecord>(
    (options.streams ?? []).map((record) => [record.id, cloneRecord(record)])
  )

  return {
    addChatParticipantEffect: (input) =>
      Effect.sync(() => {
        const record = createParticipantRecord(input, now())

        participants.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    archiveChatEffect: (input) =>
      Effect.sync(() => {
        const existing = findChat(chats, input)

        if (!existing) {
          return null
        }

        const record = archiveChatRecord(existing, input)

        chats.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    attachChatMessageResourceEffect: (input) =>
      Effect.sync(() => {
        const record = createAttachmentRecord(input, now())

        attachments.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    cancelChatStreamEffect: (input) =>
      Effect.sync(() => {
        const existing = findStream(streams, input)

        if (existing?.status !== "streaming") {
          return null
        }

        const record = cancelStreamRecord(existing, input)

        streams.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    completeChatStreamEffect: (input) =>
      Effect.sync(() => {
        const existing = findStream(streams, input)

        if (existing?.status !== "streaming") {
          return null
        }

        const record = completeStreamRecord(existing, input)

        streams.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    createChatEffect: (input) =>
      Effect.sync(() => {
        const record = createChatRecord(input, now())

        chats.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    failChatStreamEffect: (input) =>
      Effect.sync(() => {
        const existing = findStream(streams, input)

        if (existing?.status !== "streaming") {
          return null
        }

        const record = failStreamRecord(existing, input)

        streams.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    getChatEffect: (input) => Effect.sync(() => findChat(chats, input)),
    getChatMessageEffect: (input) => Effect.sync(() => findMessage(messages, input)),
    getChatStreamEffect: (input) => Effect.sync(() => findStream(streams, input)),
    getChatTranscriptEffect: (input) =>
      Effect.sync(() =>
        createTranscript(chats, participants, messages, attachments, citations, input)
      ),
    listChatMessageAttachmentsEffect: (input) =>
      Effect.sync(() =>
        [...attachments.values()]
          .filter((record) => matchesChatScope(record, input))
          .sort(sortByCreatedAtAscending)
          .map(cloneRecord)
      ),
    listChatMessageCitationsEffect: (input) =>
      Effect.sync(() =>
        [...citations.values()]
          .filter((record) => matchesChatScope(record, input))
          .sort(sortByCreatedAtAscending)
          .map(cloneRecord)
      ),
    listChatMessagesEffect: (input) =>
      Effect.sync(() =>
        [...messages.values()]
          .filter((record) => matchesChatScope(record, input))
          .sort(sortByCreatedAtAscending)
          .slice(0, input.limit)
          .map(cloneRecord)
      ),
    listChatParticipantsEffect: (input) =>
      Effect.sync(() =>
        [...participants.values()]
          .filter((record) => matchesChatScope(record, input))
          .sort(sortParticipantsAscending)
          .map(cloneRecord)
      ),
    listChatsEffect: (input) =>
      Effect.sync(() =>
        [...chats.values()]
          .filter((record) => matchesChatListInput(record, input))
          .sort(sortChatsDescending)
          .slice(0, input.limit)
          .map(cloneRecord)
      ),
    listAttachments: () => [...attachments.values()].map(cloneRecord),
    listCitations: () => [...citations.values()].map(cloneRecord),
    listChats: () => [...chats.values()].map(cloneRecord),
    listMessages: () => [...messages.values()].map(cloneRecord),
    listParticipants: () => [...participants.values()].map(cloneRecord),
    listStreams: () => [...streams.values()].map(cloneRecord),
    postChatMessageEffect: (input) =>
      Effect.sync(() => {
        const record = createMessageRecord(input, now())

        messages.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    recordChatMessageCitationEffect: (input) =>
      Effect.sync(() => {
        const record = createCitationRecord(input, now())

        citations.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    startChatStreamEffect: (input) =>
      Effect.sync(() => {
        const record = createStreamRecord(input, now())

        streams.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
  }
}

function createChatRecord(input: CreateChatRecordInput, createdAt: Date): ChatRecord {
  return {
    archivedAt: input.archivedAt ?? null,
    createdAt: input.createdAt ?? createdAt,
    createdByActor: input.createdByActor,
    forkedFromChatId: input.forkedFromChatId ?? null,
    id: input.id,
    organizationId: input.organizationId,
    origin: input.origin ?? "user",
    ownerUserId: input.ownerUserId,
    status: input.status ?? "active",
    title: input.title,
    updatedAt: input.updatedAt ?? createdAt,
    visibility: input.visibility ?? "private",
    workspaceId: input.workspaceId ?? null,
  }
}

function archiveChatRecord(existing: ChatRecord, input: ArchiveChatRecordInput): ChatRecord {
  return {
    ...existing,
    archivedAt: input.archivedAt,
    status: "archived",
    updatedAt: input.archivedAt,
  }
}

function createParticipantRecord(
  input: CreateChatParticipantRecordInput,
  joinedAt: Date
): ChatParticipantRecord {
  return {
    agentProfileId: input.agentProfileId ?? null,
    chatId: input.chatId,
    displayName: input.displayName ?? null,
    id: input.id,
    joinedAt: input.joinedAt ?? joinedAt,
    leftAt: input.leftAt ?? null,
    organizationId: input.organizationId,
    participantType: input.participantType,
    userId: input.userId ?? null,
    workspaceId: input.workspaceId ?? null,
  }
}

function createMessageRecord(
  input: CreateChatMessageRecordInput,
  createdAt: Date
): ChatMessageRecord {
  return {
    agentRunId: input.agentRunId ?? null,
    aiGenerationId: input.aiGenerationId ?? null,
    chatId: input.chatId,
    createdAt: input.createdAt ?? createdAt,
    createdByActor: input.createdByActor,
    id: input.id,
    metadata: input.metadata ?? null,
    organizationId: input.organizationId,
    parts: input.parts,
    role: input.role,
    source: input.source,
    workspaceId: input.workspaceId ?? null,
  }
}

function createAttachmentRecord(
  input: CreateChatMessageAttachmentRecordInput,
  createdAt: Date
): ChatMessageAttachmentRecord {
  return {
    chatId: input.chatId,
    chatMessageId: input.chatMessageId,
    createdAt: input.createdAt ?? createdAt,
    id: input.id,
    label: input.label ?? null,
    metadata: input.metadata ?? null,
    organizationId: input.organizationId,
    resourceId: input.resourceId,
    resourceType: input.resourceType,
    storageObjectId: input.storageObjectId ?? null,
    workspaceId: input.workspaceId ?? null,
  }
}

function createCitationRecord(
  input: CreateChatMessageCitationRecordInput,
  createdAt: Date
): ChatMessageCitationRecord {
  return {
    chatId: input.chatId,
    chatMessageId: input.chatMessageId,
    createdAt: input.createdAt ?? createdAt,
    documentChunkId: input.documentChunkId ?? null,
    documentId: input.documentId ?? null,
    documentSourceSpanId: input.documentSourceSpanId ?? null,
    id: input.id,
    metadata: input.metadata ?? null,
    organizationId: input.organizationId,
    partIndex: input.partIndex ?? null,
    quoteHash: input.quoteHash ?? null,
    resourceId: input.resourceId,
    resourceType: input.resourceType,
    workspaceId: input.workspaceId ?? null,
  }
}

function createStreamRecord(input: CreateChatStreamRecordInput, createdAt: Date): ChatStreamRecord {
  return {
    agentRunId: input.agentRunId ?? null,
    aiGenerationId: input.aiGenerationId ?? null,
    canceledAt: null,
    completedAt: null,
    chatId: input.chatId,
    createdAt: input.createdAt ?? createdAt,
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: input.id,
    organizationId: input.organizationId,
    responseMessageId: null,
    startedAt: input.startedAt,
    status: "streaming",
    updatedAt: input.updatedAt ?? createdAt,
    workspaceId: input.workspaceId ?? null,
  }
}

function completeStreamRecord(
  existing: ChatStreamRecord,
  input: CompleteChatStreamRecordInput
): ChatStreamRecord {
  return {
    ...existing,
    canceledAt: null,
    completedAt: input.completedAt,
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    responseMessageId: input.responseMessageId,
    status: "completed",
    updatedAt: input.completedAt,
  }
}

function failStreamRecord(
  existing: ChatStreamRecord,
  input: FailChatStreamRecordInput
): ChatStreamRecord {
  return {
    ...existing,
    canceledAt: null,
    completedAt: null,
    errorCode: input.errorCode ?? null,
    errorMessage: input.errorMessage,
    failedAt: input.failedAt,
    responseMessageId: null,
    status: "failed",
    updatedAt: input.failedAt,
  }
}

function cancelStreamRecord(
  existing: ChatStreamRecord,
  input: CancelChatStreamRecordInput
): ChatStreamRecord {
  return {
    ...existing,
    canceledAt: input.canceledAt,
    completedAt: null,
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    responseMessageId: null,
    status: "canceled",
    updatedAt: input.canceledAt,
  }
}

function createTranscript(
  chats: ReadonlyMap<string, ChatRecord>,
  participants: ReadonlyMap<string, ChatParticipantRecord>,
  messages: ReadonlyMap<string, ChatMessageRecord>,
  attachments: ReadonlyMap<string, ChatMessageAttachmentRecord>,
  citations: ReadonlyMap<string, ChatMessageCitationRecord>,
  input: GetChatRecordInput
): ChatTranscript | null {
  const chat = findChat(chats, input)

  if (!chat) {
    return null
  }

  return {
    attachments: [...attachments.values()]
      .filter((record) => matchesChatScope(record, input))
      .sort(sortByCreatedAtAscending)
      .map(cloneRecord),
    citations: [...citations.values()]
      .filter((record) => matchesChatScope(record, input))
      .sort(sortByCreatedAtAscending)
      .map(cloneRecord),
    chat,
    messages: [...messages.values()]
      .filter((record) => matchesChatScope(record, input))
      .sort(sortByCreatedAtAscending)
      .map(cloneRecord),
    participants: [...participants.values()]
      .filter((record) => matchesChatScope(record, input))
      .sort(sortParticipantsAscending)
      .map(cloneRecord),
  }
}

function findChat(
  chats: ReadonlyMap<string, ChatRecord>,
  input: GetChatRecordInput
): ChatRecord | null {
  const record = chats.get(input.chatId)

  if (record?.organizationId !== input.organizationId) {
    return null
  }

  return cloneRecord(record)
}

function findMessage(
  messages: ReadonlyMap<string, ChatMessageRecord>,
  input: GetChatMessageRecordInput
): ChatMessageRecord | null {
  const record = messages.get(input.chatMessageId)

  if (record?.chatId !== input.chatId || record.organizationId !== input.organizationId) {
    return null
  }

  return cloneRecord(record)
}

function findStream(
  streams: ReadonlyMap<string, ChatStreamRecord>,
  input:
    | CancelChatStreamRecordInput
    | CompleteChatStreamRecordInput
    | FailChatStreamRecordInput
    | GetChatStreamRecordInput
): ChatStreamRecord | null {
  const record = streams.get(input.streamId)

  if (record?.chatId !== input.chatId || record.organizationId !== input.organizationId) {
    return null
  }

  return cloneRecord(record)
}

function matchesChatScope(
  record: { readonly chatId: string; readonly organizationId: string },
  input: { readonly chatId: string; readonly organizationId: string }
): boolean {
  return record.chatId === input.chatId && record.organizationId === input.organizationId
}

function matchesChatListInput(record: ChatRecord, input: ListChatRecordsInput): boolean {
  if (record.organizationId !== input.organizationId) {
    return false
  }

  if (
    input.ownerUserId !== null &&
    input.ownerUserId !== undefined &&
    input.ownerUserId.length > 0 &&
    record.ownerUserId !== input.ownerUserId
  ) {
    return false
  }

  if (input.status && record.status !== input.status) {
    return false
  }

  if (input.visibility && record.visibility !== input.visibility) {
    return false
  }

  if (input.workspaceId !== undefined && record.workspaceId !== input.workspaceId) {
    return false
  }

  return true
}

function sortChatsDescending(left: ChatRecord, right: ChatRecord): number {
  return (
    compareDatesDescending(left.createdAt, right.createdAt) ||
    compareStringsDescending(left.id, right.id)
  )
}

function sortByCreatedAtAscending(
  left: { readonly createdAt: Date; readonly id: string },
  right: { readonly createdAt: Date; readonly id: string }
): number {
  return (
    compareDatesAscending(left.createdAt, right.createdAt) ||
    compareStringsAscending(left.id, right.id)
  )
}

function sortParticipantsAscending(
  left: ChatParticipantRecord,
  right: ChatParticipantRecord
): number {
  return (
    compareDatesAscending(left.joinedAt, right.joinedAt) ||
    compareStringsAscending(left.id, right.id)
  )
}

function compareDatesAscending(left: Date, right: Date): number {
  return left.getTime() - right.getTime()
}

function compareDatesDescending(left: Date, right: Date): number {
  return right.getTime() - left.getTime()
}

function compareStringsAscending(left: string, right: string): number {
  return left.localeCompare(right)
}

function compareStringsDescending(left: string, right: string): number {
  return right.localeCompare(left)
}

function cloneRecord<T>(record: T): T {
  return structuredClone(record)
}
