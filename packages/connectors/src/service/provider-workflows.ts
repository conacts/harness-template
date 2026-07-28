import { Effect } from "effect"

import {
  ConnectorsProviderError,
  ConnectorsStateError,
  type ConnectorsRepositoryError,
  type ConnectorsServiceError,
} from "../errors.js"
import { createConnectorProviderRetryMetadata } from "../providers/retry.js"
import type {
  ConnectorProviderFetchedArtifact,
  ConnectorProviderSyncResult,
} from "../providers/index.js"
import type { ConnectorSyncCursorRecord } from "../repository/index.js"
import { requireConnectorActionAccessEffect } from "./access.js"
import type { ConnectorsServiceDependencies } from "./dependencies.js"
import type {
  CheckConnectorConnectionHealthInput,
  CompleteConnectorSyncJobInput,
  ConnectorsService,
  ConnectorsServiceEffect,
  FetchConnectorArtifactInput,
  FetchConnectorArtifactResult,
  RecordConnectorConnectionHealthCheckInput,
  RecordFetchedConnectorArtifactInput,
  StartConnectorSyncJobInput,
  SyncConnectorConnectionInput,
} from "./types.js"
import {
  getConnectionRecordEffect,
  getExternalResourceRecordEffect,
  normalizeExternalArtifactKindEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
  normalizeSyncModeEffect,
  requireConnectionSyncableEffect,
} from "./validation.js"

type ConnectorProviderWorkflowOperations = Pick<
  ConnectorsService,
  | "completeSyncJobEffect"
  | "failSyncJobEffect"
  | "recordConnectionHealthCheckEffect"
  | "startSyncJobEffect"
> & {
  readonly recordFetchedArtifactAfterAccessEffect: (
    input: RecordFetchedConnectorArtifactInput
  ) => ConnectorsServiceEffect<FetchConnectorArtifactResult["artifact"]>
}

export type ConnectorProviderWorkflowOperationsResult = Pick<
  ConnectorsService,
  "checkConnectionHealthEffect" | "fetchArtifactEffect" | "syncConnectionEffect"
> & {
  readonly fetchArtifactAfterAccessEffect: (
    input: FetchConnectorArtifactInput
  ) => ConnectorsServiceEffect<FetchConnectorArtifactResult>
}

