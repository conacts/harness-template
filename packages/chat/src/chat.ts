import { Schema } from "effect"

export const chatIdPrefix = "chat_"
export const chatMessageIdPrefix = "chatmsg_"
export const chatParticipantIdPrefix = "chatpart_"
export const chatAttachmentIdPrefix = "chatatt_"
export const chatCitationIdPrefix = "chatcite_"
export const chatStreamIdPrefix = "chatstream_"

export const chatResourceType = "chat"
export const chatMessageResourceType = "chat_message"

export const chatStatuses = ["active", "archived"] as const
export const chatVisibilities = ["private", "organization"] as const
export const chatOrigins = ["user", "agent", "workflow", "system"] as const
export const chatActorTypes = ["user", "api_key", "agent", "system", "workflow"] as const
export const chatParticipantTypes = ["user", "assistant", "agent", "system"] as const
export const chatMessageRoles = ["user", "assistant", "system", "agent", "tool"] as const
export const chatMessageSources = ["human", "ai", "agent", "system", "tool"] as const
export const chatStreamStatuses = [
  "pending",
  "streaming",
  "completed",
  "failed",
  "canceled",
] as const

export type ChatStatus = (typeof chatStatuses)[number]
export type ChatVisibility = (typeof chatVisibilities)[number]
export type ChatOrigin = (typeof chatOrigins)[number]
export type ChatActorType = (typeof chatActorTypes)[number]
export type ChatParticipantType = (typeof chatParticipantTypes)[number]
export type ChatParticipantRole = ChatParticipantType
export type ChatMessageRole = (typeof chatMessageRoles)[number]
export type ChatMessageSource = (typeof chatMessageSources)[number]
export type ChatStreamStatus = (typeof chatStreamStatuses)[number]

export type ChatJsonPrimitive = boolean | number | string | null

export type ChatJsonValue = ChatJsonPrimitive | readonly ChatJsonValue[] | ChatJsonObject

export type ChatJsonObject = {
  readonly [key: string]: ChatJsonValue
}

export type ChatMessagePart = {
  readonly type: string
  readonly [key: string]: ChatJsonValue
}

export type ChatMessageParts = readonly ChatMessagePart[]

const nonEmptyChatStringSchema = Schema.String.check(Schema.isNonEmpty())
const nullableChatStringSchema = Schema.NullOr(nonEmptyChatStringSchema)
const nullableChatDateSchema = Schema.NullOr(Schema.Date)

export const chatStatusSchema = Schema.Literals(chatStatuses)
export const chatVisibilitySchema = Schema.Literals(chatVisibilities)
export const chatOriginSchema = Schema.Literals(chatOrigins)
export const chatActorTypeSchema = Schema.Literals(chatActorTypes)
export const chatParticipantTypeSchema = Schema.Literals(chatParticipantTypes)
export const chatMessageRoleSchema = Schema.Literals(chatMessageRoles)
export const chatMessageSourceSchema = Schema.Literals(chatMessageSources)
export const chatStreamStatusSchema = Schema.Literals(chatStreamStatuses)

export const chatJsonPrimitiveSchema = Schema.Union([
  Schema.Boolean,
  Schema.Number,
  Schema.String,
  Schema.Null,
])

export const chatJsonValueSchema: Schema.Codec<ChatJsonValue> = Schema.suspend(
  (): Schema.Codec<ChatJsonValue> =>
    Schema.Union([
      chatJsonPrimitiveSchema,
      Schema.Array(chatJsonValueSchema),
      Schema.Record(Schema.String, chatJsonValueSchema),
    ])
)

export const chatJsonObjectSchema = Schema.Record(Schema.String, chatJsonValueSchema)

export const chatMessagePartSchema = Schema.StructWithRest(
  Schema.Struct({
    type: nonEmptyChatStringSchema,
  }),
  [chatJsonObjectSchema]
)

export const chatMessagePartsSchema = Schema.Array(chatMessagePartSchema).check(Schema.isNonEmpty())

export const chatActorSchema = Schema.Struct({
  id: Schema.optionalKey(Schema.NullOr(nonEmptyChatStringSchema)),
  type: chatActorTypeSchema,
})

