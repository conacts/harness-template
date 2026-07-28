import { Effect } from "effect"

import { ConnectorsConflictError } from "../errors.js"
import { compareRepositoryIds } from "../repository-ordering.js"
import type {
  ConnectorConnectionRecord,
  ConnectorsRepository,
  ConnectorExternalArtifactRecord,
  ConnectorExternalResourceRecord,
  ConnectorSyncCursorRecord,
  ConnectorSyncJobRecord,
  CreateConnectorConnectionRecordInput,
  CreateConnectorExternalArtifactRecordInput,
  CreateConnectorSyncJobRecordInput,
  ListConnectorConnectionRecordsInput,
  ListConnectorExternalArtifactRecordsInput,
  ListConnectorExternalResourceRecordsInput,
  MarkMissingConnectorExternalResourcesDeletedRecordInput,
  UpsertConnectorExternalResourceRecordInput,
  UpsertConnectorSyncCursorRecordInput,
} from "../repository.js"
import { connectorsTestDate } from "./types.js"

export type CreateMemoryConnectorsRepositoryOptions = {
  readonly artifacts?: readonly ConnectorExternalArtifactRecord[]
  readonly connections?: readonly ConnectorConnectionRecord[]
  readonly cursors?: readonly ConnectorSyncCursorRecord[]
  readonly now?: () => Date
  readonly resources?: readonly ConnectorExternalResourceRecord[]
  readonly syncJobs?: readonly ConnectorSyncJobRecord[]
}

