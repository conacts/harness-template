import { Schema } from "effect"

export const conversationIdPrefix = "conv_"
export const conversationMessageIdPrefix = "convmsg_"
export const conversationParticipantIdPrefix = "convpart_"
export const conversationAttachmentIdPrefix = "convatt_"
export const conversationCitationIdPrefix = "convcite_"
export const conversationStreamIdPrefix = "convstream_"

export const conversationResourceType = "conversation"
export const conversationMessageResourceType = "conversation_message"

export const conversationStatuses = ["active", "archived"] as const
export const conversationVisibilities = ["private", "organization"] as const
export const conversationOrigins = ["user", "agent", "workflow", "system"] as const
export const conversationActorTypes = ["user", "api_key", "agent", "system", "workflow"] as const
export const conversationParticipantTypes = ["user", "assistant", "agent", "system"] as const
export const conversationMessageRoles = ["user", "assistant", "system", "agent", "tool"] as const
export const conversationMessageSources = ["human", "ai", "agent", "system", "tool"] as const
export const conversationStreamStatuses = [
  "pending",
  "streaming",
  "completed",
  "failed",
  "canceled",
] as const

export type ConversationStatus = (typeof conversationStatuses)[number]
export type ConversationVisibility = (typeof conversationVisibilities)[number]
export type ConversationOrigin = (typeof conversationOrigins)[number]
export type ConversationActorType = (typeof conversationActorTypes)[number]
export type ConversationParticipantType = (typeof conversationParticipantTypes)[number]
export type ConversationParticipantRole = ConversationParticipantType
export type ConversationMessageRole = (typeof conversationMessageRoles)[number]
export type ConversationMessageSource = (typeof conversationMessageSources)[number]
export type ConversationStreamStatus = (typeof conversationStreamStatuses)[number]

export type ConversationJsonPrimitive = boolean | number | string | null

export type ConversationJsonValue =
  | ConversationJsonPrimitive
  | readonly ConversationJsonValue[]
  | ConversationJsonObject

export type ConversationJsonObject = {
  readonly [key: string]: ConversationJsonValue
}

export type ConversationMessagePart = {
  readonly type: string
  readonly [key: string]: ConversationJsonValue
}

export type ConversationMessageParts = readonly ConversationMessagePart[]

const nonEmptyConversationStringSchema = Schema.String.check(Schema.isNonEmpty())
const nullableConversationStringSchema = Schema.NullOr(nonEmptyConversationStringSchema)
const nullableConversationDateSchema = Schema.NullOr(Schema.Date)

export const conversationStatusSchema = Schema.Literals(conversationStatuses)
export const conversationVisibilitySchema = Schema.Literals(conversationVisibilities)
export const conversationOriginSchema = Schema.Literals(conversationOrigins)
export const conversationActorTypeSchema = Schema.Literals(conversationActorTypes)
export const conversationParticipantTypeSchema = Schema.Literals(conversationParticipantTypes)
export const conversationMessageRoleSchema = Schema.Literals(conversationMessageRoles)
export const conversationMessageSourceSchema = Schema.Literals(conversationMessageSources)
export const conversationStreamStatusSchema = Schema.Literals(conversationStreamStatuses)

export const conversationJsonPrimitiveSchema = Schema.Union([
  Schema.Boolean,
  Schema.Number,
  Schema.String,
  Schema.Null,
])

export const conversationJsonValueSchema: Schema.Codec<ConversationJsonValue> = Schema.suspend(
  (): Schema.Codec<ConversationJsonValue> =>
    Schema.Union([
      conversationJsonPrimitiveSchema,
      Schema.Array(conversationJsonValueSchema),
      Schema.Record(Schema.String, conversationJsonValueSchema),
    ])
)

export const conversationJsonObjectSchema = Schema.Record(
  Schema.String,
  conversationJsonValueSchema
)

export const conversationMessagePartSchema = Schema.StructWithRest(
  Schema.Struct({
    type: nonEmptyConversationStringSchema,
  }),
  [conversationJsonObjectSchema]
)

export const conversationMessagePartsSchema = Schema.Array(conversationMessagePartSchema).check(
  Schema.isNonEmpty()
)

export const conversationActorSchema = Schema.Struct({
  id: Schema.optionalKey(Schema.NullOr(nonEmptyConversationStringSchema)),
  type: conversationActorTypeSchema,
})