export type ChatActor = typeof chatActorSchema.Type

export const chatContextSchema = Schema.Struct({
  actor: Schema.optionalKey(chatActorSchema),
  correlationId: Schema.optionalKey(nullableChatStringSchema),
  organizationId: nonEmptyChatStringSchema,
  requestId: Schema.optionalKey(nullableChatStringSchema),
  workspaceId: Schema.optionalKey(nullableChatStringSchema),
})

export type ChatContext = typeof chatContextSchema.Type

export const chatRecordSchema = Schema.Struct({
  archivedAt: nullableChatDateSchema,
  createdAt: Schema.Date,
  createdByActor: chatActorSchema,
  forkedFromChatId: nullableChatStringSchema,
  id: nonEmptyChatStringSchema,
  organizationId: nonEmptyChatStringSchema,
  origin: chatOriginSchema,
  ownerUserId: nonEmptyChatStringSchema,
  status: chatStatusSchema,
  title: nonEmptyChatStringSchema,
  updatedAt: Schema.Date,
  visibility: chatVisibilitySchema,
  workspaceId: nullableChatStringSchema,
})

export type ChatRecord = typeof chatRecordSchema.Type

export const chatParticipantRecordSchema = Schema.Struct({
  agentProfileId: nullableChatStringSchema,
  chatId: nonEmptyChatStringSchema,
  displayName: nullableChatStringSchema,
  id: nonEmptyChatStringSchema,
  joinedAt: Schema.Date,
  leftAt: nullableChatDateSchema,
  organizationId: nonEmptyChatStringSchema,
  participantType: chatParticipantTypeSchema,
  userId: nullableChatStringSchema,
  workspaceId: nullableChatStringSchema,
})

export type ChatParticipantRecord = typeof chatParticipantRecordSchema.Type

export const chatMessageRecordSchema = Schema.Struct({
  agentRunId: nullableChatStringSchema,
  aiGenerationId: nullableChatStringSchema,
  chatId: nonEmptyChatStringSchema,
  createdAt: Schema.Date,
  createdByActor: chatActorSchema,
  id: nonEmptyChatStringSchema,
  metadata: Schema.NullOr(chatJsonObjectSchema),
  organizationId: nonEmptyChatStringSchema,
  parts: chatMessagePartsSchema,
  role: chatMessageRoleSchema,
  source: chatMessageSourceSchema,
  workspaceId: nullableChatStringSchema,
})

export type ChatMessageRecord = typeof chatMessageRecordSchema.Type

export const chatMessageAttachmentRecordSchema = Schema.Struct({
  chatId: nonEmptyChatStringSchema,
  chatMessageId: nonEmptyChatStringSchema,
  createdAt: Schema.Date,
  id: nonEmptyChatStringSchema,
  label: nullableChatStringSchema,
  metadata: Schema.NullOr(chatJsonObjectSchema),
  organizationId: nonEmptyChatStringSchema,
  resourceId: nonEmptyChatStringSchema,
  resourceType: nonEmptyChatStringSchema,
  storageObjectId: nullableChatStringSchema,
  workspaceId: nullableChatStringSchema,
})

export type ChatMessageAttachmentRecord = typeof chatMessageAttachmentRecordSchema.Type