export function createMemoryConnectorsRepository(
  options: CreateMemoryConnectorsRepositoryOptions = {}
): ConnectorsRepository {
  const now = options.now ?? (() => connectorsTestDate)
  const connections = new Map<string, ConnectorConnectionRecord>(
    (options.connections ?? []).map((record) => [record.id, record])
  )
  const syncJobs = new Map<string, ConnectorSyncJobRecord>(
    (options.syncJobs ?? []).map((record) => [record.id, record])
  )
  const cursors = new Map<string, ConnectorSyncCursorRecord>(
    (options.cursors ?? []).map((record) => [record.id, record])
  )
  const resources = new Map<string, ConnectorExternalResourceRecord>(
    (options.resources ?? []).map((record) => [record.id, record])
  )
  const artifacts = new Map<string, ConnectorExternalArtifactRecord>(
    (options.artifacts ?? []).map((record) => [record.id, record])
  )

  return {
    createConnectorConnectionEffect: (input) =>
      Effect.gen(function* () {
        const duplicate = [...connections.values()].find(
          (record) =>
            record.organizationId === input.organizationId &&
            record.providerId === input.providerId &&
            record.credentialRefType === input.credentialRefType &&
            record.credentialRefId === input.credentialRefId
        )

        if (duplicate) {
          return yield* Effect.fail(
            new ConnectorsConflictError({
              conflictType: "credential_ref",
              resourceType: "connector_connection",
            })
          )
        }

        const record = createConnectionRecord(input, now())

        connections.set(record.id, record)

        return record
      }),
    createConnectorExternalArtifactEffect: (input) =>
      Effect.sync(() => {
        const record = createExternalArtifactRecord(input, now())

        artifacts.set(record.id, record)

        return record
      }),
    createConnectorSyncJobEffect: (input) =>
      Effect.sync(() => {
        const record = createSyncJobRecord(input, now())

        syncJobs.set(record.id, record)

        return record
      }),
    getConnectorConnectionEffect: (input) =>
      Effect.sync(() => {
        const record = connections.get(input.connectionId)

        return record?.organizationId === input.organizationId ? record : null
      }),
    getConnectorExternalArtifactEffect: (input) =>
      Effect.sync(() => {
        const record = artifacts.get(input.externalArtifactId)

        return record?.organizationId === input.organizationId ? record : null
      }),
    getConnectorExternalResourceEffect: (input) =>
      Effect.sync(() => {
        const record = resources.get(input.externalResourceId)

        return record?.organizationId === input.organizationId ? record : null
      }),
    getConnectorSyncCursorEffect: (input) =>
      Effect.sync(
        () =>
          [...cursors.values()].find(
            (record) =>
              record.connectionId === input.connectionId &&
              record.cursorKey === input.cursorKey &&
              record.organizationId === input.organizationId
          ) ?? null
      ),
    getConnectorSyncJobEffect: (input) =>
      Effect.sync(() => {
        const record = syncJobs.get(input.syncJobId)

        return record?.organizationId === input.organizationId ? record : null
      }),
    listConnectorConnectionsEffect: (input) =>
      Effect.sync(() =>
        [...connections.values()]
          .filter((record) => matchesConnectionListInput(record, input))
          .sort(sortConnectorConnectionsDescending)
          .slice(0, input.limit)
      ),
    listConnectorExternalArtifactsEffect: (input) =>
      Effect.sync(() =>
        [...artifacts.values()]
          .filter((record) => matchesArtifactListInput(record, input))
          .sort(sortConnectorExternalArtifactsDescending)
          .slice(0, input.limit)
      ),
    listConnectorExternalResourcesEffect: (input) =>
      Effect.sync(() =>
        [...resources.values()]
          .filter((record) => matchesResourceListInput(record, input))
          .sort(sortConnectorExternalResourcesDescending)
          .slice(0, input.limit)
      ),
    markMissingConnectorExternalResourcesDeletedEffect: (input) =>
      Effect.sync(() => markMissingExternalResourcesDeleted(resources, input)),
    updateConnectorConnectionHealthEffect: (input) =>
      Effect.sync(() => {
        const existing = connections.get(input.connectionId)

        if (existing?.organizationId !== input.organizationId) {
          return null
        }

        const updated = {
          ...existing,
          ...input.values,
          updatedAt: input.values.updatedAt ?? now(),
        } satisfies ConnectorConnectionRecord

        connections.set(updated.id, updated)

        return updated
      }),
    updateConnectorSyncJobCompletedEffect: (input) =>
      Effect.sync(() => {
        const existing = syncJobs.get(input.syncJobId)

        if (existing?.organizationId !== input.organizationId || existing.status !== "running") {
          return null
        }

        const updated = {
          ...existing,
          completedAt: input.values.completedAt,
          metadataJson: input.values.metadataJson ?? existing.metadataJson,
          artifactCount: input.values.artifactCount,
          resourceCount: input.values.resourceCount,
          status: input.values.status,
          updatedAt: input.values.updatedAt ?? now(),
        } satisfies ConnectorSyncJobRecord

        syncJobs.set(updated.id, updated)

        return updated
      }),
    updateConnectorSyncJobFailedEffect: (input) =>
      Effect.sync(() => {
        const existing = syncJobs.get(input.syncJobId)

        if (existing?.organizationId !== input.organizationId || existing.status !== "running") {
          return null
        }

        const updated = {
          ...existing,
          errorCode: input.values.errorCode ?? null,
          errorMessage: input.values.errorMessage,
          failedAt: input.values.failedAt,
          metadataJson: input.values.metadataJson ?? existing.metadataJson,
          status: input.values.status,
          updatedAt: input.values.updatedAt ?? now(),
        } satisfies ConnectorSyncJobRecord

        syncJobs.set(updated.id, updated)

        return updated
      }),
    upsertConnectorExternalResourceEffect: (input) =>
      Effect.sync(() => {
        const existing = [...resources.values()].find(
          (record) =>
            record.connectionId === input.connectionId &&
            record.providerResourceId === input.providerResourceId
        )
        const record = existing
          ? updateExternalResourceRecord(existing, input, now())
          : createExternalResourceRecord(input, now())

        resources.set(record.id, record)

        return record
      }),
    upsertConnectorSyncCursorEffect: (input) =>
      Effect.sync(() => {
        const existing = [...cursors.values()].find(
          (record) =>
            record.connectionId === input.connectionId && record.cursorKey === input.cursorKey
        )
        const record = existing
          ? updateSyncCursorRecord(existing, input, now())
          : createSyncCursorRecord(input, now())

        cursors.set(record.id, record)

        return record
      }),
  }
}

function markMissingExternalResourcesDeleted(
  resources: Map<string, ConnectorExternalResourceRecord>,
  input: MarkMissingConnectorExternalResourcesDeletedRecordInput
): number {
  const seenProviderResourceIds = new Set(input.seenProviderResourceIds)
  let tombstonedCount = 0

  for (const existing of resources.values()) {
    if (
      existing.connectionId !== input.connectionId ||
      existing.organizationId !== input.organizationId ||
      existing.providerId !== input.providerId ||
      existing.status === "deleted" ||
      seenProviderResourceIds.has(existing.providerResourceId)
    ) {
      continue
    }

    resources.set(existing.id, {
      ...existing,
      status: "deleted",
      updatedAt: input.updatedAt,
    })
    tombstonedCount++
  }

  return tombstonedCount
}

