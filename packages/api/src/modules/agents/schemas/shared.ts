import { z } from "@hono/zod-openapi"
import { agentActorTypes } from "@repo/agents"

export const resolvedApprovalStatuses = ["approved", "denied", "expired", "canceled"] as const

export const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

export const agentJsonValueSchema = z.unknown()
export const agentJsonObjectSchema = z.record(z.string(), agentJsonValueSchema)
export const nullableDateTimeStringSchema = z.iso.datetime().nullable()

export const agentActorResponseSchema = z
  .object({
    id: z.string().nullable().openapi({
      example: "key_123",
    }),
    type: z.enum(agentActorTypes).openapi({
      example: "api_key",
    }),
  })
  .openapi("AgentActor")