export const chatMessageCitationRecordSchema = Schema.Struct({
  chatId: nonEmptyChatStringSchema,
  chatMessageId: nonEmptyChatStringSchema,
  createdAt: Schema.Date,
  documentChunkId: nullableChatStringSchema,
  documentId: nullableChatStringSchema,
  documentSourceSpanId: nullableChatStringSchema,
  id: nonEmptyChatStringSchema,
  metadata: Schema.NullOr(chatJsonObjectSchema),
  organizationId: nonEmptyChatStringSchema,
  partIndex: Schema.NullOr(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  quoteHash: nullableChatStringSchema,
  resourceId: nonEmptyChatStringSchema,
  resourceType: nonEmptyChatStringSchema,
  workspaceId: nullableChatStringSchema,
})

export type ChatMessageCitationRecord = typeof chatMessageCitationRecordSchema.Type

export const chatStreamRecordSchema = Schema.Struct({
  agentRunId: nullableChatStringSchema,
  aiGenerationId: nullableChatStringSchema,
  canceledAt: nullableChatDateSchema,
  completedAt: nullableChatDateSchema,
  chatId: nonEmptyChatStringSchema,
  createdAt: Schema.Date,
  errorCode: nullableChatStringSchema,
  errorMessage: nullableChatStringSchema,
  failedAt: nullableChatDateSchema,
  id: nonEmptyChatStringSchema,
  organizationId: nonEmptyChatStringSchema,
  responseMessageId: nullableChatStringSchema,
  startedAt: nullableChatDateSchema,
  status: chatStreamStatusSchema,
  updatedAt: Schema.Date,
  workspaceId: nullableChatStringSchema,
})

export type ChatStreamRecord = typeof chatStreamRecordSchema.Type

export const chatTranscriptSchema = Schema.Struct({
  attachments: Schema.Array(chatMessageAttachmentRecordSchema),
  citations: Schema.Array(chatMessageCitationRecordSchema),
  chat: chatRecordSchema,
  messages: Schema.Array(chatMessageRecordSchema),
  participants: Schema.Array(chatParticipantRecordSchema),
})

export type ChatTranscript = typeof chatTranscriptSchema.Type

export const createChatInputSchema = Schema.Struct({
  actor: chatActorSchema,
  forkedFromChatId: Schema.optionalKey(nullableChatStringSchema),
  organizationId: nonEmptyChatStringSchema,
  origin: Schema.optionalKey(chatOriginSchema),
  ownerUserId: nonEmptyChatStringSchema,
  title: nonEmptyChatStringSchema,
  visibility: Schema.optionalKey(chatVisibilitySchema),
  workspaceId: Schema.optionalKey(nullableChatStringSchema),
})

export type CreateChatInput = typeof createChatInputSchema.Type

export const forkChatInputSchema = Schema.Struct({
  actor: chatActorSchema,
  organizationId: nonEmptyChatStringSchema,
  ownerUserId: nonEmptyChatStringSchema,
  sourceChatId: nonEmptyChatStringSchema,
  title: Schema.optionalKey(nonEmptyChatStringSchema),
  visibility: Schema.optionalKey(chatVisibilitySchema),
  workspaceId: Schema.optionalKey(nullableChatStringSchema),
})

export type ForkChatInput = typeof forkChatInputSchema.Type

export const listChatsInputSchema = Schema.Struct({
  organizationId: nonEmptyChatStringSchema,
  ownerUserId: Schema.optionalKey(nullableChatStringSchema),
  status: Schema.optionalKey(chatStatusSchema),
  visibility: Schema.optionalKey(chatVisibilitySchema),
  workspaceId: Schema.optionalKey(nullableChatStringSchema),
})

export type ListChatsInput = typeof listChatsInputSchema.Type

export const archiveChatInputSchema = Schema.Struct({
  actor: chatActorSchema,
  chatId: nonEmptyChatStringSchema,
  organizationId: nonEmptyChatStringSchema,
})

export type ArchiveChatInput = typeof archiveChatInputSchema.Type

export const addChatParticipantInputSchema = Schema.Struct({
  agentProfileId: Schema.optionalKey(nullableChatStringSchema),
  chatId: nonEmptyChatStringSchema,
  displayName: Schema.optionalKey(nullableChatStringSchema),
  organizationId: nonEmptyChatStringSchema,
  participantType: chatParticipantTypeSchema,
  userId: Schema.optionalKey(nullableChatStringSchema),
  workspaceId: Schema.optionalKey(nullableChatStringSchema),
})

export type AddChatParticipantInput = typeof addChatParticipantInputSchema.Type

export const postChatMessageInputSchema = Schema.Struct({
  actor: chatActorSchema,
  agentRunId: Schema.optionalKey(nullableChatStringSchema),
  aiGenerationId: Schema.optionalKey(nullableChatStringSchema),
  chatId: nonEmptyChatStringSchema,
  metadata: Schema.optionalKey(Schema.NullOr(chatJsonObjectSchema)),
  organizationId: nonEmptyChatStringSchema,
  parts: chatMessagePartsSchema,
  role: chatMessageRoleSchema,
  source: chatMessageSourceSchema,
  workspaceId: Schema.optionalKey(nullableChatStringSchema),
})

export type PostChatMessageInput = typeof postChatMessageInputSchema.Type

export const attachChatMessageResourceInputSchema = Schema.Struct({
  chatId: nonEmptyChatStringSchema,
  chatMessageId: nonEmptyChatStringSchema,
  label: Schema.optionalKey(nullableChatStringSchema),
  metadata: Schema.optionalKey(Schema.NullOr(chatJsonObjectSchema)),
  organizationId: nonEmptyChatStringSchema,
  resourceId: nonEmptyChatStringSchema,
  resourceType: nonEmptyChatStringSchema,
  storageObjectId: Schema.optionalKey(nullableChatStringSchema),
  workspaceId: Schema.optionalKey(nullableChatStringSchema),
})

export type AttachChatMessageResourceInput = typeof attachChatMessageResourceInputSchema.Type

export const recordChatMessageCitationInputSchema = Schema.Struct({
  chatId: nonEmptyChatStringSchema,
  chatMessageId: nonEmptyChatStringSchema,
  documentChunkId: Schema.optionalKey(nullableChatStringSchema),
  documentId: Schema.optionalKey(nullableChatStringSchema),
  documentSourceSpanId: Schema.optionalKey(nullableChatStringSchema),
  metadata: Schema.optionalKey(Schema.NullOr(chatJsonObjectSchema)),
  organizationId: nonEmptyChatStringSchema,
  partIndex: Schema.optionalKey(Schema.NullOr(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))),
  quoteHash: Schema.optionalKey(nullableChatStringSchema),
  resourceId: nonEmptyChatStringSchema,
  resourceType: nonEmptyChatStringSchema,
  workspaceId: Schema.optionalKey(nullableChatStringSchema),
})

