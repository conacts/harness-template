import { start } from "workflow/api"

import {
  organizationDigestWorkflow,
  type OrganizationDigestWorkflowInput,
} from "./organization-digest.js"

export type OrganizationDigestWorkflowRun = {
  readonly runId: string
}

export type WorkflowStarter = {
  readonly startOrganizationDigest: (
    input: OrganizationDigestWorkflowInput
  ) => Promise<OrganizationDigestWorkflowRun>
}

export function createWorkflowStarter(): WorkflowStarter {
  return {
    async startOrganizationDigest(input) {
      const run = await start(organizationDigestWorkflow, [input])

      return {
        runId: run.runId,
      }
    },
  }
}
