import type { ProjectRecord } from "../repository.js"

export const projectRecordTimestamp = new Date("2026-05-19T00:00:00.000Z")

export function buildProjectRecord(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    createdAt: projectRecordTimestamp,
    description: null,
    id: "project_123",
    name: "Control Plane",
    organizationId: "org_123",
    slug: "control-plane",
    updatedAt: projectRecordTimestamp,
    ...overrides,
  }
}
