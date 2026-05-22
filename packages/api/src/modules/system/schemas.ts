import { z } from "@hono/zod-openapi"

export const healthResponseSchema = z
  .object({
    ok: z.literal(true).openapi({
      example: true,
    }),
    service: z.literal("api").openapi({
      example: "api",
    }),
  })
  .openapi("HealthResponse")

export const readinessDependencySchema = z
  .object({
    error: z.string().optional().openapi({
      example: "Database dependency is unavailable.",
    }),
    ok: z.boolean().openapi({
      example: true,
    }),
  })
  .openapi("ReadinessDependency")

export const readinessResponseSchema = z
  .object({
    database: readinessDependencySchema,
    ok: z.boolean().openapi({
      example: true,
    }),
  })
  .openapi("ReadinessResponse")

export type ReadinessCheck = z.infer<typeof readinessDependencySchema>
export type HealthResponse = z.infer<typeof healthResponseSchema>
export type ReadinessResponse = z.infer<typeof readinessResponseSchema>
