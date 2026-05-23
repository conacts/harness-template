import { z } from "@hono/zod-openapi"

export const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

export const metadataSchema = z.record(z.string(), z.unknown()).openapi({
  example: {
    source: "journey",
  },
})

export const exportSourceResourceSchema = z
  .object({
    id: nonBlankStringSchema.openapi({
      example: "eclaim_123",
    }),
    type: nonBlankStringSchema.openapi({
      example: "evidence_claim",
    }),
  })
  .openapi("ExportSourceResource")
