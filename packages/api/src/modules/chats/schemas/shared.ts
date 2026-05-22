import { z } from "@hono/zod-openapi"
import { chatActorTypes } from "@repo/chat"

export const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

export const chatJsonValueSchema = z.unknown()
export const chatJsonObjectSchema = z.record(z.string(), chatJsonValueSchema)

export const chatMessagePartSchema = z
  .object({
    type: nonBlankStringSchema.openapi({
      example: "text",
    }),
  })
  .catchall(chatJsonValueSchema)

export const chatActorResponseSchema = z
  .object({
    id: z.string().nullable().openapi({
      example: "key_123",
    }),
    type: z.enum(chatActorTypes).openapi({
      example: "api_key",
    }),
  })
  .openapi("ChatActor")
