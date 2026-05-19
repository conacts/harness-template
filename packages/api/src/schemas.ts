import { z } from "@hono/zod-openapi"

import { apiErrorCodes } from "./errors.js"

export const apiErrorCodeSchema = z.enum(apiErrorCodes).openapi("ApiErrorCode")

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
    code: apiErrorCodeSchema.openapi({
      example: "NOT_FOUND",
    }),
    details: z.array(validationIssueSchema).optional(),
    error: z.string().openapi({
      example: "Not found",
    }),
  })
  .openapi("ErrorResponse")
