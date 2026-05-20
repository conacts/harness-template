export type OrganizationDigestWorkflowTrigger = "cron" | "manual"

export type OrganizationDigestWorkflowInput = {
  readonly requestedAt: string
  readonly trigger: OrganizationDigestWorkflowTrigger
}

export type OrganizationDigestWorkflowResult = {
  readonly digestId: string | null
  readonly organizationsScanned: number
  readonly status: "completed"
}

type OrganizationDigestContext = {
  readonly organizationsScanned: number
  readonly requestedAt: string
  readonly trigger: OrganizationDigestWorkflowTrigger
}

export async function organizationDigestWorkflow(
  input: OrganizationDigestWorkflowInput
): Promise<OrganizationDigestWorkflowResult> {
  "use workflow"

  const context = await collectOrganizationDigestContext(input)

  return completeOrganizationDigest(context)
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
