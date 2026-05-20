import { createOrganizationDigestWorkflowStarter } from "./modules/organization-digest/index.js"
// Generator insertion point: workflow module imports.

export function createWorkflowStarter() {
  return {
    ...createOrganizationDigestWorkflowStarter(),
    // Generator insertion point: workflow starter factories.
  }
}

export type WorkflowStarter = ReturnType<typeof createWorkflowStarter>
