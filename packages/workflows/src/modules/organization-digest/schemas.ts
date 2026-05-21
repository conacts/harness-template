import { z } from "zod"

export const organizationDigestWorkflowName = "organization-digest"

export const organizationDigestWorkflowTriggerSchema = z.enum(["cron", "manual"])

export const organizationDigestWorkflowInputSchema = z.object({
  requestedAt: z.iso.datetime(),
  trigger: organizationDigestWorkflowTriggerSchema,
})

export const organizationDigestWorkflowResultSchema = z.object({
  digestId: z.string().min(1).nullable(),
  organizationsScanned: z.number().int().nonnegative(),
  status: z.literal("completed"),
})

export const organizationDigestWorkflowRunSchema = z.object({
  runId: z.string().min(1),
})

export type OrganizationDigestWorkflowTrigger = z.infer<
  typeof organizationDigestWorkflowTriggerSchema
>

export type OrganizationDigestWorkflowInput = z.infer<typeof organizationDigestWorkflowInputSchema>

export type OrganizationDigestWorkflowResult = z.infer<
  typeof organizationDigestWorkflowResultSchema
>

export type OrganizationDigestWorkflowRun = z.infer<typeof organizationDigestWorkflowRunSchema>
