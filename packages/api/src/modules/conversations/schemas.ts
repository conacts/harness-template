import { z } from "@hono/zod-openapi"
import {
  conversationActorTypes,
  conversationMessageRoles,
  conversationMessageSources,
  conversationOrigins,
  conversationParticipantTypes,
  conversationStatuses,
  conversationStreamStatuses,
  conversationVisibilities,
} from "@repo/chat"

const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

const conversationJsonValueSchema = z.unknown()
const conversationJsonObjectSchema = z.record(z.string(), conversationJsonValueSchema)

const conversationMessagePartSchema = z
  .object({
    type: nonBlankStringSchema.openapi({
      example: "text",
    }),
  })
  .catchall(conversationJsonValueSchema)

const conversationActorResponseSchema = z
  .object({
    id: z.string().nullable().openapi({
      example: "key_123",
    }),
    type: z.enum(conversationActorTypes).openapi({
      example: "api_key",
    }),
  })
  .openapi("ConversationActor")

export const conversationResponseSchema = z
  .object({
    archivedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    createdByActor: conversationActorResponseSchema,
    forkedFromConversationId: z.string().nullable().openapi({
      example: null,
    }),
    id: z.string().openapi({
      example: "conv_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    origin: z.enum(conversationOrigins).openapi({
      example: "user",
    }),
    ownerUserId: z.string().openapi({
      example: "user_123",
    }),
    status: z.enum(conversationStatuses).openapi({
      example: "active",
    }),
    title: z.string().openapi({
      example: "Questionnaire intake",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    visibility: z.enum(conversationVisibilities).openapi({
      example: "private",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("Conversation")

export const conversationMessageResponseSchema = z
  .object({
    agentRunId: z.string().nullable().openapi({
      example: null,
    }),
    aiGenerationId: z.string().nullable().openapi({
      example: "aigen_123",
    }),
    conversationId: z.string().openapi({
      example: "conv_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    createdByActor: conversationActorResponseSchema,
    id: z.string().openapi({
      example: "convmsg_123",
    }),
    metadata: conversationJsonObjectSchema.nullable().openapi({
      example: {
        channel: "api",
      },
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    parts: z
      .array(conversationMessagePartSchema)
      .min(1)
      .openapi({
        example: [
          {
            text: "Summarize this document.",
            type: "text",
          },
        ],
      }),
    role: z.enum(conversationMessageRoles).openapi({
      example: "user",
    }),
    source: z.enum(conversationMessageSources).openapi({
      example: "human",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("ConversationMessage")

export const conversationCitationResponseSchema = z
  .object({
    conversationId: z.string().openapi({
      example: "conv_123",
    }),
    conversationMessageId: z.string().openapi({
      example: "convmsg_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    documentChunkId: z.string().nullable().openapi({
      example: "docchunk_123",
    }),
    documentId: z.string().nullable().openapi({
      example: "doc_123",
    }),
    documentSourceSpanId: z.string().nullable().openapi({
      example: "docspan_123",
    }),
    id: z.string().openapi({
      example: "convcite_123",
    }),
    metadata: conversationJsonObjectSchema.nullable().openapi({
      example: {
        confidence: "high",
      },
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    partIndex: z.number().int().nonnegative().nullable().openapi({
      example: 0,
    }),
    quoteHash: z.string().nullable().openapi({
      example: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    }),
    resourceId: z.string().openapi({
      example: "docchunk_123",
    }),
    resourceType: z.string().openapi({
      example: "document_chunk",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("ConversationCitation")

export const conversationParticipantResponseSchema = z
  .object({
    agentProfileId: z.string().nullable().openapi({
      example: "agent_profile_123",
    }),
    conversationId: z.string().openapi({
      example: "conv_123",
    }),
    displayName: z.string().nullable().openapi({
      example: "Review assistant",
    }),
    id: z.string().openapi({
      example: "convpart_123",
    }),
    joinedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    leftAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    participantType: z.enum(conversationParticipantTypes).openapi({
      example: "user",
    }),
    userId: z.string().nullable().openapi({
      example: "user_123",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("ConversationParticipant")

export const conversationAttachmentResponseSchema = z
  .object({
    conversationId: z.string().openapi({
      example: "conv_123",
    }),
    conversationMessageId: z.string().openapi({
      example: "convmsg_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    id: z.string().openapi({
      example: "convatt_123",
    }),
    label: z.string().nullable().openapi({
      example: "Policy",
    }),
    metadata: conversationJsonObjectSchema.nullable().openapi({
      example: {
        source: "upload",
      },
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    resourceId: z.string().openapi({
      example: "doc_123",
    }),
    resourceType: z.string().openapi({
      example: "document",
    }),
    storageObjectId: z.string().nullable().openapi({
      example: "stobj_123",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("ConversationAttachment")

export const conversationStreamResponseSchema = z
  .object({
    agentRunId: z.string().nullable().openapi({
      example: "agent_run_123",
    }),
    aiGenerationId: z.string().nullable().openapi({
      example: "aigen_123",
    }),
    canceledAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    completedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    conversationId: z.string().openapi({
      example: "conv_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    errorCode: z.string().nullable().openapi({
      example: null,
    }),
    errorMessage: z.string().nullable().openapi({
      example: null,
    }),
    failedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    id: z.string().openapi({
      example: "convstream_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    responseMessageId: z.string().nullable().openapi({
      example: "convmsg_123",
    }),
    startedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    status: z.enum(conversationStreamStatuses).openapi({
      example: "streaming",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("ConversationStream")

export const createConversationRequestSchema = z
  .object({
    forkedFromConversationId: nonBlankStringSchema.nullable().optional().openapi({
      example: null,
    }),
    origin: z.enum(conversationOrigins).optional().openapi({
      example: "user",
    }),
    ownerUserId: nonBlankStringSchema.openapi({
      example: "user_123",
    }),
    title: nonBlankStringSchema.openapi({
      example: "Questionnaire intake",
    }),
    visibility: z.enum(conversationVisibilities).optional().openapi({
      example: "private",
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("CreateConversationRequest")

export const postConversationMessageRequestSchema = z
  .object({
    agentRunId: nonBlankStringSchema.nullable().optional().openapi({
      example: null,
    }),
    aiGenerationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "aigen_123",
    }),
    metadata: conversationJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          channel: "api",
        },
      }),
    parts: z
      .array(conversationMessagePartSchema)
      .min(1)
      .openapi({
        example: [
          {
            text: "Summarize this document.",
            type: "text",
          },
        ],
      }),
    role: z.enum(conversationMessageRoles).openapi({
      example: "user",
    }),
    source: z.enum(conversationMessageSources).openapi({
      example: "human",
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("PostConversationMessageRequest")

export const recordConversationCitationRequestSchema = z
  .object({
    conversationMessageId: nonBlankStringSchema.openapi({
      example: "convmsg_123",
    }),
    documentChunkId: nonBlankStringSchema.nullable().optional().openapi({
      example: "docchunk_123",
    }),
    documentId: nonBlankStringSchema.nullable().optional().openapi({
      example: "doc_123",
    }),
    documentSourceSpanId: nonBlankStringSchema.nullable().optional().openapi({
      example: "docspan_123",
    }),
    metadata: conversationJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          confidence: "high",
        },
      }),
    partIndex: z.number().int().nonnegative().nullable().optional().openapi({
      example: 0,
    }),
    quoteHash: nonBlankStringSchema.nullable().optional().openapi({
      example: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    }),
    resourceId: nonBlankStringSchema.openapi({
      example: "docchunk_123",
    }),
    resourceType: nonBlankStringSchema.openapi({
      example: "document_chunk",
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("RecordConversationCitationRequest")

export const addConversationParticipantRequestSchema = z
  .object({
    agentProfileId: nonBlankStringSchema.nullable().optional().openapi({
      example: "agent_profile_123",
    }),
    displayName: nonBlankStringSchema.nullable().optional().openapi({
      example: "Review assistant",
    }),
    participantType: z.enum(conversationParticipantTypes).openapi({
      example: "user",
    }),
    userId: nonBlankStringSchema.nullable().optional().openapi({
      example: "user_123",
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("AddConversationParticipantRequest")

export const attachConversationResourceRequestSchema = z
  .object({
    conversationMessageId: nonBlankStringSchema.openapi({
      example: "convmsg_123",
    }),
    label: nonBlankStringSchema.nullable().optional().openapi({
      example: "Policy",
    }),
    metadata: conversationJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          source: "upload",
        },
      }),
    resourceId: nonBlankStringSchema.openapi({
      example: "doc_123",
    }),
    resourceType: nonBlankStringSchema.openapi({
      example: "document",
    }),
    storageObjectId: nonBlankStringSchema.nullable().optional().openapi({
      example: "stobj_123",
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("AttachConversationResourceRequest")

export const startConversationStreamRequestSchema = z
  .object({
    agentRunId: nonBlankStringSchema.nullable().optional().openapi({
      example: "agent_run_123",
    }),
    aiGenerationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "aigen_123",
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("StartConversationStreamRequest")

export const completeConversationStreamRequestSchema = z
  .object({
    responseMessageId: nonBlankStringSchema.openapi({
      example: "convmsg_123",
    }),
  })
  .openapi("CompleteConversationStreamRequest")

export const failConversationStreamRequestSchema = z
  .object({
    errorCode: nonBlankStringSchema.nullable().optional().openapi({
      example: "provider_error",
    }),
    errorMessage: nonBlankStringSchema.openapi({
      example: "Provider failed.",
    }),
  })
  .openapi("FailConversationStreamRequest")

export const conversationParamsSchema = z.object({
  conversationId: nonBlankStringSchema.openapi({
    example: "conv_123",
    param: {
      in: "path",
      name: "conversationId",
    },
  }),
})

export const conversationStreamParamsSchema = conversationParamsSchema.extend({
  streamId: nonBlankStringSchema.openapi({
    example: "convstream_123",
    param: {
      in: "path",
      name: "streamId",
    },
  }),
})

export const conversationListQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .positive()
    .max(500)
    .optional()
    .openapi({
      example: 100,
      param: {
        in: "query",
        name: "limit",
      },
    }),
  ownerUserId: nonBlankStringSchema.optional().openapi({
    example: "user_123",
    param: {
      in: "query",
      name: "ownerUserId",
    },
  }),
  status: z
    .enum(conversationStatuses)
    .optional()
    .openapi({
      example: "active",
      param: {
        in: "query",
        name: "status",
      },
    }),
  visibility: z
    .enum(conversationVisibilities)
    .optional()
    .openapi({
      example: "private",
      param: {
        in: "query",
        name: "visibility",
      },
    }),
  workspaceId: nonBlankStringSchema.optional().openapi({
    example: "workspace_123",
    param: {
      in: "query",
      name: "workspaceId",
    },
  }),
})

export const conversationListResponseSchema = z
  .object({
    conversations: z.array(conversationResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("ConversationListResponse")

export const conversationMessageListResponseSchema = z
  .object({
    messages: z.array(conversationMessageResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("ConversationMessageListResponse")

export type AddConversationParticipantRequest = z.infer<
  typeof addConversationParticipantRequestSchema
>
export type AttachConversationResourceRequest = z.infer<
  typeof attachConversationResourceRequestSchema
>
export type CompleteConversationStreamRequest = z.infer<
  typeof completeConversationStreamRequestSchema
>
export type ConversationAttachmentResponse = z.infer<typeof conversationAttachmentResponseSchema>
export type ConversationCitationResponse = z.infer<typeof conversationCitationResponseSchema>
export type ConversationListQuery = z.infer<typeof conversationListQuerySchema>
export type ConversationListResponse = z.infer<typeof conversationListResponseSchema>
export type ConversationMessageListResponse = z.infer<typeof conversationMessageListResponseSchema>
export type ConversationMessageResponse = z.infer<typeof conversationMessageResponseSchema>
export type ConversationParticipantResponse = z.infer<typeof conversationParticipantResponseSchema>
export type ConversationResponse = z.infer<typeof conversationResponseSchema>
export type ConversationStreamResponse = z.infer<typeof conversationStreamResponseSchema>
export type CreateConversationRequest = z.infer<typeof createConversationRequestSchema>
export type FailConversationStreamRequest = z.infer<typeof failConversationStreamRequestSchema>
export type PostConversationMessageRequest = z.infer<typeof postConversationMessageRequestSchema>
export type RecordConversationCitationRequest = z.infer<
  typeof recordConversationCitationRequestSchema
>
export type StartConversationStreamRequest = z.infer<typeof startConversationStreamRequestSchema>
