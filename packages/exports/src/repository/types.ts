import type { Effect } from "effect"

import type {
  ExportArtifact,
  ExportArtifactMetadata as DatabaseExportArtifactMetadata,
} from "@repo/db/schema"

import type { ExportRepositoryError } from "../errors.js"
import type { ExportArtifactFormat, ExportArtifactStatus } from "../exports.js"

export type ExportArtifactMetadata = DatabaseExportArtifactMetadata

export type ExportArtifactRecord = ExportArtifact

export type CreateExportArtifactRecordInput = {
  readonly byteSize?: number | null
  readonly checksumSha256?: string | null
  readonly completedAt?: Date | null
  readonly createdAt?: Date
  readonly createdByUserId?: string | null
  readonly errorCode?: string | null
  readonly errorMessage?: string | null
  readonly failedAt?: Date | null
  readonly fileName: string
  readonly format: ExportArtifactFormat
  readonly id: string
  readonly metadataJson?: ExportArtifactMetadata | null
  readonly mimeType: string
  readonly organizationId: string
  readonly sourceResourceId: string
  readonly sourceResourceType: string
  readonly status?: ExportArtifactStatus
  readonly storageObjectId?: string | null
  readonly title: string
  readonly updatedAt?: Date
  readonly workspaceId?: string | null
}

type ExportWorkspaceOwnershipInput = {
  readonly organizationId: string
  readonly workspaceId: string
}

export type GetExportArtifactRecordInput = {
  readonly exportArtifactId: string
  readonly organizationId: string
}

export type CompleteExportArtifactRecordInput = {
  readonly byteSize: number
  readonly checksumSha256: string
  readonly completedAt: Date
  readonly exportArtifactId: string
  readonly organizationId: string
  readonly storageObjectId: string
  readonly updatedAt: Date
}

export type FailExportArtifactRecordInput = {
  readonly errorCode?: string | null
  readonly errorMessage: string
  readonly exportArtifactId: string
  readonly failedAt: Date
  readonly organizationId: string
  readonly updatedAt: Date
}

export type ListExportArtifactRecordsInput = {
  readonly limit: number
  readonly organizationId: string
  readonly workspaceId?: string | null
}

export type ExportsRepository = {
  readonly createExportArtifactEffect: (
    input: CreateExportArtifactRecordInput
  ) => Effect.Effect<ExportArtifactRecord, ExportRepositoryError>
  readonly completeExportArtifactEffect: (
    input: CompleteExportArtifactRecordInput
  ) => Effect.Effect<ExportArtifactRecord | null, ExportRepositoryError>
  readonly failExportArtifactEffect: (
    input: FailExportArtifactRecordInput
  ) => Effect.Effect<ExportArtifactRecord | null, ExportRepositoryError>
  readonly getExportArtifactEffect: (
    input: GetExportArtifactRecordInput
  ) => Effect.Effect<ExportArtifactRecord | null, ExportRepositoryError>
  readonly exportWorkspaceBelongsToOrganizationEffect: (
    input: ExportWorkspaceOwnershipInput
  ) => Effect.Effect<boolean, ExportRepositoryError>
  readonly listExportArtifactsEffect: (
    input: ListExportArtifactRecordsInput
  ) => Effect.Effect<readonly ExportArtifactRecord[], ExportRepositoryError>
}
