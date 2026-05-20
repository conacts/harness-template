import {
  organizationDigestWorkflowInputSchema,
  organizationDigestWorkflowResultSchema,
  type OrganizationDigestWorkflowInput,
  type OrganizationDigestWorkflowResult,
  type OrganizationDigestWorkflowTrigger,
} from "./schemas.js"

type OrganizationDigestContext = {
  readonly organizationsScanned: number
  readonly requestedAt: string
  readonly trigger: OrganizationDigestWorkflowTrigger
}

export async function organizationDigestWorkflow(
  input: OrganizationDigestWorkflowInput
): Promise<OrganizationDigestWorkflowResult> {
  "use workflow"

  const workflowInput = organizationDigestWorkflowInputSchema.parse(input)
  const context = await collectOrganizationDigestContext(workflowInput)
  const result = await completeOrganizationDigest(context)

  return organizationDigestWorkflowResultSchema.parse(result)
}

async function collectOrganizationDigestContext(
  input: OrganizationDigestWorkflowInput
): Promise<OrganizationDigestContext> {
  "use step"

  return {
    organizationsScanned: 0,
    requestedAt: input.requestedAt,
    trigger: input.trigger,
  }
}

async function completeOrganizationDigest(
  context: OrganizationDigestContext
): Promise<OrganizationDigestWorkflowResult> {
  "use step"

  return {
    digestId: null,
    organizationsScanned: context.organizationsScanned,
    status: "completed",
  }
}