function createConnectionRecord(
  input: CreateConnectorConnectionRecordInput,
  createdAt: Date
): ConnectorConnectionRecord {
  return {
    createdAt: input.createdAt ?? createdAt,
    createdByUserId: input.createdByUserId ?? null,
    credentialRefId: input.credentialRefId,
    credentialRefType: input.credentialRefType,
    displayName: input.displayName,
    externalAccountId: input.externalAccountId ?? null,
    healthMessage: input.healthMessage ?? null,
    healthStatus: input.healthStatus ?? "unknown",
    id: input.id,
    lastHealthCheckedAt: input.lastHealthCheckedAt ?? null,
    metadataJson: input.metadataJson ?? null,
    organizationId: input.organizationId,
    providerId: input.providerId,
    status: input.status ?? "pending",
    updatedAt: input.updatedAt ?? input.createdAt ?? createdAt,
  }
}

function createSyncJobRecord(
  input: CreateConnectorSyncJobRecordInput,
  createdAt: Date
): ConnectorSyncJobRecord {
  return {
    artifactCount: 0,
    canceledAt: null,
    completedAt: null,
    connectionId: input.connectionId,
    createdAt: input.createdAt ?? createdAt,
    cursorKey: input.cursorKey ?? null,
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: input.id,
    metadataJson: input.metadataJson ?? null,
    mode: input.mode,
    organizationId: input.organizationId,
    providerId: input.providerId,
    resourceCount: 0,
    startedAt: input.startedAt ?? createdAt,
    status: input.status ?? "running",
    updatedAt: input.updatedAt ?? input.createdAt ?? createdAt,
  }
}

function createSyncCursorRecord(
  input: UpsertConnectorSyncCursorRecordInput,
  createdAt: Date
): ConnectorSyncCursorRecord {
  return {
    connectionId: input.connectionId,
    createdAt: input.createdAt ?? createdAt,
    cursorKey: input.cursorKey,
    cursorValueJson: input.cursorValueJson ?? null,
    id: input.id,
    organizationId: input.organizationId,
    providerId: input.providerId,
    updatedAt: input.updatedAt ?? input.createdAt ?? createdAt,
  }
}

function updateSyncCursorRecord(
  existing: ConnectorSyncCursorRecord,
  input: UpsertConnectorSyncCursorRecordInput,
  updatedAt: Date
): ConnectorSyncCursorRecord {
  return {
    ...existing,
    cursorValueJson: input.cursorValueJson ?? null,
    organizationId: input.organizationId,
    providerId: input.providerId,
    updatedAt: input.updatedAt ?? updatedAt,
  }
}

function createExternalResourceRecord(
  input: UpsertConnectorExternalResourceRecordInput,
  createdAt: Date
): ConnectorExternalResourceRecord {
  return {
    byteSize: input.byteSize ?? null,
    checksumSha256: input.checksumSha256 ?? null,
    connectionId: input.connectionId,
    createdAt: input.createdAt ?? createdAt,
    displayName: input.displayName,
    id: input.id,
    lastSeenAt: input.lastSeenAt ?? createdAt,
    metadataJson: input.metadataJson ?? null,
    mimeType: input.mimeType ?? null,
    organizationId: input.organizationId,
    parentProviderResourceId: input.parentProviderResourceId ?? null,
    providerId: input.providerId,
    providerModifiedAt: input.providerModifiedAt ?? null,
    providerResourceId: input.providerResourceId,
    providerVersion: input.providerVersion ?? null,
    resourceType: input.resourceType,
    status: input.status ?? "active",
    updatedAt: input.updatedAt ?? input.createdAt ?? createdAt,
    webUrl: input.webUrl ?? null,
  }
}

