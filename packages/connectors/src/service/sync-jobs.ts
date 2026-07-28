import { Effect } from "effect"

import {
  recordConnectorSyncCompletedAuditEffect,
  recordConnectorSyncFailedAuditEffect,
  recordConnectorSyncStartedAuditEffect,
} from "../audit/index.js"
import { ConnectorsNotFoundError } from "../errors.js"
import type { ConnectorJsonObject, ConnectorProviderId, ConnectorSyncMode } from "../connectors.js"
import type { ConnectorsRepository } from "../repository/index.js"
import { requireConnectorActionAccessEffect } from "./access.js"
import type { ConnectorsServiceDependencies } from "./dependencies.js"
import type {
  CompleteConnectorSyncJobInput,
  ConnectorsService,
  FailConnectorSyncJobInput,
  GetConnectorSyncJobInput,
  StartConnectorSyncJobInput,
  SyncConnectorExternalResourceInput,
} from "./types.js"
import {
  getConnectionRecordEffect,
  getSyncJobRecordEffect,
  normalizeByteSizeEffect,
  normalizeCursorValueJsonEffect,
  normalizeDateEffect,
  normalizeExternalResourceStatusEffect,
  normalizeMetadataJsonEffect,
  normalizeNonNegativeIntegerEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
  normalizeSyncModeEffect,
  requireConnectionSyncableEffect,
  requireRunningSyncJobEffect,
} from "./validation.js"

const fullSyncSeenProviderResourceIdsKey = "fullSyncSeenProviderResourceIds"

export function createConnectorSyncJobOperations(
  dependencies: ConnectorsServiceDependencies
): Pick<
  ConnectorsService,
  "completeSyncJobEffect" | "failSyncJobEffect" | "getSyncJobEffect" | "startSyncJobEffect"
