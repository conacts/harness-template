import { Schema } from "effect"

import { workflowIsoDateTimeStringSchema, workflowRunIdSchema } from "../../schemas.js"

export const organizationDigestWorkflowName = "organization-digest"

export const organizationDigestWorkflowTriggerSchema = Schema.Literals(["cron", "manual"])

export const organizationDigestWorkflowInputSchema = Schema.Struct({
  requestedAt: workflowIsoDateTimeStringSchema,
  trigger: organizationDigestWorkflowTriggerSchema,
})

export const organizationDigestWorkflowResultSchema = Schema.Struct({
  digestId: Schema.NullOr(Schema.NonEmptyString),
  organizationsScanned: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  status: Schema.Literal("completed"),
})

export const organizationDigestWorkflowRunSchema = Schema.Struct({
  runId: workflowRunIdSchema,
})

export type OrganizationDigestWorkflowTrigger = Schema.Schema.Type<
  typeof organizationDigestWorkflowTriggerSchema
>

export type OrganizationDigestWorkflowInput = Schema.Schema.Type<
  typeof organizationDigestWorkflowInputSchema
>

export type OrganizationDigestWorkflowResult = Schema.Schema.Type<
  typeof organizationDigestWorkflowResultSchema
>

export type OrganizationDigestWorkflowRun = Schema.Schema.Type<
  typeof organizationDigestWorkflowRunSchema
>
