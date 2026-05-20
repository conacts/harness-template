import { z } from "@hono/zod-openapi"

export const cronJobResponseSchema = z
  .object({
    job: z.literal("organization-digest").openapi({
      example: "organization-digest",
    }),
    ok: z.literal(true).openapi({
      example: true,
    }),
    status: z.literal("started").openapi({
      example: "started",
    }),
    workflowRunId: z.string().optional().openapi({
      example: "run_123",
    }),
  })
  .openapi("CronJobResponse")

export type CronJobResponse = z.infer<typeof cronJobResponseSchema>
