import { z } from "@hono/zod-openapi"

export const cronJobResponseSchema = z
  .object({
    job: z.literal("organization-digest").openapi({
      example: "organization-digest",
    }),
    ok: z.literal(true).openapi({
      example: true,
    }),
    status: z.literal("accepted").openapi({
      example: "accepted",
    }),
  })
  .openapi("CronJobResponse")

export type CronJobResponse = z.infer<typeof cronJobResponseSchema>
