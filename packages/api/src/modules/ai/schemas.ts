import { z } from "@hono/zod-openapi"
import { aiOperationKinds, aiOperationModes, aiOperationStatuses } from "@repo/ai"

const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

export const aiGenerationResponseSchema = z
  .object({
    completedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    id: z.string().openapi({
      example: "aigen_123",
    }),
    inputHash: z.string().nullable().openapi({
      example: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    }),
    inputTokens: z.number().int().nonnegative().nullable().openapi({
      example: 12,
    }),
    latencyMs: z.number().int().nonnegative().nullable().openapi({
      example: 128,
    }),
    mode: z.enum(aiOperationModes).openapi({
      example: "fake",
    }),
    model: z.string().openapi({
      example: "fake-model",
    }),
    modelProfile: z.string().openapi({
      example: "default",
    }),
    operationKind: z.enum(aiOperationKinds).openapi({
      example: "generate_text",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    outputHash: z.string().nullable().openapi({
      example: "018944b200e48d3acd1a5fb0f9e0a0ff1d8641579c636e84839fc78f30ce2c2e",
    }),
    outputTokens: z.number().int().nonnegative().nullable().openapi({
      example: 8,
    }),
    provider: z.string().openapi({
      example: "fake",
    }),
    startedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    status: z.enum(aiOperationStatuses).openapi({
      example: "completed",
    }),
    totalTokens: z.number().int().nonnegative().nullable().openapi({
      example: 20,
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("AiGeneration")

export const generateAiTextRequestSchema = z
  .object({
    correlationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "corr_123",
    }),
    modelProfile: nonBlankStringSchema.optional().openapi({
      example: "default",
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    prompt: nonBlankStringSchema.openapi({
      example: "Summarize this evidence packet in one sentence.",
    }),
    requestId: nonBlankStringSchema.nullable().optional().openapi({
      example: "req_123",
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("GenerateAiTextRequest")

export const generateAiTextResponseSchema = z
  .object({
    generation: aiGenerationResponseSchema,
    text: z.string().openapi({
      example: "Generated response text.",
    }),
  })
  .openapi("GenerateAiTextResponse")

export type AiGenerationResponse = z.infer<typeof aiGenerationResponseSchema>
export type GenerateAiTextRequest = z.infer<typeof generateAiTextRequestSchema>
export type GenerateAiTextResponse = z.infer<typeof generateAiTextResponseSchema>
