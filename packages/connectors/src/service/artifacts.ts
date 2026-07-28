import { Effect } from "effect"

import { recordConnectorArtifactFetchedAuditEffect } from "../audit/index.js"
import { ConnectorsInputError, ConnectorsStateError } from "../errors.js"
import type {
  ConnectorExternalArtifactRecord,
  ConnectorExternalResourceRecord,
  ConnectorsRepository,
} from "../repository/index.js"
import { requireConnectorActionAccessEffect } from "./access.js"
import type { ConnectorsServiceDependencies } from "./dependencies.js"
import type {
  ConnectorsService,
  ConnectorsServiceEffect,
  GetConnectorExternalArtifactInput,
  GetConnectorExternalResourceInput,
  ListConnectorExternalArtifactsInput,
  ListConnectorExternalResourcesInput,
  RecordFetchedConnectorArtifactInput,
} from "./types.js"
import {
  getExternalArtifactRecordEffect,
  getExternalResourceRecordEffect,
  getSyncJobRecordEffect,
  normalizeExternalArtifactKindEffect,
  normalizeExternalArtifactStatusEffect,
  normalizeExternalResourceStatusEffect,
  normalizeLimitEffect,
  normalizeMetadataJsonEffect,
  normalizeOptionalTextEffect,
  normalizeProviderIdEffect,
  normalizeRequiredByteSizeEffect,
  normalizeRequiredTextEffect,
} from "./validation.js"

type ConnectorArtifactPublicOperations = Pick<
  ConnectorsService,
  | "getExternalArtifactEffect"
  | "getExternalResourceEffect"
  | "listExternalArtifactsEffect"
  | "listExternalResourcesEffect"
  | "recordFetchedArtifactEffect"
>

export type ConnectorArtifactOperations = ConnectorArtifactPublicOperations & {
  readonly recordFetchedArtifactAfterAccessEffect: (
    input: RecordFetchedConnectorArtifactInput
  ) => ConnectorsServiceEffect<ConnectorExternalArtifactRecord>
}

export function createConnectorArtifactOperations(
  dependencies: ConnectorsServiceDependencies
): ConnectorArtifactOperations {
  const getExternalResourceEffect = Effect.fn("connectors.service.getExternalResource")(function* (
    input: GetConnectorExternalResourceInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* getExternalResourceRecordEffect(repository, input)
  })

  const listExternalResourcesEffect = Effect.fn("connectors.service.listExternalResources")(
    function* (input: ListConnectorExternalResourcesInput) {
      const repository = yield* dependencies.resolveRepositoryEffect()
      const organizationId = yield* normalizeRequiredTextEffect(
        "organizationId",
        input.organizationId
      )
      const connectionId = yield* normalizeOptionalTextEffect("connectionId", input.connectionId)
      const providerId =
        input.providerId === undefined
          ? undefined
          : yield* normalizeProviderIdEffect(input.providerId)
      const status =
        input.status === undefined
          ? undefined
          : yield* normalizeExternalResourceStatusEffect(input.status)
      const limit = yield* normalizeLimitEffect(input.limit)

      yield* requireConnectorActionAccessEffect({
        actionId: "connectors.resources.list",
        authorization: input.authorization,
        organizationId,
        resourceType: "connector_external_resource",
      })

      return yield* repository.listConnectorExternalResourcesEffect({
        connectionId: connectionId ?? undefined,
        limit,
        organizationId,
        providerId,
        status,
      })
    }
  )

  const recordFetchedArtifactAfterAccessEffect = Effect.fn(
    "connectors.service.recordFetchedArtifactAfterAccess"
  )((input: RecordFetchedConnectorArtifactInput) =>
    recordFetchedArtifactWithAccessPolicyEffect(dependencies, input, {
      authorizeFetchAction: false,
    })
  )

  const recordFetchedArtifactEffect = Effect.fn("connectors.service.recordFetchedArtifact")(
    (input: RecordFetchedConnectorArtifactInput) =>
      recordFetchedArtifactWithAccessPolicyEffect(dependencies, input, {
        authorizeFetchAction: true,
      })
  )

  const getExternalArtifactEffect = Effect.fn("connectors.service.getExternalArtifact")(function* (
    input: GetConnectorExternalArtifactInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* getExternalArtifactRecordEffect(repository, input)
  })

  const listExternalArtifactsEffect = Effect.fn("connectors.service.listExternalArtifacts")(
    function* (input: ListConnectorExternalArtifactsInput) {
      const repository = yield* dependencies.resolveRepositoryEffect()
      const organizationId = yield* normalizeRequiredTextEffect(
        "organizationId",
        input.organizationId
      )
      const connectionId = yield* normalizeOptionalTextEffect("connectionId", input.connectionId)
      const externalResourceId = yield* normalizeOptionalTextEffect(
        "externalResourceId",
        input.externalResourceId
      )
      const syncJobId = yield* normalizeOptionalTextEffect("syncJobId", input.syncJobId)
      const limit = yield* normalizeLimitEffect(input.limit)

      return yield* repository.listConnectorExternalArtifactsEffect({
        connectionId: connectionId ?? undefined,
        externalResourceId: externalResourceId ?? undefined,
        limit,
        organizationId,
        syncJobId: syncJobId ?? undefined,
      })
    }
  )

  return {
    getExternalArtifactEffect,
    getExternalResourceEffect,
    listExternalArtifactsEffect,
    listExternalResourcesEffect,
    recordFetchedArtifactAfterAccessEffect,
    recordFetchedArtifactEffect,
  }
}

