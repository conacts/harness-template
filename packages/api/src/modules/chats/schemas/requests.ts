import { z } from "@hono/zod-openapi"
import {
  chatMessageRoles,
  chatMessageSources,
  chatOrigins,
  chatParticipantTypes,
  chatStatuses,
  chatVisibilities,
} from "@repo/chat"

import { chatJsonObjectSchema, chatMessagePartSchema, nonBlankStringSchema } from "./shared.js"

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
      description:
        "Visibility for the created chat. Organization-scoped API-key calls default to organization visibility when omitted.",
      example: "organization",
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

export type AddChatParticipantRequest = z.infer<typeof addChatParticipantRequestSchema>
export type AttachChatResourceRequest = z.infer<typeof attachChatResourceRequestSchema>
export type ChatListQuery = z.infer<typeof chatListQuerySchema>
export type CompleteChatStreamRequest = z.infer<typeof completeChatStreamRequestSchema>
export type CreateChatRequest = z.infer<typeof createChatRequestSchema>
export type FailChatStreamRequest = z.infer<typeof failChatStreamRequestSchema>
export type PostChatMessageRequest = z.infer<typeof postChatMessageRequestSchema>
export type RecordChatCitationRequest = z.infer<typeof recordChatCitationRequestSchema>
export type StartChatStreamRequest = z.infer<typeof startChatStreamRequestSchema>