export function createConnectorProviderWorkflowOperations(
  dependencies: ConnectorsServiceDependencies,
  operations: ConnectorProviderWorkflowOperations
): ConnectorProviderWorkflowOperationsResult {
  const checkConnectionHealthEffect = Effect.fn("connectors.service.checkConnectionHealth")(
    function* (input: CheckConnectorConnectionHealthInput) {
      yield* requireConnectorActionAccessEffect({
        actionId: "connectors.connection.health_check",
        authorization: input.authorization,
        organizationId: input.organizationId,
        resourceType: "connector_connection",
      })

      const repository = yield* dependencies.resolveRepositoryEffect()
      const connection = yield* getConnectionRecordEffect(repository, input)
      const provider = yield* dependencies.resolveProviderEffect(connection.providerId)
      const health = yield* provider
        .checkHealthEffect({
          connection,
        })
        .pipe(
          Effect.catch((error) =>
            recordUnhealthyProviderResultEffect(operations, input, error).pipe(
              Effect.flatMap(() => Effect.fail(error))
            )
          )
        )

      return yield* operations.recordConnectionHealthCheckEffect({
        actor: input.actor,
        authorization: input.authorization,
        connectionId: connection.id,
        context: input.context,
        healthMessage: health.healthMessage,
        healthStatus: health.healthStatus,
        organizationId: connection.organizationId,
      })
    }
  )

  const syncConnectionEffect = Effect.fn("connectors.service.syncConnection")(function* (
    input: SyncConnectorConnectionInput
  ) {
    yield* requireConnectorActionAccessEffect({
      actionId: "connectors.sync.start",
      authorization: input.authorization,
      organizationId: input.organizationId,
      resourceType: "connector_sync_job",
    })

    const repository = yield* dependencies.resolveRepositoryEffect()
    const connection = yield* getConnectionRecordEffect(repository, input)
    yield* requireConnectionSyncableEffect(connection)

    const provider = yield* dependencies.resolveProviderEffect(connection.providerId)
    const mode = yield* normalizeSyncModeEffect(input.mode)
    const cursorKey =
      (yield* normalizeOptionalTextEffect("cursorKey", input.cursorKey)) ??
      provider.defaultCursorKey ??
      null
    const syncJob = yield* operations.startSyncJobEffect({
      actor: input.actor,
      authorization: input.authorization,
      connectionId: connection.id,
      context: input.context,
      cursorKey,
      metadata: input.metadata,
      mode,
      organizationId: connection.organizationId,
    } satisfies StartConnectorSyncJobInput)
    const cursor =
      cursorKey !== null && cursorKey.length > 0
        ? yield* readConnectorSyncCursorEffect(dependencies, {
            connectionId: connection.id,
            cursorKey,
            organizationId: connection.organizationId,
          })
        : null
    const syncResult = yield* provider
      .syncEffect({
        connection,
        cursor,
        cursorKey,
        mode,
      })
      .pipe(
        Effect.catch((error) =>
          operations
            .failSyncJobEffect({
              actor: input.actor,
              context: input.context,
              errorCode: error.code,
              errorMessage: error.message,
              metadata: createConnectorProviderRetryMetadata(error),
              organizationId: connection.organizationId,
              syncJobId: syncJob.id,
            })
            .pipe(Effect.flatMap(() => Effect.fail(error)))
        )
      )

    return yield* operations
      .completeSyncJobEffect({
        actor: input.actor,
        artifactCount: syncResult.artifactCount,
        context: input.context,
        cursor: syncResult.cursor,
        metadata: syncResult.metadata ?? input.metadata,
        organizationId: connection.organizationId,
        resources: syncResult.resources,
        syncJobId: syncJob.id,
        tombstoneMissingResources: shouldTombstoneMissingResources(mode, syncResult),
      } satisfies CompleteConnectorSyncJobInput)
      .pipe(
        Effect.catch((error: ConnectorsServiceError) =>
          failSyncJobAfterCompletionErrorEffect(operations, input, {
            error,
            organizationId: connection.organizationId,
            syncJobId: syncJob.id,
          })
        )
      )
  })

  const fetchArtifactEffect = Effect.fn("connectors.service.fetchArtifact")(function* (
    input: FetchConnectorArtifactInput
  ) {
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    yield* requireConnectorActionAccessEffect({
      actionId: "connectors.artifact.fetch",
      authorization: input.authorization,
      organizationId,
      resourceType: "connector_external_artifact",
    })

    return yield* fetchArtifactAfterAccessEffect(input)
  })

  const fetchArtifactAfterAccessEffect = Effect.fn("connectors.service.fetchArtifactAfterAccess")(
    function* (input: FetchConnectorArtifactInput) {
      const repository = yield* dependencies.resolveRepositoryEffect()
      const organizationId = yield* normalizeRequiredTextEffect(
        "organizationId",
        input.organizationId
      )
      const externalResourceId = yield* normalizeRequiredTextEffect(
        "externalResourceId",
        input.externalResourceId
      )
      const syncJobId = yield* normalizeOptionalTextEffect("syncJobId", input.syncJobId)
      const kind = yield* normalizeExternalArtifactKindEffect(input.kind ?? "source")

      const externalResource = yield* getExternalResourceRecordEffect(repository, {
        externalResourceId,
        organizationId,
      })
      const connection = yield* getConnectionRecordEffect(repository, {
        connectionId: externalResource.connectionId,
        organizationId: externalResource.organizationId,
      })
      yield* requireConnectionSyncableEffect(connection)
      if (externalResource.status === "deleted") {
        return yield* Effect.fail(
          new ConnectorsStateError({
            message: `Connector external resource ${externalResource.id} cannot be fetched while deleted.`,
            resourceId: externalResource.id,
            resourceType: "connector_external_resource",
            state: externalResource.status,
          })
        )
      }

      const provider = yield* dependencies.resolveProviderEffect(connection.providerId)
      const fetched = yield* provider
        .fetchArtifactEffect({
          connection,
          externalResource,
          kind,
        })
        .pipe(
          Effect.catch((error) =>
            recordFailedFetchedArtifactEffect(operations, input, error, {
              contentType: externalResource.mimeType ?? "application/octet-stream",
              externalResourceId: externalResource.id,
              originalFilename: externalResource.displayName,
              syncJobId,
            }).pipe(Effect.flatMap(() => Effect.fail(error)))
          )
        )
      if (fetched.byteSize > dependencies.maxArtifactBytes) {
        const error = new ConnectorsProviderError({
          code: "CONNECTOR_ARTIFACT_TOO_LARGE",
          message: `Connector artifact ${externalResource.providerResourceId} is ${fetched.byteSize} bytes, exceeding the ${dependencies.maxArtifactBytes} byte limit.`,
          operation: "fetch_artifact",
          providerId: connection.providerId,
          resourceId: externalResource.providerResourceId,
          retryable: false,
        })

        yield* recordFailedFetchedArtifactEffect(operations, input, error, {
          contentType: fetched.contentType,
          externalResourceId: externalResource.id,
          originalFilename: fetched.originalFilename ?? externalResource.displayName,
          syncJobId,
        })

        return yield* Effect.fail(error)
      }

      const artifact = yield* operations.recordFetchedArtifactAfterAccessEffect(
        toRecordFetchedArtifactInput(input, fetched, {
          externalResourceId: externalResource.id,
          kind,
          organizationId: externalResource.organizationId,
          syncJobId,
        })
      )

      return {
        artifact,
        contentBase64: fetched.contentBase64 ?? null,
        contentText: fetched.contentText ?? null,
      } satisfies FetchConnectorArtifactResult
    }
  )

  return {
    checkConnectionHealthEffect,
    fetchArtifactAfterAccessEffect,
    fetchArtifactEffect,
    syncConnectionEffect,
  }
}