function recordFetchedArtifactWithAccessPolicyEffect(
  dependencies: ConnectorsServiceDependencies,
  input: RecordFetchedConnectorArtifactInput,
  options: {
    readonly authorizeFetchAction: boolean
  }
) {
  return Effect.gen(function* () {
    const fetchedAt = dependencies.now()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const externalResourceId = yield* normalizeRequiredTextEffect(
      "externalResourceId",
      input.externalResourceId
    )
    const syncJobId = yield* normalizeOptionalTextEffect("syncJobId", input.syncJobId)
    const status = yield* normalizeExternalArtifactStatusEffect(input.status)
    const errorMessage = yield* normalizeOptionalTextEffect("errorMessage", input.errorMessage)
    const errorCode = yield* normalizeOptionalTextEffect("errorCode", input.errorCode)

    if (status === "failed" && (errorMessage === null || errorMessage.length === 0)) {
      return yield* Effect.fail(
        new ConnectorsInputError({
          field: "errorMessage",
          message: "Connector errorMessage is required when artifact status is failed.",
        })
      )
    }

    const contentType = yield* normalizeRequiredTextEffect("contentType", input.contentType)
    const originalFilename = yield* normalizeOptionalTextEffect(
      "originalFilename",
      input.originalFilename
    )
    const checksumSha256 = yield* normalizeOptionalTextEffect(
      "checksumSha256",
      input.checksumSha256
    )
    const providerVersion = yield* normalizeOptionalTextEffect(
      "providerVersion",
      input.providerVersion
    )
    const kind = yield* normalizeExternalArtifactKindEffect(input.kind)
    const byteSize = yield* normalizeRequiredByteSizeEffect("byteSize", input.byteSize)
    const metadataJson = yield* normalizeMetadataJsonEffect("metadata", input.metadata)

    if (options.authorizeFetchAction) {
      yield* requireConnectorActionAccessEffect({
        actionId: "connectors.artifact.fetch",
        authorization: input.authorization,
        organizationId,
        resourceType: "connector_external_artifact",
      })
    }

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const resource = yield* getExternalResourceRecordEffect(repository, {
          externalResourceId,
          organizationId,
        })

        if (syncJobId !== null && syncJobId.length > 0) {
          yield* assertSyncJobCanRecordArtifactEffect(repository, {
            resource,
            organizationId,
            syncJobId,
          })
        }

        const artifact = yield* repository.createConnectorExternalArtifactEffect({
          byteSize,
          checksumSha256,
          connectionId: resource.connectionId,
          contentType,
          createdAt: fetchedAt,
          errorCode,
          errorMessage,
          externalResourceId: resource.id,
          fetchedAt,
          id: yield* normalizeRequiredTextEffect("artifactId", dependencies.createArtifactId()),
          kind,
          metadataJson,
          organizationId: resource.organizationId,
          originalFilename,
          providerId: resource.providerId,
          providerVersion,
          status,
          syncJobId,
          updatedAt: fetchedAt,
        })

        yield* recordConnectorArtifactFetchedAuditEffect(auditService, {
          actor: input.actor,
          artifact,
          context: input.context,
        })

        return artifact
      })
    )
  })
}

const assertSyncJobCanRecordArtifactEffect = Effect.fn(
  "connectors.service.assertSyncJobCanRecordArtifact"
)(function* (
  repository: ConnectorsRepository,
  input: {
    readonly organizationId: string
    readonly resource: ConnectorExternalResourceRecord
    readonly syncJobId: string
  }
) {
  const syncJob = yield* getSyncJobRecordEffect(repository, {
    organizationId: input.organizationId,
    syncJobId: input.syncJobId,
  })

  if (syncJob.connectionId !== input.resource.connectionId) {
    return yield* Effect.fail(
      new ConnectorsStateError({
        message: "Connector artifact sync job belongs to a different connection.",
        resourceId: syncJob.id,
        resourceType: "connector_sync_job",
        state: syncJob.status,
      })
    )
  }

  if (syncJob.status !== "running") {
    return yield* Effect.fail(
      new ConnectorsStateError({
        message: "Connector artifact sync job must be running to record fetched artifacts.",
        resourceId: syncJob.id,
        resourceType: "connector_sync_job",
        state: syncJob.status,
      })
    )
  }

  return syncJob
})