export type ConversationActor = typeof conversationActorSchema.Type

export const conversationContextSchema = Schema.Struct({
  actor: Schema.optionalKey(conversationActorSchema),
  correlationId: Schema.optionalKey(nullableConversationStringSchema),
  organizationId: nonEmptyConversationStringSchema,
  requestId: Schema.optionalKey(nullableConversationStringSchema),
  workspaceId: Schema.optionalKey(nullableConversationStringSchema),
})

export type ConversationContext = typeof conversationContextSchema.Type

export const conversationRecordSchema = Schema.Struct({
  archivedAt: nullableConversationDateSchema,
  createdAt: Schema.Date,
  createdByActor: conversationActorSchema,
  forkedFromConversationId: nullableConversationStringSchema,
  id: nonEmptyConversationStringSchema,
  organizationId: nonEmptyConversationStringSchema,
  origin: conversationOriginSchema,
  ownerUserId: nonEmptyConversationStringSchema,
  status: conversationStatusSchema,
  title: nonEmptyConversationStringSchema,
  updatedAt: Schema.Date,
  visibility: conversationVisibilitySchema,
  workspaceId: nullableConversationStringSchema,
})

export type ConversationRecord = typeof conversationRecordSchema.Type

export const conversationParticipantRecordSchema = Schema.Struct({
  agentProfileId: nullableConversationStringSchema,
  conversationId: nonEmptyConversationStringSchema,
  displayName: nullableConversationStringSchema,
  id: nonEmptyConversationStringSchema,
  joinedAt: Schema.Date,
  leftAt: nullableConversationDateSchema,
  organizationId: nonEmptyConversationStringSchema,
  participantType: conversationParticipantTypeSchema,
  userId: nullableConversationStringSchema,
  workspaceId: nullableConversationStringSchema,
})

export type ConversationParticipantRecord = typeof conversationParticipantRecordSchema.Type

export const conversationMessageRecordSchema = Schema.Struct({
  agentRunId: nullableConversationStringSchema,
  aiGenerationId: nullableConversationStringSchema,
  conversationId: nonEmptyConversationStringSchema,
  createdAt: Schema.Date,
  createdByActor: conversationActorSchema,
  id: nonEmptyConversationStringSchema,
  metadata: Schema.NullOr(conversationJsonObjectSchema),
  organizationId: nonEmptyConversationStringSchema,
  parts: conversationMessagePartsSchema,
  role: conversationMessageRoleSchema,
  source: conversationMessageSourceSchema,
  workspaceId: nullableConversationStringSchema,
})

export type ConversationMessageRecord = typeof conversationMessageRecordSchema.Type

export const conversationMessageAttachmentRecordSchema = Schema.Struct({
  conversationId: nonEmptyConversationStringSchema,
  conversationMessageId: nonEmptyConversationStringSchema,
  createdAt: Schema.Date,
  id: nonEmptyConversationStringSchema,
  label: nullableConversationStringSchema,
  metadata: Schema.NullOr(conversationJsonObjectSchema),
  organizationId: nonEmptyConversationStringSchema,
  resourceId: nonEmptyConversationStringSchema,
  resourceType: nonEmptyConversationStringSchema,
  storageObjectId: nullableConversationStringSchema,
  workspaceId: nullableConversationStringSchema,
})

export type ConversationMessageAttachmentRecord =
  typeof conversationMessageAttachmentRecordSchema.Type