> {
  const startSyncJobEffect = Effect.fn("connectors.service.startSyncJob")(function* (
    input: StartConnectorSyncJobInput
  ) {
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const connectionId = yield* normalizeRequiredTextEffect("connectionId", input.connectionId)
    const mode = yield* normalizeSyncModeEffect(input.mode)
    const cursorKey = yield* normalizeOptionalTextEffect("cursorKey", input.cursorKey)
    const metadataJson = yield* normalizeMetadataJsonEffect("metadata", input.metadata)
    const startedAt = dependencies.now()
    yield* requireConnectorActionAccessEffect({
      actionId: "connectors.sync.start",
      authorization: input.authorization,
      organizationId,
      resourceType: "connector_sync_job",
    })

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const connection = yield* getConnectionRecordEffect(repository, {
          connectionId,
          organizationId,
        })
        yield* requireConnectionSyncableEffect(connection)

        const syncJob = yield* repository.createConnectorSyncJobEffect({
          connectionId: connection.id,
          createdAt: startedAt,
          cursorKey,
          id: yield* normalizeRequiredTextEffect("syncJobId", dependencies.createSyncJobId()),
          metadataJson,
          mode,
          organizationId: connection.organizationId,
          providerId: connection.providerId,
          startedAt,
          status: "running",
          updatedAt: startedAt,
        })

        yield* recordConnectorSyncStartedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          syncJob,
        })

        return syncJob
      })
    )
  })

  const getSyncJobEffect = Effect.fn("connectors.service.getSyncJob")(function* (
    input: GetConnectorSyncJobInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* getSyncJobRecordEffect(repository, input)
  })

  const completeSyncJobEffect = Effect.fn("connectors.service.completeSyncJob")(function* (
    input: CompleteConnectorSyncJobInput
  ) {
    const completedAt = dependencies.now()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const syncJobId = yield* normalizeRequiredTextEffect("syncJobId", input.syncJobId)
    const metadataJson = yield* normalizeMetadataJsonEffect("metadata", input.metadata)
    const artifactCount = yield* normalizeNonNegativeIntegerEffect(
      "artifactCount",
      input.artifactCount
    )
    const cursor = input.cursor
      ? {
          key: yield* normalizeRequiredTextEffect("cursor.key", input.cursor.key),
          value: yield* normalizeCursorValueJsonEffect("cursor.value", input.cursor.value),
        }
      : null
    const resources = yield* Effect.all(
      (input.resources ?? []).map((resource) =>
        normalizeSyncResourceInputEffect({
          createExternalResourceId: dependencies.createExternalResourceId,
          input: resource,
          now: completedAt,
        })
      )
    )

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const syncJob = yield* getSyncJobRecordEffect(repository, {
          organizationId,
          syncJobId,
        })
        yield* requireRunningSyncJobEffect(syncJob)

        for (const resource of resources) {
          yield* repository.upsertConnectorExternalResourceEffect({
            ...resource,
            connectionId: syncJob.connectionId,
            organizationId: syncJob.organizationId,
            providerId: syncJob.providerId,
          })
        }

        const seenProviderResourceIds = cursor
          ? yield* readFullSyncSeenProviderResourceIdsEffect({
              connectionId: syncJob.connectionId,
              cursorKey: cursor.key,
              currentProviderResourceIds: resources.map((resource) => resource.providerResourceId),
              organizationId: syncJob.organizationId,
              repository,
              syncMode: syncJob.mode,
            })
          : resources.map((resource) => resource.providerResourceId)
        const shouldTombstoneMissingResources =
          syncJob.mode === "full" && input.tombstoneMissingResources === true
        const tombstonedResourceCount = shouldTombstoneMissingResources
          ? yield* repository.markMissingConnectorExternalResourcesDeletedEffect({
              connectionId: syncJob.connectionId,
              organizationId: syncJob.organizationId,
              providerId: syncJob.providerId,
              seenProviderResourceIds,
              updatedAt: completedAt,
            })
          : 0

        if (cursor) {
          yield* repository.upsertConnectorSyncCursorEffect({
            connectionId: syncJob.connectionId,
            createdAt: completedAt,
            cursorKey: cursor.key,
            cursorValueJson:
              syncJob.mode === "full"
                ? writeFullSyncSeenProviderResourceIds(cursor.value, seenProviderResourceIds, {
                    complete: shouldTombstoneMissingResources,
                  })
                : cursor.value,
            id: yield* normalizeRequiredTextEffect("cursorId", dependencies.createCursorId()),
            organizationId: syncJob.organizationId,
            providerId: syncJob.providerId,
            updatedAt: completedAt,
          })
        }

        const completed = yield* repository.updateConnectorSyncJobCompletedEffect({
          organizationId: syncJob.organizationId,
          syncJobId: syncJob.id,
          values: {
            artifactCount,
            completedAt,
            metadataJson: shouldTombstoneMissingResources
              ? {
                  ...metadataJson,
                  tombstonedResourceCount,
                }
              : metadataJson,
            resourceCount: resources.length,
            status: "completed",
            updatedAt: completedAt,
          },
        })

        if (!completed) {
          return yield* Effect.fail(
            new ConnectorsNotFoundError({
              resourceId: syncJob.id,
              resourceType: "connector_sync_job",
            })
          )
        }

        yield* recordConnectorSyncCompletedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          syncJob: completed,
        })

        return completed
      })
    )
  })

  const failSyncJobEffect = Effect.fn("connectors.service.failSyncJob")(function* (
    input: FailConnectorSyncJobInput
  ) {
    const failedAt = dependencies.now()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const syncJobId = yield* normalizeRequiredTextEffect("syncJobId", input.syncJobId)
    const errorMessage = yield* normalizeRequiredTextEffect("errorMessage", input.errorMessage)
    const errorCode = yield* normalizeOptionalTextEffect("errorCode", input.errorCode)
    const metadataJson = yield* normalizeMetadataJsonEffect("metadata", input.metadata)

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const syncJob = yield* getSyncJobRecordEffect(repository, {
          organizationId,
          syncJobId,
        })
        yield* requireRunningSyncJobEffect(syncJob)

        const failed = yield* repository.updateConnectorSyncJobFailedEffect({
          organizationId: syncJob.organizationId,
          syncJobId: syncJob.id,
          values: {
            errorCode,
            errorMessage,
            failedAt,
            metadataJson,
            status: "failed",
            updatedAt: failedAt,
          },
        })

        if (!failed) {
          return yield* Effect.fail(
            new ConnectorsNotFoundError({
              resourceId: syncJob.id,
              resourceType: "connector_sync_job",
            })
          )
        }

        yield* recordConnectorSyncFailedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          syncJob: failed,
        })

        return failed
      })
    )
  })

  return {
    completeSyncJobEffect,
    failSyncJobEffect,
    getSyncJobEffect,
    startSyncJobEffect,
  }
}