function updateExternalResourceRecord(
  existing: ConnectorExternalResourceRecord,
  input: UpsertConnectorExternalResourceRecordInput,
  updatedAt: Date
): ConnectorExternalResourceRecord {
  return {
    ...existing,
    byteSize: input.byteSize ?? null,
    checksumSha256: input.checksumSha256 ?? null,
    displayName: input.displayName,
    lastSeenAt: input.lastSeenAt ?? updatedAt,
    metadataJson: input.metadataJson ?? null,
    mimeType: input.mimeType ?? null,
    organizationId: input.organizationId,
    parentProviderResourceId: input.parentProviderResourceId ?? null,
    providerId: input.providerId,
    providerModifiedAt: input.providerModifiedAt ?? null,
    providerVersion: input.providerVersion ?? null,
    resourceType: input.resourceType,
    status: input.status ?? "active",
    updatedAt: input.updatedAt ?? updatedAt,
    webUrl: input.webUrl ?? null,
  }
}

function createExternalArtifactRecord(
  input: CreateConnectorExternalArtifactRecordInput,
  createdAt: Date
): ConnectorExternalArtifactRecord {
  return {
    byteSize: input.byteSize,
    checksumSha256: input.checksumSha256 ?? null,
    connectionId: input.connectionId,
    contentType: input.contentType,
    createdAt: input.createdAt ?? createdAt,
    errorCode: input.errorCode ?? null,
    errorMessage: input.errorMessage ?? null,
    externalResourceId: input.externalResourceId,
    fetchedAt: input.fetchedAt ?? createdAt,
    id: input.id,
    kind: input.kind,
    metadataJson: input.metadataJson ?? null,
    organizationId: input.organizationId,
    originalFilename: input.originalFilename ?? null,
    providerId: input.providerId,
    providerVersion: input.providerVersion ?? null,
    status: input.status ?? "available",
    syncJobId: input.syncJobId ?? null,
    updatedAt: input.updatedAt ?? input.createdAt ?? createdAt,
  }
}

function matchesConnectionListInput(
  record: ConnectorConnectionRecord,
  input: ListConnectorConnectionRecordsInput
): boolean {
  return (
    record.organizationId === input.organizationId &&
    (input.providerId === undefined || record.providerId === input.providerId) &&
    (input.status === undefined || record.status === input.status)
  )
}

function matchesResourceListInput(
  record: ConnectorExternalResourceRecord,
  input: ListConnectorExternalResourceRecordsInput
): boolean {
  return (
    record.organizationId === input.organizationId &&
    (input.connectionId === undefined || record.connectionId === input.connectionId) &&
    (input.providerId === undefined || record.providerId === input.providerId) &&
    (input.status === undefined || record.status === input.status)
  )
}

function matchesArtifactListInput(
  record: ConnectorExternalArtifactRecord,
  input: ListConnectorExternalArtifactRecordsInput
): boolean {
  return (
    record.organizationId === input.organizationId &&
    (input.connectionId === undefined || record.connectionId === input.connectionId) &&
    (input.externalResourceId === undefined ||
      record.externalResourceId === input.externalResourceId) &&
    (input.syncJobId === undefined || record.syncJobId === input.syncJobId)
  )
}

function sortConnectorConnectionsDescending(
  left: ConnectorConnectionRecord,
  right: ConnectorConnectionRecord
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

function sortConnectorExternalArtifactsDescending(
  left: ConnectorExternalArtifactRecord,
  right: ConnectorExternalArtifactRecord
): number {
  const fetchedAtDifference = right.fetchedAt.getTime() - left.fetchedAt.getTime()

  if (fetchedAtDifference !== 0) {
    return fetchedAtDifference
  }

  const createdAtDifference = right.createdAt.getTime() - left.createdAt.getTime()

  if (createdAtDifference !== 0) {
    return createdAtDifference
  }

  return compareRepositoryIds(right.id, left.id)
}

function sortConnectorExternalResourcesDescending(
  left: ConnectorExternalResourceRecord,
  right: ConnectorExternalResourceRecord
): number {
  const lastSeenAtDifference = right.lastSeenAt.getTime() - left.lastSeenAt.getTime()

  if (lastSeenAtDifference !== 0) {
    return lastSeenAtDifference
  }

  const updatedAtDifference = right.updatedAt.getTime() - left.updatedAt.getTime()

  if (updatedAtDifference !== 0) {
    return updatedAtDifference
  }

  return compareRepositoryIds(right.id, left.id)
}
