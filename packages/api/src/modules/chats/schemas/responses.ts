import { z } from "@hono/zod-openapi"
import {
  chatMessageRoles,
  chatMessageSources,
  chatOrigins,
  chatParticipantTypes,
  chatStatuses,
  chatStreamStatuses,
  chatVisibilities,
} from "@repo/chat"

import { chatActorResponseSchema, chatJsonObjectSchema, chatMessagePartSchema } from "./shared.js"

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

export type ChatAttachmentResponse = z.infer<typeof chatAttachmentResponseSchema>
export type ChatCitationResponse = z.infer<typeof chatCitationResponseSchema>
export type ChatListResponse = z.infer<typeof chatListResponseSchema>
export type ChatMessageListResponse = z.infer<typeof chatMessageListResponseSchema>
export type ChatMessageResponse = z.infer<typeof chatMessageResponseSchema>
export type ChatParticipantResponse = z.infer<typeof chatParticipantResponseSchema>
export type ChatResponse = z.infer<typeof chatResponseSchema>
export type ChatStreamResponse = z.infer<typeof chatStreamResponseSchema>
