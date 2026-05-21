import { createOrganizationDigestWorkflowStarter } from "./modules/organization-digest/index.js"
// Generator insertion point: workflow module imports.
import type { WorkflowStarterRuntimeOptions } from "./runtime.js"

export type WorkflowStarterOptions = WorkflowStarterRuntimeOptions

export function createWorkflowStarter(options: WorkflowStarterOptions = {}) {
  return {
    ...createOrganizationDigestWorkflowStarter(options),
    // Generator insertion point: workflow starter factories.
  }
}

export type WorkflowStarter = ReturnType<typeof createWorkflowStarter>
