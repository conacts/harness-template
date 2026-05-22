import { Effect } from "effect"

import type {
  ArchiveConversationRecordInput,
  CancelConversationStreamRecordInput,
  ChatRepository,
  CompleteConversationStreamRecordInput,
  CreateConversationMessageAttachmentRecordInput,
  CreateConversationMessageCitationRecordInput,
  CreateConversationMessageRecordInput,
  CreateConversationParticipantRecordInput,
  CreateConversationRecordInput,
  CreateConversationStreamRecordInput,
  FailConversationStreamRecordInput,
  GetConversationMessageRecordInput,
  GetConversationRecordInput,
  GetConversationStreamRecordInput,
  ListConversationRecordsInput,
} from "../repository/index.js"
import type {
  ConversationMessageAttachmentRecord,
  ConversationMessageCitationRecord,
  ConversationMessageRecord,
  ConversationParticipantRecord,
  ConversationRecord,
  ConversationStreamRecord,
  ConversationTranscript,
} from "../chat.js"
import { chatTestDate } from "./types.js"

export type CreateMemoryChatRepositoryOptions = {
  readonly attachments?: readonly ConversationMessageAttachmentRecord[]
  readonly citations?: readonly ConversationMessageCitationRecord[]
  readonly conversations?: readonly ConversationRecord[]
  readonly messages?: readonly ConversationMessageRecord[]
  readonly now?: () => Date
  readonly participants?: readonly ConversationParticipantRecord[]
  readonly streams?: readonly ConversationStreamRecord[]
}

export type MemoryChatRepository = ChatRepository & {
  readonly listAttachments: () => readonly ConversationMessageAttachmentRecord[]
  readonly listCitations: () => readonly ConversationMessageCitationRecord[]
  readonly listConversations: () => readonly ConversationRecord[]
  readonly listMessages: () => readonly ConversationMessageRecord[]
  readonly listParticipants: () => readonly ConversationParticipantRecord[]
  readonly listStreams: () => readonly ConversationStreamRecord[]
}

