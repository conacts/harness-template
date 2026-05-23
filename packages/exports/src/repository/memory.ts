import { Effect } from "effect"

import { ExportRepositoryError } from "../errors.js"
import type {
  CompleteExportArtifactRecordInput,
  CreateExportArtifactRecordInput,
  ExportArtifactRecord,
  FailExportArtifactRecordInput,
  GetExportArtifactRecordInput,
  ListExportArtifactRecordsInput,
  ExportsRepository,
} from "./types.js"

type CreateMemoryExportsRepositoryOptions = {
  readonly records?: readonly ExportArtifactRecord[]
  readonly workspaceOrganizationIds?: ReadonlyMap<string, string>
}

export function createMemoryExportsRepository(
  options: CreateMemoryExportsRepositoryOptions = {}
): ExportsRepository {
  const records = new Map<string, ExportArtifactRecord>(
    (options.records ?? []).map((record) => [record.id, record])
  )
  const workspaceOrganizationIds = options.workspaceOrganizationIds

  return {
    createExportArtifactEffect: (input) =>
      Effect.try({
        try: () => {
          if (
            input.workspaceId &&
            workspaceOrganizationIds &&
            workspaceOrganizationIds.get(input.workspaceId) !== input.organizationId
          ) {
            throw new Error(
              `Workspace ${input.workspaceId} does not belong to organization ${input.organizationId}.`
            )
          }

          const createdAt = input.createdAt ?? new Date()
          const record = {
            byteSize: input.byteSize ?? null,
            checksumSha256: input.checksumSha256 ?? null,
            completedAt: input.completedAt ?? null,
            createdAt,
            createdByUserId: input.createdByUserId ?? null,
            errorCode: input.errorCode ?? null,
            errorMessage: input.errorMessage ?? null,
            failedAt: input.failedAt ?? null,
            fileName: input.fileName,
            format: input.format,
            id: input.id,
            metadataJson: input.metadataJson ?? null,
            mimeType: input.mimeType,
            organizationId: input.organizationId,
            sourceResourceId: input.sourceResourceId,
            sourceResourceType: input.sourceResourceType,
            status: input.status ?? "pending",
            storageObjectId: input.storageObjectId ?? null,
            title: input.title,
            updatedAt: input.updatedAt ?? createdAt,
            workspaceId: input.workspaceId ?? null,
          } satisfies ExportArtifactRecord

          records.set(record.id, record)

          return record
        },
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "createExportArtifact",
          }),
      }),
    completeExportArtifactEffect: (input: CompleteExportArtifactRecordInput) =>
      Effect.try({
        try: () => {
          const existing = records.get(input.exportArtifactId)

          if (
            !existing ||
            existing.organizationId !== input.organizationId ||
            existing.status !== "pending"
          ) {
            return null
          }

          const updated = {
            ...existing,
            byteSize: input.byteSize,
            checksumSha256: input.checksumSha256,
            completedAt: input.completedAt,
            errorCode: null,
            errorMessage: null,
            failedAt: null,
            status: "completed",
            storageObjectId: input.storageObjectId,
            updatedAt: input.updatedAt,
          } satisfies ExportArtifactRecord

          records.set(updated.id, updated)

          return updated
        },
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "completeExportArtifact",
          }),
      }),
    failExportArtifactEffect: (input: FailExportArtifactRecordInput) =>
      Effect.try({
        try: () => {
          const existing = records.get(input.exportArtifactId)

          if (
            !existing ||
            existing.organizationId !== input.organizationId ||
            existing.status !== "pending"
          ) {
            return null
          }

          const updated = {
            ...existing,
            completedAt: null,
            errorCode: input.errorCode ?? null,
            errorMessage: input.errorMessage,
            failedAt: input.failedAt,
            status: "failed",
            storageObjectId: null,
            updatedAt: input.updatedAt,
          } satisfies ExportArtifactRecord

          records.set(updated.id, updated)

          return updated
        },
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "failExportArtifact",
          }),
      }),
    exportWorkspaceBelongsToOrganizationEffect: (input) =>
      Effect.try({
        try: () =>
          workspaceOrganizationIds
            ? workspaceOrganizationIds.get(input.workspaceId) === input.organizationId
            : true,
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "exportWorkspaceBelongsToOrganization",
          }),
      }),
    getExportArtifactEffect: (input: GetExportArtifactRecordInput) =>
      Effect.try({
        try: () => {
          const record = records.get(input.exportArtifactId)

          if (!record || record.organizationId !== input.organizationId) {
            return null
          }

          return record
        },
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "getExportArtifact",
          }),
      }),
    listExportArtifactsEffect: (input: ListExportArtifactRecordsInput) =>
      Effect.try({
        try: () =>
          [...records.values()]
            .filter((record) => record.organizationId === input.organizationId)
            .filter((record) =>
              input.workspaceId === undefined ? true : record.workspaceId === input.workspaceId
            )
            .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
            .slice(0, input.limit),
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "listExportArtifacts",
          }),
      }),
  }
}