function readConnectorSyncCursorEffect(
  dependencies: ConnectorsServiceDependencies,
  input: {
    readonly connectionId: string
    readonly cursorKey: string
    readonly organizationId: string
  }
): Effect.Effect<ConnectorSyncCursorRecord | null, ConnectorsRepositoryError> {
  return Effect.gen(function* () {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* repository.getConnectorSyncCursorEffect(input)
  })
}

function shouldTombstoneMissingResources(
  mode: SyncConnectorConnectionInput["mode"],
  syncResult: ConnectorProviderSyncResult
): boolean {
  if (mode !== "full") {
    return false
  }

  return readCompleteFlag(syncResult.cursor?.value) || readCompleteFlag(syncResult.metadata)
}

function readCompleteFlag(value: Readonly<Record<string, unknown>> | null | undefined): boolean {
  return value?.complete === true
}

function recordUnhealthyProviderResultEffect(
  operations: ConnectorProviderWorkflowOperations,
  input: CheckConnectorConnectionHealthInput,
  error: ConnectorsProviderError
) {
  return operations.recordConnectionHealthCheckEffect({
    actor: input.actor,
    authorization: input.authorization,
    connectionId: input.connectionId,
    context: input.context,
    healthMessage: error.message,
    healthStatus: "unhealthy",
    organizationId: input.organizationId,
  } satisfies RecordConnectorConnectionHealthCheckInput)
}

function recordFailedFetchedArtifactEffect(
  operations: ConnectorProviderWorkflowOperations,
  input: FetchConnectorArtifactInput,
  error: ConnectorsProviderError,
  defaults: {
    readonly contentType: string
    readonly externalResourceId: string
    readonly originalFilename: string
    readonly syncJobId: string | null
  }
) {
  return operations.recordFetchedArtifactAfterAccessEffect({
    actor: input.actor,
    authorization: input.authorization,
    byteSize: 0,
    contentType: defaults.contentType,
    context: input.context,
    errorCode: error.code,
    errorMessage: error.message,
    externalResourceId: defaults.externalResourceId,
    kind: input.kind ?? "source",
    metadata: createConnectorProviderRetryMetadata(error),
    organizationId: input.organizationId,
    originalFilename: defaults.originalFilename,
    status: "failed",
    syncJobId: defaults.syncJobId,
  } satisfies RecordFetchedConnectorArtifactInput)
}

function failSyncJobAfterCompletionErrorEffect(
  operations: ConnectorProviderWorkflowOperations,
  input: SyncConnectorConnectionInput,
  args: {
    readonly error: ConnectorsServiceError
    readonly organizationId: string
    readonly syncJobId: string
  }
): Effect.Effect<never, ConnectorsServiceError> {
  return operations
    .failSyncJobEffect({
      actor: input.actor,
      context: input.context,
      errorCode: syncCompletionFailureCode(args.error),
      errorMessage: args.error.message,
      metadata: {
        syncCompletionErrorType: errorTag(args.error),
        syncCompletionFailed: true,
      },
      organizationId: args.organizationId,
      syncJobId: args.syncJobId,
    })
    .pipe(
      Effect.matchEffect({
        onFailure: () => Effect.fail(args.error),
        onSuccess: () => Effect.fail(args.error),
      })
    )
}

function syncCompletionFailureCode(error: ConnectorsServiceError): string {
  switch (errorTag(error)) {
    case "ConnectorsAuditRecordError":
      return "CONNECTOR_SYNC_COMPLETION_AUDIT_FAILED"
    case "ConnectorsInputError":
      return "CONNECTOR_SYNC_COMPLETION_INVALID"
    case "ConnectorsRepositoryError":
      return "CONNECTOR_SYNC_COMPLETION_REPOSITORY_FAILED"
    default:
      return "CONNECTOR_SYNC_COMPLETION_FAILED"
  }
}

function errorTag(error: ConnectorsServiceError): string {
  const tag = (error as { readonly _tag?: unknown })._tag

  return typeof tag === "string" && tag.length > 0 ? tag : "UnknownConnectorError"
}

function toRecordFetchedArtifactInput(
  input: FetchConnectorArtifactInput,
  fetched: ConnectorProviderFetchedArtifact,
  defaults: {
    readonly externalResourceId: string
    readonly kind: NonNullable<FetchConnectorArtifactInput["kind"]>
    readonly organizationId: string
    readonly syncJobId: string | null
  }
): RecordFetchedConnectorArtifactInput {
  return {
    actor: input.actor,
    authorization: input.authorization,
    byteSize: fetched.byteSize,
    checksumSha256: fetched.checksumSha256,
    contentType: fetched.contentType,
    context: input.context,
    errorCode: fetched.errorCode,
    errorMessage: fetched.errorMessage,
    externalResourceId: defaults.externalResourceId,
    kind: fetched.kind ?? defaults.kind,
    metadata: fetched.metadata,
    organizationId: defaults.organizationId,
    originalFilename: fetched.originalFilename,
    providerVersion: fetched.providerVersion,
    status: fetched.status,
    syncJobId: defaults.syncJobId,
  }
}