export type RecordChatMessageCitationInput = typeof recordChatMessageCitationInputSchema.Type

export const startChatStreamInputSchema = Schema.Struct({
  agentRunId: Schema.optionalKey(nullableChatStringSchema),
  aiGenerationId: Schema.optionalKey(nullableChatStringSchema),
  chatId: nonEmptyChatStringSchema,
  organizationId: nonEmptyChatStringSchema,
  workspaceId: Schema.optionalKey(nullableChatStringSchema),
})

export type StartChatStreamInput = typeof startChatStreamInputSchema.Type

export const completeChatStreamInputSchema = Schema.Struct({
  chatId: nonEmptyChatStringSchema,
  organizationId: nonEmptyChatStringSchema,
  responseMessageId: nonEmptyChatStringSchema,
  streamId: nonEmptyChatStringSchema,
})

export type CompleteChatStreamInput = typeof completeChatStreamInputSchema.Type

export const failChatStreamInputSchema = Schema.Struct({
  chatId: nonEmptyChatStringSchema,
  errorCode: Schema.optionalKey(nullableChatStringSchema),
  errorMessage: nonEmptyChatStringSchema,
  organizationId: nonEmptyChatStringSchema,
  streamId: nonEmptyChatStringSchema,
})

export type FailChatStreamInput = typeof failChatStreamInputSchema.Type

export const cancelChatStreamInputSchema = Schema.Struct({
  chatId: nonEmptyChatStringSchema,
  organizationId: nonEmptyChatStringSchema,
  streamId: nonEmptyChatStringSchema,
})

export type CancelChatStreamInput = typeof cancelChatStreamInputSchema.Type

export function createChatId(): string {
  return `${chatIdPrefix}${crypto.randomUUID()}`
}

export function createChatMessageId(): string {
  return `${chatMessageIdPrefix}${crypto.randomUUID()}`
}

export function createChatParticipantId(): string {
  return `${chatParticipantIdPrefix}${crypto.randomUUID()}`
}

export function createChatAttachmentId(): string {
  return `${chatAttachmentIdPrefix}${crypto.randomUUID()}`
}

export function createChatCitationId(): string {
  return `${chatCitationIdPrefix}${crypto.randomUUID()}`
}

export function createChatStreamId(): string {
  return `${chatStreamIdPrefix}${crypto.randomUUID()}`
}
