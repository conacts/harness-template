import { z } from "@hono/zod-openapi"
import { organizationDigestCronJob } from "@repo/cron"

export const cronJobResponseSchema = z
  .object({
    job: z.literal(organizationDigestCronJob.id).openapi({
      example: organizationDigestCronJob.id,
    }),
    ok: z.literal(true).openapi({
      example: true,
    }),
    status: z.literal("started").openapi({
      example: "started",
    }),
    workflowRunId: z.string().min(1).openapi({
      example: "run_123",
    }),
  })
  .openapi("CronJobResponse")

export type CronJobResponse = z.infer<typeof cronJobResponseSchema>
