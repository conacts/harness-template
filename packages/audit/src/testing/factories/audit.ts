import type { RecordAuditEventInput } from "../../events.js"

export function buildRecordAuditEventInput(
  overrides: Partial<RecordAuditEventInput> = {}
): RecordAuditEventInput {
  return {
    action: "workspace.created",
    actor: {
      type: "system",
    },
    organizationId: "org_audit_test",
    outcome: "success",
    resource: {
      id: "workspace_audit_test",
      type: "workspace",
    },
    ...overrides,
  }
}
