import type { ExportArtifactFormat, ExportArtifactStatus } from "../exports.js"
import type { ExportArtifactMetadata } from "../repository/index.js"

export const exportsTestDate = new Date("2026-01-01T00:00:00.000Z")

export type ExportScenarioCleanupOperation = "archive" | "delete" | "manual" | "reset"

export type ExportScenarioResourceReference = {
  readonly label?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ExportScenarioCleanupHint = {
  readonly operation: ExportScenarioCleanupOperation
  readonly order: number
  readonly reason?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ExportArtifactTestRecord = {
  readonly byteSize: number | null
  readonly checksumSha256: string | null
  readonly completedAt: Date | null
  readonly createdAt: Date
  readonly createdByUserId: string | null
  readonly errorCode: string | null
  readonly errorMessage: string | null
  readonly failedAt: Date | null
  readonly fileName: string
  readonly format: ExportArtifactFormat
  readonly id: string
  readonly metadataJson: ExportArtifactMetadata | null
  readonly mimeType: string
  readonly organizationId: string
  readonly sourceResourceId: string
  readonly sourceResourceType: string
  readonly status: ExportArtifactStatus
  readonly storageObjectId: string | null
  readonly title: string
  readonly updatedAt: Date
  readonly workspaceId: string | null
}