export function createMemoryChatRepository(
  options: CreateMemoryChatRepositoryOptions = {}
): MemoryChatRepository {
  const now = options.now ?? (() => chatTestDate)
  const conversations = new Map<string, ConversationRecord>(
    (options.conversations ?? []).map((record) => [record.id, cloneRecord(record)])
  )
  const participants = new Map<string, ConversationParticipantRecord>(
    (options.participants ?? []).map((record) => [record.id, cloneRecord(record)])
  )
  const messages = new Map<string, ConversationMessageRecord>(
    (options.messages ?? []).map((record) => [record.id, cloneRecord(record)])
  )
  const attachments = new Map<string, ConversationMessageAttachmentRecord>(
    (options.attachments ?? []).map((record) => [record.id, cloneRecord(record)])
  )
  const citations = new Map<string, ConversationMessageCitationRecord>(
    (options.citations ?? []).map((record) => [record.id, cloneRecord(record)])
  )
  const streams = new Map<string, ConversationStreamRecord>(
    (options.streams ?? []).map((record) => [record.id, cloneRecord(record)])
  )

  return {
    addConversationParticipantEffect: (input) =>
      Effect.sync(() => {
        const record = createParticipantRecord(input, now())

        participants.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    archiveConversationEffect: (input) =>
      Effect.sync(() => {
        const existing = findConversation(conversations, input)

        if (!existing) {
          return null
        }

        const record = archiveConversationRecord(existing, input)

        conversations.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    attachConversationMessageResourceEffect: (input) =>
      Effect.sync(() => {
        const record = createAttachmentRecord(input, now())

        attachments.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    cancelConversationStreamEffect: (input) =>
      Effect.sync(() => {
        const existing = findStream(streams, input)

        if (!existing || existing.status !== "streaming") {
          return null
        }

        const record = cancelStreamRecord(existing, input)

        streams.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    completeConversationStreamEffect: (input) =>
      Effect.sync(() => {
        const existing = findStream(streams, input)

        if (!existing || existing.status !== "streaming") {
          return null
        }

        const record = completeStreamRecord(existing, input)

        streams.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    createConversationEffect: (input) =>
      Effect.sync(() => {
        const record = createConversationRecord(input, now())

        conversations.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    failConversationStreamEffect: (input) =>
      Effect.sync(() => {
        const existing = findStream(streams, input)

        if (!existing || existing.status !== "streaming") {
          return null
        }

        const record = failStreamRecord(existing, input)

        streams.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    getConversationEffect: (input) => Effect.sync(() => findConversation(conversations, input)),
    getConversationMessageEffect: (input) => Effect.sync(() => findMessage(messages, input)),
    getConversationStreamEffect: (input) => Effect.sync(() => findStream(streams, input)),
    getConversationTranscriptEffect: (input) =>
      Effect.sync(() =>
        createTranscript(conversations, participants, messages, attachments, citations, input)
      ),
    listConversationMessageAttachmentsEffect: (input) =>
      Effect.sync(() =>
        [...attachments.values()]
          .filter((record) => matchesConversationScope(record, input))
          .sort(sortByCreatedAtAscending)
          .map(cloneRecord)
      ),
    listConversationMessageCitationsEffect: (input) =>
      Effect.sync(() =>
        [...citations.values()]
          .filter((record) => matchesConversationScope(record, input))
          .sort(sortByCreatedAtAscending)
          .map(cloneRecord)
      ),
    listConversationMessagesEffect: (input) =>
      Effect.sync(() =>
        [...messages.values()]
          .filter((record) => matchesConversationScope(record, input))
          .sort(sortByCreatedAtAscending)
          .slice(0, input.limit)
          .map(cloneRecord)
      ),
    listConversationParticipantsEffect: (input) =>
      Effect.sync(() =>
        [...participants.values()]
          .filter((record) => matchesConversationScope(record, input))
          .sort(sortParticipantsAscending)
          .map(cloneRecord)
      ),
    listConversationsEffect: (input) =>
      Effect.sync(() =>
        [...conversations.values()]
          .filter((record) => matchesConversationListInput(record, input))
          .sort(sortConversationsDescending)
          .slice(0, input.limit)
          .map(cloneRecord)
      ),
    listAttachments: () => [...attachments.values()].map(cloneRecord),
    listCitations: () => [...citations.values()].map(cloneRecord),
    listConversations: () => [...conversations.values()].map(cloneRecord),
    listMessages: () => [...messages.values()].map(cloneRecord),
    listParticipants: () => [...participants.values()].map(cloneRecord),
    listStreams: () => [...streams.values()].map(cloneRecord),
    postConversationMessageEffect: (input) =>
      Effect.sync(() => {
        const record = createMessageRecord(input, now())

        messages.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    recordConversationMessageCitationEffect: (input) =>
      Effect.sync(() => {
        const record = createCitationRecord(input, now())

        citations.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
    startConversationStreamEffect: (input) =>
      Effect.sync(() => {
        const record = createStreamRecord(input, now())

        streams.set(record.id, cloneRecord(record))

        return cloneRecord(record)
      }),
  }
}

function createConversationRecord(
  input: CreateConversationRecordInput,
  createdAt: Date
): ConversationRecord {
  return {
    archivedAt: input.archivedAt ?? null,
    createdAt: input.createdAt ?? createdAt,
    createdByActor: input.createdByActor,
    forkedFromConversationId: input.forkedFromConversationId ?? null,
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

function archiveConversationRecord(
  existing: ConversationRecord,
  input: ArchiveConversationRecordInput
): ConversationRecord {
  return {
    ...existing,
    archivedAt: input.archivedAt,
    status: "archived",
    updatedAt: input.archivedAt,
  }
}

function createParticipantRecord(
  input: CreateConversationParticipantRecordInput,
  joinedAt: Date
): ConversationParticipantRecord {
  return {
    agentProfileId: input.agentProfileId ?? null,
    conversationId: input.conversationId,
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
  input: CreateConversationMessageRecordInput,
  createdAt: Date
): ConversationMessageRecord {
  return {
    agentRunId: input.agentRunId ?? null,
    aiGenerationId: input.aiGenerationId ?? null,
    conversationId: input.conversationId,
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
  input: CreateConversationMessageAttachmentRecordInput,
  createdAt: Date
): ConversationMessageAttachmentRecord {
  return {
    conversationId: input.conversationId,
    conversationMessageId: input.conversationMessageId,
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
  input: CreateConversationMessageCitationRecordInput,
  createdAt: Date
): ConversationMessageCitationRecord {
  return {
    conversationId: input.conversationId,
    conversationMessageId: input.conversationMessageId,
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

function createStreamRecord(
  input: CreateConversationStreamRecordInput,
  createdAt: Date
): ConversationStreamRecord {
  return {
    agentRunId: input.agentRunId ?? null,
    aiGenerationId: input.aiGenerationId ?? null,
    canceledAt: null,
    completedAt: null,
    conversationId: input.conversationId,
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
  existing: ConversationStreamRecord,
  input: CompleteConversationStreamRecordInput
): ConversationStreamRecord {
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
  existing: ConversationStreamRecord,
  input: FailConversationStreamRecordInput
): ConversationStreamRecord {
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
  existing: ConversationStreamRecord,
  input: CancelConversationStreamRecordInput
): ConversationStreamRecord {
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
  conversations: ReadonlyMap<string, ConversationRecord>,
  participants: ReadonlyMap<string, ConversationParticipantRecord>,
  messages: ReadonlyMap<string, ConversationMessageRecord>,
  attachments: ReadonlyMap<string, ConversationMessageAttachmentRecord>,
  citations: ReadonlyMap<string, ConversationMessageCitationRecord>,
  input: GetConversationRecordInput
): ConversationTranscript | null {
  const conversation = findConversation(conversations, input)

  if (!conversation) {
    return null
  }

  return {
    attachments: [...attachments.values()]
      .filter((record) => matchesConversationScope(record, input))
      .sort(sortByCreatedAtAscending)
      .map(cloneRecord),
    citations: [...citations.values()]
      .filter((record) => matchesConversationScope(record, input))
      .sort(sortByCreatedAtAscending)
      .map(cloneRecord),
    conversation,
    messages: [...messages.values()]
      .filter((record) => matchesConversationScope(record, input))
      .sort(sortByCreatedAtAscending)
      .map(cloneRecord),
    participants: [...participants.values()]
      .filter((record) => matchesConversationScope(record, input))
      .sort(sortParticipantsAscending)
      .map(cloneRecord),
  }
}

function findConversation(
  conversations: ReadonlyMap<string, ConversationRecord>,
  input: GetConversationRecordInput
): ConversationRecord | null {
  const record = conversations.get(input.conversationId)

  if (record?.organizationId !== input.organizationId) {
    return null
  }

  return cloneRecord(record)
}

function findMessage(
  messages: ReadonlyMap<string, ConversationMessageRecord>,
  input: GetConversationMessageRecordInput
): ConversationMessageRecord | null {
  const record = messages.get(input.conversationMessageId)

  if (
    record?.conversationId !== input.conversationId ||
    record.organizationId !== input.organizationId
  ) {
    return null
  }

  return cloneRecord(record)
}

function findStream(
  streams: ReadonlyMap<string, ConversationStreamRecord>,
  input:
    | CancelConversationStreamRecordInput
    | CompleteConversationStreamRecordInput
    | FailConversationStreamRecordInput
    | GetConversationStreamRecordInput
): ConversationStreamRecord | null {
  const record = streams.get(input.streamId)

  if (
    record?.conversationId !== input.conversationId ||
    record.organizationId !== input.organizationId
  ) {
    return null
  }

  return cloneRecord(record)
}

function matchesConversationScope(
  record: { readonly conversationId: string; readonly organizationId: string },
  input: { readonly conversationId: string; readonly organizationId: string }
): boolean {
  return (
    record.conversationId === input.conversationId && record.organizationId === input.organizationId
  )
}

function matchesConversationListInput(
  record: ConversationRecord,
  input: ListConversationRecordsInput
): boolean {
  if (record.organizationId !== input.organizationId) {
    return false
  }

  if (input.ownerUserId && record.ownerUserId !== input.ownerUserId) {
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

function sortConversationsDescending(left: ConversationRecord, right: ConversationRecord): number {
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
  left: ConversationParticipantRecord,
  right: ConversationParticipantRecord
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