function readFullSyncSeenProviderResourceIdsEffect(input: {
  readonly connectionId: string
  readonly currentProviderResourceIds: readonly string[]
  readonly cursorKey: string
  readonly organizationId: string
  readonly repository: ConnectorsRepository
  readonly syncMode: ConnectorSyncMode
}) {
  return Effect.gen(function* () {
    if (input.syncMode !== "full") {
      return [...input.currentProviderResourceIds]
    }

    const previousCursor = yield* input.repository.getConnectorSyncCursorEffect({
      connectionId: input.connectionId,
      cursorKey: input.cursorKey,
      organizationId: input.organizationId,
    })
    const previousProviderResourceIds = readFullSyncSeenProviderResourceIds(
      previousCursor?.cursorValueJson
    )

    return mergeProviderResourceIds(previousProviderResourceIds, input.currentProviderResourceIds)
  })
}

function readFullSyncSeenProviderResourceIds(
  value: ConnectorJsonObject | null | undefined
): readonly string[] {
  const seenProviderResourceIds = value?.[fullSyncSeenProviderResourceIdsKey]

  return Array.isArray(seenProviderResourceIds)
    ? seenProviderResourceIds.filter((providerResourceId) => typeof providerResourceId === "string")
    : []
}

function writeFullSyncSeenProviderResourceIds(
  value: ConnectorJsonObject | null,
  providerResourceIds: readonly string[],
  options: {
    readonly complete: boolean
  }
): ConnectorJsonObject | null {
  if (!value) {
    return value
  }

  if (options.complete) {
    const cursorValue = { ...value }
    delete cursorValue[fullSyncSeenProviderResourceIdsKey]

    return cursorValue
  }

  return {
    ...value,
    [fullSyncSeenProviderResourceIdsKey]: [...providerResourceIds],
  }
}

function mergeProviderResourceIds(
  previousProviderResourceIds: readonly string[],
  currentProviderResourceIds: readonly string[]
): readonly string[] {
  return [...new Set([...previousProviderResourceIds, ...currentProviderResourceIds])]
}

function normalizeSyncResourceInputEffect(args: {
  readonly createExternalResourceId: () => string
  readonly input: SyncConnectorExternalResourceInput
  readonly now: Date
}) {
  return Effect.gen(function* () {
    const providerModifiedAt =
      args.input.providerModifiedAt === null || args.input.providerModifiedAt === undefined
        ? null
        : yield* normalizeDateEffect("resource.providerModifiedAt", args.input.providerModifiedAt)

    return {
      byteSize: yield* normalizeByteSizeEffect("resource.byteSize", args.input.byteSize),
      checksumSha256: yield* normalizeOptionalTextEffect(
        "resource.checksumSha256",
        args.input.checksumSha256
      ),
      createdAt: args.now,
      displayName: yield* normalizeRequiredTextEffect(
        "resource.displayName",
        args.input.displayName
      ),
      id: yield* normalizeRequiredTextEffect("externalResourceId", args.createExternalResourceId()),
      lastSeenAt: args.now,
      metadataJson: yield* normalizeMetadataJsonEffect("resource.metadata", args.input.metadata),
      mimeType: yield* normalizeOptionalTextEffect("resource.mimeType", args.input.mimeType),
      parentProviderResourceId: yield* normalizeOptionalTextEffect(
        "resource.parentProviderResourceId",
        args.input.parentProviderResourceId
      ),
      providerModifiedAt,
      providerResourceId: yield* normalizeRequiredTextEffect(
        "resource.providerResourceId",
        args.input.providerResourceId
      ),
      providerVersion: yield* normalizeOptionalTextEffect(
        "resource.providerVersion",
        args.input.providerVersion
      ),
      resourceType: yield* normalizeRequiredTextEffect(
        "resource.resourceType",
        args.input.resourceType
      ),
      status: yield* normalizeExternalResourceStatusEffect(args.input.status),
      updatedAt: args.now,
      webUrl: yield* normalizeOptionalTextEffect("resource.webUrl", args.input.webUrl),
    } satisfies {
      readonly byteSize: number | null
      readonly checksumSha256: string | null
      readonly connectionId?: string
      readonly createdAt: Date
      readonly displayName: string
      readonly id: string
      readonly lastSeenAt: Date
      readonly metadataJson: ConnectorJsonObject | null
      readonly mimeType: string | null
      readonly organizationId?: string
      readonly parentProviderResourceId: string | null
      readonly providerId?: ConnectorProviderId
      readonly providerModifiedAt: Date | null
      readonly providerResourceId: string
      readonly providerVersion: string | null
      readonly resourceType: string
      readonly status: "active" | "deleted" | "unavailable"
      readonly updatedAt: Date
      readonly webUrl: string | null
    }
  })
}
