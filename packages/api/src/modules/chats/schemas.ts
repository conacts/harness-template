import { z } from "@hono/zod-openapi"
import {
  chatActorTypes,
  chatMessageRoles,
  chatMessageSources,
  chatOrigins,
  chatParticipantTypes,
  chatStatuses,
  chatStreamStatuses,
  chatVisibilities,
} from "@repo/chat"

const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

const chatJsonValueSchema = z.unknown()
const chatJsonObjectSchema = z.record(z.string(), chatJsonValueSchema)

const chatMessagePartSchema = z
  .object({
    type: nonBlankStringSchema.openapi({
      example: "text",
    }),
  })
  .catchall(chatJsonValueSchema)

const chatActorResponseSchema = z
  .object({
    id: z.string().nullable().openapi({
      example: "key_123",
    }),
    type: z.enum(chatActorTypes).openapi({
      example: "api_key",
    }),
  })
  .openapi("ChatActor")

export const chatResponseSchema = z
  .object({
    archivedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    createdByActor: chatActorResponseSchema,
    forkedFromChatId: z.string().nullable().openapi({
      example: null,
    }),
    id: z.string().openapi({
      example: "chat_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    origin: z.enum(chatOrigins).openapi({
      example: "user",
    }),
    ownerUserId: z.string().openapi({
      example: "user_123",
    }),
    status: z.enum(chatStatuses).openapi({
      example: "active",
    }),
    title: z.string().openapi({
      example: "Questionnaire intake",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    visibility: z.enum(chatVisibilities).openapi({
      example: "private",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("Chat")

export const chatMessageResponseSchema = z
  .object({
    agentRunId: z.string().nullable().openapi({
      example: null,
    }),
    aiGenerationId: z.string().nullable().openapi({
      example: "aigen_123",
    }),
    chatId: z.string().openapi({
      example: "chat_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    createdByActor: chatActorResponseSchema,
    id: z.string().openapi({
      example: "chatmsg_123",
    }),
    metadata: chatJsonObjectSchema.nullable().openapi({
      example: {
        channel: "api",
      },
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    parts: z
      .array(chatMessagePartSchema)
      .min(1)
      .openapi({
        example: [
          {
            text: "Summarize this document.",
            type: "text",
          },
        ],
      }),
    role: z.enum(chatMessageRoles).openapi({
      example: "user",
    }),
    source: z.enum(chatMessageSources).openapi({
      example: "human",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("ChatMessage")

export const chatCitationResponseSchema = z
  .object({
    chatId: z.string().openapi({
      example: "chat_123",
    }),
    chatMessageId: z.string().openapi({
      example: "chatmsg_123",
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
      example: "chatcite_123",
    }),
    metadata: chatJsonObjectSchema.nullable().openapi({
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
  .openapi("ChatCitation")

export const chatParticipantResponseSchema = z
  .object({
    agentProfileId: z.string().nullable().openapi({
      example: "agent_profile_123",
    }),
    chatId: z.string().openapi({
      example: "chat_123",
    }),
    displayName: z.string().nullable().openapi({
      example: "Review assistant",
    }),
    id: z.string().openapi({
      example: "chatpart_123",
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
    participantType: z.enum(chatParticipantTypes).openapi({
      example: "user",
    }),
    userId: z.string().nullable().openapi({
      example: "user_123",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("ChatParticipant")

export const chatAttachmentResponseSchema = z
  .object({
    chatId: z.string().openapi({
      example: "chat_123",
    }),
    chatMessageId: z.string().openapi({
      example: "chatmsg_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    id: z.string().openapi({
      example: "chatatt_123",
    }),
    label: z.string().nullable().openapi({
      example: "Policy",
    }),
    metadata: chatJsonObjectSchema.nullable().openapi({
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
  .openapi("ChatAttachment")

export const chatStreamResponseSchema = z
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
    chatId: z.string().openapi({
      example: "chat_123",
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
      example: "chatstream_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    responseMessageId: z.string().nullable().openapi({
      example: "chatmsg_123",
    }),
    startedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    status: z.enum(chatStreamStatuses).openapi({
      example: "streaming",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("ChatStream")

export const createChatRequestSchema = z
  .object({
    forkedFromChatId: nonBlankStringSchema.nullable().optional().openapi({
      example: null,
    }),
    origin: z.enum(chatOrigins).optional().openapi({
      example: "user",
    }),
    ownerUserId: nonBlankStringSchema.openapi({
      example: "user_123",
    }),
    title: nonBlankStringSchema.openapi({
      example: "Questionnaire intake",
    }),
    visibility: z.enum(chatVisibilities).optional().openapi({
      example: "private",
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("CreateChatRequest")

export const postChatMessageRequestSchema = z
  .object({
    agentRunId: nonBlankStringSchema.nullable().optional().openapi({
      example: null,
    }),
    aiGenerationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "aigen_123",
    }),
    metadata: chatJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          channel: "api",
        },
      }),
    parts: z
      .array(chatMessagePartSchema)
      .min(1)
      .openapi({
        example: [
          {
            text: "Summarize this document.",
            type: "text",
          },
        ],
      }),
    role: z.enum(chatMessageRoles).openapi({
      example: "user",
    }),
    source: z.enum(chatMessageSources).openapi({
      example: "human",
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("PostChatMessageRequest")

export const recordChatCitationRequestSchema = z
  .object({
    chatMessageId: nonBlankStringSchema.openapi({
      example: "chatmsg_123",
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
    metadata: chatJsonObjectSchema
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
  .openapi("RecordChatCitationRequest")

export const addChatParticipantRequestSchema = z
  .object({
    agentProfileId: nonBlankStringSchema.nullable().optional().openapi({
      example: "agent_profile_123",
    }),
    displayName: nonBlankStringSchema.nullable().optional().openapi({
      example: "Review assistant",
    }),
    participantType: z.enum(chatParticipantTypes).openapi({
      example: "user",
    }),
    userId: nonBlankStringSchema.nullable().optional().openapi({
      example: "user_123",
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("AddChatParticipantRequest")

export const attachChatResourceRequestSchema = z
  .object({
    chatMessageId: nonBlankStringSchema.openapi({
      example: "chatmsg_123",
    }),
    label: nonBlankStringSchema.nullable().optional().openapi({
      example: "Policy",
    }),
    metadata: chatJsonObjectSchema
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
  .openapi("AttachChatResourceRequest")

export const startChatStreamRequestSchema = z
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
  .openapi("StartChatStreamRequest")

export const completeChatStreamRequestSchema = z
  .object({
    responseMessageId: nonBlankStringSchema.openapi({
      example: "chatmsg_123",
    }),
  })
  .openapi("CompleteChatStreamRequest")

export const failChatStreamRequestSchema = z
  .object({
    errorCode: nonBlankStringSchema.nullable().optional().openapi({
      example: "provider_error",
    }),
    errorMessage: nonBlankStringSchema.openapi({
      example: "Provider failed.",
    }),
  })
  .openapi("FailChatStreamRequest")

export const chatParamsSchema = z.object({
  chatId: nonBlankStringSchema.openapi({
    example: "chat_123",
    param: {
      in: "path",
      name: "chatId",
    },
  }),
})

export const chatStreamParamsSchema = chatParamsSchema.extend({
  streamId: nonBlankStringSchema.openapi({
    example: "chatstream_123",
    param: {
      in: "path",
      name: "streamId",
    },
  }),
})

export const chatListQuerySchema = z.object({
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
    .enum(chatStatuses)
    .optional()
    .openapi({
      example: "active",
      param: {
        in: "query",
        name: "status",
      },
    }),
  visibility: z
    .enum(chatVisibilities)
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

export const chatListResponseSchema = z
  .object({
    chats: z.array(chatResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("ChatListResponse")

export const chatMessageListResponseSchema = z
  .object({
    messages: z.array(chatMessageResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("ChatMessageListResponse")

export type AddChatParticipantRequest = z.infer<typeof addChatParticipantRequestSchema>
export type AttachChatResourceRequest = z.infer<typeof attachChatResourceRequestSchema>
export type CompleteChatStreamRequest = z.infer<typeof completeChatStreamRequestSchema>
export type ChatAttachmentResponse = z.infer<typeof chatAttachmentResponseSchema>
export type ChatCitationResponse = z.infer<typeof chatCitationResponseSchema>
export type ChatListQuery = z.infer<typeof chatListQuerySchema>
export type ChatListResponse = z.infer<typeof chatListResponseSchema>
export type ChatMessageListResponse = z.infer<typeof chatMessageListResponseSchema>
export type ChatMessageResponse = z.infer<typeof chatMessageResponseSchema>
export type ChatParticipantResponse = z.infer<typeof chatParticipantResponseSchema>
export type ChatResponse = z.infer<typeof chatResponseSchema>
export type ChatStreamResponse = z.infer<typeof chatStreamResponseSchema>
export type CreateChatRequest = z.infer<typeof createChatRequestSchema>
export type FailChatStreamRequest = z.infer<typeof failChatStreamRequestSchema>
export type PostChatMessageRequest = z.infer<typeof postChatMessageRequestSchema>
export type RecordChatCitationRequest = z.infer<typeof recordChatCitationRequestSchema>
export type StartChatStreamRequest = z.infer<typeof startChatStreamRequestSchema>
