import { z } from "@hono/zod-openapi"
import { organizationDigestCronJob, workspaceOutboxDrainCronJob } from "@repo/cron"

const organizationDigestCronJobResponseSchema = z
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
  .openapi("OrganizationDigestCronJobResponse")

export const workspaceOutboxDrainCronJobResponseSchema = z
  .object({
    alreadyDelivered: z.number().int().nonnegative().openapi({
      example: 0,
    }),
    delivered: z.number().int().nonnegative().openapi({
      example: 2,
    }),
    job: z.literal(workspaceOutboxDrainCronJob.id).openapi({
      example: workspaceOutboxDrainCronJob.id,
    }),
    ok: z.literal(true).openapi({
      example: true,
    }),
    retryable: z.number().int().nonnegative().openapi({
      example: 1,
    }),
    status: z.literal("drained").openapi({
      example: "drained",
    }),
    total: z.number().int().nonnegative().openapi({
      example: 3,
    }),
  })
  .openapi("WorkspaceOutboxDrainCronJobResponse")

export const cronJobResponseSchema = z
  .discriminatedUnion("job", [
    organizationDigestCronJobResponseSchema,
    workspaceOutboxDrainCronJobResponseSchema,
  ])
  .openapi("CronJobResponse")

export type CronJobResponse = z.infer<typeof cronJobResponseSchema>
export type OrganizationDigestCronJobResponse = z.infer<
  typeof organizationDigestCronJobResponseSchema
>
export type WorkspaceOutboxDrainCronJobResponse = z.infer<
  typeof workspaceOutboxDrainCronJobResponseSchema
>
