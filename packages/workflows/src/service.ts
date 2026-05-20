import {
  createOrganizationDigestWorkflowStarter,
  type OrganizationDigestWorkflowStarter,
} from "./modules/organization-digest/index.js"

export type WorkflowStarter = OrganizationDigestWorkflowStarter

export function createWorkflowStarter(): WorkflowStarter {
  return {
    ...createOrganizationDigestWorkflowStarter(),
  }
}