export const conversationMessageCitationRecordSchema = Schema.Struct({
  conversationId: nonEmptyConversationStringSchema,
  conversationMessageId: nonEmptyConversationStringSchema,
  createdAt: Schema.Date,
  documentChunkId: nullableConversationStringSchema,
  documentId: nullableConversationStringSchema,
  documentSourceSpanId: nullableConversationStringSchema,
  id: nonEmptyConversationStringSchema,
  metadata: Schema.NullOr(conversationJsonObjectSchema),
  organizationId: nonEmptyConversationStringSchema,
  partIndex: Schema.NullOr(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  quoteHash: nullableConversationStringSchema,
  resourceId: nonEmptyConversationStringSchema,
  resourceType: nonEmptyConversationStringSchema,
  workspaceId: nullableConversationStringSchema,
})

export type ConversationMessageCitationRecord = typeof conversationMessageCitationRecordSchema.Type

export const conversationStreamRecordSchema = Schema.Struct({
  agentRunId: nullableConversationStringSchema,
  aiGenerationId: nullableConversationStringSchema,
  canceledAt: nullableConversationDateSchema,
  completedAt: nullableConversationDateSchema,
  conversationId: nonEmptyConversationStringSchema,
  createdAt: Schema.Date,
  errorCode: nullableConversationStringSchema,
  errorMessage: nullableConversationStringSchema,
  failedAt: nullableConversationDateSchema,
  id: nonEmptyConversationStringSchema,
  organizationId: nonEmptyConversationStringSchema,
  responseMessageId: nullableConversationStringSchema,
  startedAt: nullableConversationDateSchema,
  status: conversationStreamStatusSchema,
  updatedAt: Schema.Date,
  workspaceId: nullableConversationStringSchema,
})

export type ConversationStreamRecord = typeof conversationStreamRecordSchema.Type

export const conversationTranscriptSchema = Schema.Struct({
  attachments: Schema.Array(conversationMessageAttachmentRecordSchema),
  citations: Schema.Array(conversationMessageCitationRecordSchema),
  conversation: conversationRecordSchema,
  messages: Schema.Array(conversationMessageRecordSchema),
  participants: Schema.Array(conversationParticipantRecordSchema),
})

export type ConversationTranscript = typeof conversationTranscriptSchema.Type

export const createConversationInputSchema = Schema.Struct({
  actor: conversationActorSchema,
  forkedFromConversationId: Schema.optionalKey(nullableConversationStringSchema),
  organizationId: nonEmptyConversationStringSchema,
  origin: Schema.optionalKey(conversationOriginSchema),
  ownerUserId: nonEmptyConversationStringSchema,
  title: nonEmptyConversationStringSchema,
  visibility: Schema.optionalKey(conversationVisibilitySchema),
  workspaceId: Schema.optionalKey(nullableConversationStringSchema),
})

export type CreateConversationInput = typeof createConversationInputSchema.Type

export const forkConversationInputSchema = Schema.Struct({
  actor: conversationActorSchema,
  organizationId: nonEmptyConversationStringSchema,
  ownerUserId: nonEmptyConversationStringSchema,
  sourceConversationId: nonEmptyConversationStringSchema,
  title: Schema.optionalKey(nonEmptyConversationStringSchema),
  visibility: Schema.optionalKey(conversationVisibilitySchema),
  workspaceId: Schema.optionalKey(nullableConversationStringSchema),
})

export type ForkConversationInput = typeof forkConversationInputSchema.Type

export const listConversationsInputSchema = Schema.Struct({
  organizationId: nonEmptyConversationStringSchema,
  ownerUserId: Schema.optionalKey(nullableConversationStringSchema),
  status: Schema.optionalKey(conversationStatusSchema),
  visibility: Schema.optionalKey(conversationVisibilitySchema),
  workspaceId: Schema.optionalKey(nullableConversationStringSchema),
})

export type ListConversationsInput = typeof listConversationsInputSchema.Type

export const archiveConversationInputSchema = Schema.Struct({
  actor: conversationActorSchema,
  conversationId: nonEmptyConversationStringSchema,
  organizationId: nonEmptyConversationStringSchema,
})

export type ArchiveConversationInput = typeof archiveConversationInputSchema.Type

export const addConversationParticipantInputSchema = Schema.Struct({
  agentProfileId: Schema.optionalKey(nullableConversationStringSchema),
  conversationId: nonEmptyConversationStringSchema,
  displayName: Schema.optionalKey(nullableConversationStringSchema),
  organizationId: nonEmptyConversationStringSchema,
  participantType: conversationParticipantTypeSchema,
  userId: Schema.optionalKey(nullableConversationStringSchema),
  workspaceId: Schema.optionalKey(nullableConversationStringSchema),
})

export type AddConversationParticipantInput = typeof addConversationParticipantInputSchema.Type

export const postConversationMessageInputSchema = Schema.Struct({
  actor: conversationActorSchema,
  agentRunId: Schema.optionalKey(nullableConversationStringSchema),
  aiGenerationId: Schema.optionalKey(nullableConversationStringSchema),
  conversationId: nonEmptyConversationStringSchema,
  metadata: Schema.optionalKey(Schema.NullOr(conversationJsonObjectSchema)),
  organizationId: nonEmptyConversationStringSchema,
  parts: conversationMessagePartsSchema,
  role: conversationMessageRoleSchema,
  source: conversationMessageSourceSchema,
  workspaceId: Schema.optionalKey(nullableConversationStringSchema),
})

export type PostConversationMessageInput = typeof postConversationMessageInputSchema.Type

export const attachConversationMessageResourceInputSchema = Schema.Struct({
  conversationId: nonEmptyConversationStringSchema,
  conversationMessageId: nonEmptyConversationStringSchema,
  label: Schema.optionalKey(nullableConversationStringSchema),
  metadata: Schema.optionalKey(Schema.NullOr(conversationJsonObjectSchema)),
  organizationId: nonEmptyConversationStringSchema,
  resourceId: nonEmptyConversationStringSchema,
  resourceType: nonEmptyConversationStringSchema,
  storageObjectId: Schema.optionalKey(nullableConversationStringSchema),
  workspaceId: Schema.optionalKey(nullableConversationStringSchema),
})

export type AttachConversationMessageResourceInput =
  typeof attachConversationMessageResourceInputSchema.Type

export const recordConversationMessageCitationInputSchema = Schema.Struct({
  conversationId: nonEmptyConversationStringSchema,
  conversationMessageId: nonEmptyConversationStringSchema,
  documentChunkId: Schema.optionalKey(nullableConversationStringSchema),
  documentId: Schema.optionalKey(nullableConversationStringSchema),
  documentSourceSpanId: Schema.optionalKey(nullableConversationStringSchema),
  metadata: Schema.optionalKey(Schema.NullOr(conversationJsonObjectSchema)),
  organizationId: nonEmptyConversationStringSchema,
  partIndex: Schema.optionalKey(Schema.NullOr(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))),
  quoteHash: Schema.optionalKey(nullableConversationStringSchema),
  resourceId: nonEmptyConversationStringSchema,
  resourceType: nonEmptyConversationStringSchema,
  workspaceId: Schema.optionalKey(nullableConversationStringSchema),
})

