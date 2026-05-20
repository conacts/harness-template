import type { OrganizationDigestWorkflowInputRecord } from "../types.js"

export function buildOrganizationDigestWorkflowInput(
  overrides: Partial<OrganizationDigestWorkflowInputRecord> = {}
): OrganizationDigestWorkflowInputRecord {
  return {
    id: "organization_digest_workflow_input_test",
    requestedAt: "2026-05-20T00:00:00.000Z",
    trigger: "cron",
    ...overrides,
  }
}
