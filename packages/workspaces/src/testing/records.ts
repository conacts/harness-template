import type { WorkspaceRecord } from "../repository.js"

export const workspaceRecordTimestamp = new Date("2026-05-19T00:00:00.000Z")

export function buildWorkspaceRecord(overrides: Partial<WorkspaceRecord> = {}): WorkspaceRecord {
  return {
    createdAt: workspaceRecordTimestamp,
    description: null,
    id: "workspace_123",
    name: "Control Plane",
    organizationId: "org_123",
    slug: "control-plane",
    updatedAt: workspaceRecordTimestamp,
    ...overrides,
  }
}