export type RecordConversationMessageCitationInput =
  typeof recordConversationMessageCitationInputSchema.Type

export const startConversationStreamInputSchema = Schema.Struct({
  agentRunId: Schema.optionalKey(nullableConversationStringSchema),
  aiGenerationId: Schema.optionalKey(nullableConversationStringSchema),
  conversationId: nonEmptyConversationStringSchema,
  organizationId: nonEmptyConversationStringSchema,
  workspaceId: Schema.optionalKey(nullableConversationStringSchema),
})

export type StartConversationStreamInput = typeof startConversationStreamInputSchema.Type

export const completeConversationStreamInputSchema = Schema.Struct({
  conversationId: nonEmptyConversationStringSchema,
  organizationId: nonEmptyConversationStringSchema,
  responseMessageId: nonEmptyConversationStringSchema,
  streamId: nonEmptyConversationStringSchema,
})

export type CompleteConversationStreamInput = typeof completeConversationStreamInputSchema.Type

export const failConversationStreamInputSchema = Schema.Struct({
  conversationId: nonEmptyConversationStringSchema,
  errorCode: Schema.optionalKey(nullableConversationStringSchema),
  errorMessage: nonEmptyConversationStringSchema,
  organizationId: nonEmptyConversationStringSchema,
  streamId: nonEmptyConversationStringSchema,
})

export type FailConversationStreamInput = typeof failConversationStreamInputSchema.Type

export const cancelConversationStreamInputSchema = Schema.Struct({
  conversationId: nonEmptyConversationStringSchema,
  organizationId: nonEmptyConversationStringSchema,
  streamId: nonEmptyConversationStringSchema,
})

export type CancelConversationStreamInput = typeof cancelConversationStreamInputSchema.Type

export function createConversationId(): string {
  return `${conversationIdPrefix}${crypto.randomUUID()}`
}

export function createConversationMessageId(): string {
  return `${conversationMessageIdPrefix}${crypto.randomUUID()}`
}

export function createConversationParticipantId(): string {
  return `${conversationParticipantIdPrefix}${crypto.randomUUID()}`
}

export function createConversationAttachmentId(): string {
  return `${conversationAttachmentIdPrefix}${crypto.randomUUID()}`
}

export function createConversationCitationId(): string {
  return `${conversationCitationIdPrefix}${crypto.randomUUID()}`
}

export function createConversationStreamId(): string {
  return `${conversationStreamIdPrefix}${crypto.randomUUID()}`
}
