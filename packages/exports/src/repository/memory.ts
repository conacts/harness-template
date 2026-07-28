import { Effect } from "effect"

import { ExportRepositoryError } from "../errors.js"
import { compareRepositoryIds } from "../repository-ordering.js"
import type {
  CompleteExportArtifactRecordInput,
  CreateExportStorageCleanupRequestInput,
  ExportArtifactRecord,
  ExportStorageCleanupRequestRecord,
  FailExportArtifactRecordInput,
  GetExportStorageCleanupRequestInput,
  GetExportArtifactRecordInput,
  ListReadyExportStorageCleanupRequestsInput,
  ListExportArtifactRecordsInput,
  MarkExportStorageCleanupRequestCompletedInput,
  MarkExportStorageCleanupRequestRetryableInput,
  ExportsRepository,
} from "./types.js"

type CreateMemoryExportsRepositoryOptions = {
  readonly cleanupRequests?: readonly ExportStorageCleanupRequestRecord[]
  readonly records?: readonly ExportArtifactRecord[]
  readonly workspaceOrganizationIds?: ReadonlyMap<string, string>
}

export function createMemoryExportsRepository(
  options: CreateMemoryExportsRepositoryOptions = {}
): ExportsRepository {
  const records = new Map<string, ExportArtifactRecord>(
    (options.records ?? []).map((record) => [record.id, record])
  )
  let cleanupRequests = [...(options.cleanupRequests ?? [])]
  const workspaceOrganizationIds = options.workspaceOrganizationIds

  return {
    createExportArtifactEffect: (input) =>
      Effect.try({
        try: () => {
          if (
            typeof input.workspaceId === "string" &&
            input.workspaceId.length > 0 &&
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
            .sort(sortExportArtifactsDescending)
            .slice(0, input.limit),
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "listExportArtifacts",
          }),
      }),
    createExportStorageCleanupRequestEffect: (input: CreateExportStorageCleanupRequestInput) =>
      Effect.try({
        try: () => {
          const existing = cleanupRequests.find(
            (request) => request.idempotencyKey === input.idempotencyKey
          )

          if (existing) {
            return existing
          }

          const record = {
            attemptCount: 0,
            completedAt: null,
            createdAt: input.createdAt,
            exportArtifactId: input.exportArtifactId,
            id: input.id,
            idempotencyKey: input.idempotencyKey,
            lastErrorMessage: null,
            nextAttemptAt: null,
            organizationId: input.organizationId,
            reason: input.reason,
            status: "pending",
            storageObjectId: input.storageObjectId,
            updatedAt: input.updatedAt,
          } satisfies ExportStorageCleanupRequestRecord

          cleanupRequests = [record, ...cleanupRequests]

          return record
        },
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "createExportStorageCleanupRequest",
          }),
      }),
    getExportStorageCleanupRequestEffect: (input: GetExportStorageCleanupRequestInput) =>
      Effect.try({
        try: () => cleanupRequests.find((request) => request.id === input.cleanupRequestId) ?? null,
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "getExportStorageCleanupRequest",
          }),
      }),
    listReadyExportStorageCleanupRequestsEffect: (
      input: ListReadyExportStorageCleanupRequestsInput = {}
    ) =>
      Effect.try({
        try: () => {
          const now = input.now ?? new Date()

          return cleanupRequests
            .filter(
              (request) =>
                (request.status === "pending" || request.status === "retryable") &&
                (!request.nextAttemptAt || request.nextAttemptAt <= now)
            )
            .sort(sortExportStorageCleanupRequestsAscending)
            .slice(0, input.limit ?? 25)
        },
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "listReadyExportStorageCleanupRequests",
          }),
      }),
    markExportStorageCleanupRequestCompletedEffect: (
      input: MarkExportStorageCleanupRequestCompletedInput
    ) =>
      Effect.try({
        try: () => {
          const index = cleanupRequests.findIndex(
            (request) => request.id === input.cleanupRequestId
          )

          if (index === -1) {
            return null
          }

          const current = cleanupRequests[index]
          if (!current) {
            return null
          }

          const updated = {
            ...current,
            completedAt: input.completedAt,
            lastErrorMessage: null,
            nextAttemptAt: null,
            status: "completed",
            updatedAt: input.completedAt,
          } satisfies ExportStorageCleanupRequestRecord

          cleanupRequests = [
            ...cleanupRequests.slice(0, index),
            updated,
            ...cleanupRequests.slice(index + 1),
          ]

          return updated
        },
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "markExportStorageCleanupRequestCompleted",
          }),
      }),
    markExportStorageCleanupRequestRetryableEffect: (
      input: MarkExportStorageCleanupRequestRetryableInput
    ) =>
      Effect.try({
        try: () => {
          const index = cleanupRequests.findIndex(
            (request) => request.id === input.cleanupRequestId
          )

          if (index === -1) {
            return null
          }

          const current = cleanupRequests[index]
          if (!current) {
            return null
          }

          const updated = {
            ...current,
            attemptCount: current.attemptCount + 1,
            lastErrorMessage: input.errorMessage,
            nextAttemptAt: input.nextAttemptAt,
            status: "retryable",
            updatedAt: input.nextAttemptAt,
          } satisfies ExportStorageCleanupRequestRecord

          cleanupRequests = [
            ...cleanupRequests.slice(0, index),
            updated,
            ...cleanupRequests.slice(index + 1),
          ]

          return updated
        },
        catch: (cause) =>
          new ExportRepositoryError({
            cause,
            operation: "markExportStorageCleanupRequestRetryable",
          }),
      }),
  }
}

function sortExportArtifactsDescending(
  left: ExportArtifactRecord,
  right: ExportArtifactRecord
): number {
  const createdAtDifference = right.createdAt.getTime() - left.createdAt.getTime()

  if (createdAtDifference !== 0) {
    return createdAtDifference
  }

  const updatedAtDifference = right.updatedAt.getTime() - left.updatedAt.getTime()

  if (updatedAtDifference !== 0) {
    return updatedAtDifference
  }

  return compareRepositoryIds(right.id, left.id)
}

function sortExportStorageCleanupRequestsAscending(
  left: ExportStorageCleanupRequestRecord,
  right: ExportStorageCleanupRequestRecord
): number {
  const createdAtDifference = left.createdAt.getTime() - right.createdAt.getTime()

  if (createdAtDifference !== 0) {
    return createdAtDifference
  }

  return compareRepositoryIds(left.id, right.id)
}
