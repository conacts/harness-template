import { start } from "workflow/api"

import {
  organizationDigestWorkflowInputSchema,
  organizationDigestWorkflowRunSchema,
  type OrganizationDigestWorkflowInput,
  type OrganizationDigestWorkflowRun,
} from "./schemas.js"
import { organizationDigestWorkflow } from "./workflow.js"

export type OrganizationDigestWorkflowStarter = {
  readonly startOrganizationDigest: (
    input: OrganizationDigestWorkflowInput
  ) => Promise<OrganizationDigestWorkflowRun>
}

export function createOrganizationDigestWorkflowStarter(): OrganizationDigestWorkflowStarter {
  return {
    async startOrganizationDigest(input) {
      const workflowInput = organizationDigestWorkflowInputSchema.parse(input)
      const run = await start(organizationDigestWorkflow, [workflowInput])

      return organizationDigestWorkflowRunSchema.parse(run)
    },
  }
}
