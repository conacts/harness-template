import type { RecordAuditEventInput } from "../../events.js"

export function buildRecordAuditEventInput(
  overrides: Partial<RecordAuditEventInput> = {}
): RecordAuditEventInput {
  return {
    action: "project.created",
    actor: {
      type: "system",
    },
    organizationId: "org_audit_test",
    outcome: "success",
    resource: {
      id: "project_audit_test",
      type: "project",
    },
    ...overrides,
  }
}
