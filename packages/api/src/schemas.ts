import { z } from "@hono/zod-openapi"

export const validationIssueSchema = z
  .object({
    message: z.string().openapi({
      example: "Expected a valid email address.",
    }),
    path: z.array(z.union([z.string(), z.number()])).openapi({
      example: ["email"],
    }),
  })
  .openapi("ValidationIssue")

export const errorResponseSchema = z
  .object({
    details: z.array(validationIssueSchema).optional(),
    error: z.string().openapi({
      example: "Not found",
    }),
  })
  .openapi("ErrorResponse")
