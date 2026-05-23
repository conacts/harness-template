import type { ExportArtifactTestRecord } from "../types.js"

export function buildExportsRecord(
  overrides: Partial<ExportArtifactTestRecord> = {}
): ExportArtifactTestRecord {
  const createdAt = new Date("2026-01-01T00:00:00.000Z")

  return {
    byteSize: null,
    checksumSha256: null,
    completedAt: null,
    createdAt,
    createdByUserId: "user_exports_test",
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    fileName: "exports-test.md",
    format: "markdown",
    id: "export_artifact_test",
    metadataJson: null,
    mimeType: "text/markdown",
    organizationId: "org_exports_test",
    sourceResourceId: "source_exports_test",
    sourceResourceType: "evidence.claim",
    status: "pending",
    storageObjectId: null,
    title: "Exports Test",
    updatedAt: createdAt,
    workspaceId: "workspace_exports_test",
    ...overrides,
  }
}
