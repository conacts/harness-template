import { createAuditService, type AuditService } from "@repo/audit"
import type { DocumentsService } from "@repo/documents"
import type { StorageService } from "@repo/storage"
import { Effect } from "effect"

import type { ConnectorProviderId } from "../connectors.js"
import {
  ConnectorsMaterializationError,
  ConnectorsProviderError,
  ConnectorsRepositoryError,
} from "../errors.js"
import {
  createConnectorProviderRegistry,
  type ConnectorProviderDefinition,
} from "../providers/index.js"
import {
  createDefaultConnectorsRepositoryEffect,
  type ConnectorsRepository,
} from "../repository/index.js"
import {
  createConnectorConnectionId,
  createConnectorExternalArtifactId,
  createConnectorExternalResourceId,
  createConnectorSyncCursorId,
  createConnectorSyncJobId,
} from "./ids.js"
import {
  createConnectorLifecycleTransactionRunner,
  type RunConnectorLifecycleTransactionEffect,
} from "./transactions/index.js"
import type {
  ConnectorsHealth,
  ConnectorsService,
  CreateConnectorsServiceOptions,
} from "./types.js"

export type ConnectorsServiceDependencies = {
  readonly auditService: AuditService
  readonly createArtifactId: () => string
  readonly createConnectionId: () => string
  readonly createCursorId: () => string
  readonly createExternalResourceId: () => string
  readonly createSyncJobId: () => string
  readonly maxArtifactBytes: number
  readonly now: () => Date
  readonly packageName: string
  readonly resolveDocumentsServiceEffect: () => Effect.Effect<
    DocumentsService,
    ConnectorsMaterializationError
  >
  readonly resolveProviderEffect: (
    providerId: ConnectorProviderId
  ) => Effect.Effect<ConnectorProviderDefinition, ConnectorsProviderError>
  readonly resolveRepositoryEffect: () => Effect.Effect<
    ConnectorsRepository,
    ConnectorsRepositoryError
  >
  readonly resolveStorageServiceEffect: () => Effect.Effect<
    StorageService,
    ConnectorsMaterializationError
  >
  readonly runLifecycleTransactionEffect: RunConnectorLifecycleTransactionEffect
}

const defaultConnectorMaxArtifactBytes = 25 * 1024 * 1024

export function createConnectorsServiceDependencies(
  options: CreateConnectorsServiceOptions = {}
): ConnectorsServiceDependencies {
  const getRepository = options.getRepository
  const auditService = options.audit ?? createAuditService()
  const providerRegistry = createConnectorProviderRegistry({
    providers: options.providers,
  })
  const resolveDocumentsServiceEffect = Effect.fn("connectors.service.resolveDocumentsService")(
    function* () {
      if (options.documents) {
        return options.documents
      }

      return yield* Effect.tryPromise({
        try: async () => {
          const { createDocumentsService } = await import("@repo/documents")

          return createDocumentsService({
            persistenceMode: "database",
            storage: options.storage,
          })
        },
        catch: (cause) =>
          new ConnectorsMaterializationError({
            cause,
            operation: "resolveDocumentsService",
          }),
      })
    }
  )
  const resolveRepositoryEffect = Effect.fn("connectors.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultConnectorsRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "resolveConnectorsRepository",
        }),
    })
  })
  const resolveStorageServiceEffect = Effect.fn("connectors.service.resolveStorageService")(
    function* () {
      if (options.storage) {
        return options.storage
      }

      return yield* Effect.tryPromise({
        try: async () => {
          const { createStorageService } = await import("@repo/storage")

          return createStorageService()
        },
        catch: (cause) =>
          new ConnectorsMaterializationError({
            cause,
            operation: "resolveStorageService",
          }),
      })
    }
  )

  return {
    auditService,
    createArtifactId: options.createArtifactId ?? createConnectorExternalArtifactId,
    createConnectionId: options.createConnectionId ?? createConnectorConnectionId,
    createCursorId: options.createCursorId ?? createConnectorSyncCursorId,
    createExternalResourceId: options.createExternalResourceId ?? createConnectorExternalResourceId,
    createSyncJobId: options.createSyncJobId ?? createConnectorSyncJobId,
    maxArtifactBytes: normalizeMaxArtifactBytes(options.maxArtifactBytes),
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/connectors",
    resolveDocumentsServiceEffect,
    resolveProviderEffect: providerRegistry.getProviderEffect,
    resolveRepositoryEffect,
    resolveStorageServiceEffect,
    runLifecycleTransactionEffect: createConnectorLifecycleTransactionRunner({
      auditService,
      resolveRepositoryEffect,
      useDefaultTransaction: !options.audit && !getRepository,
    }),
  }
}

function normalizeMaxArtifactBytes(value: number | undefined): number {
  const maxArtifactBytes = value ?? defaultConnectorMaxArtifactBytes

  if (!Number.isSafeInteger(maxArtifactBytes) || maxArtifactBytes < 1) {
    throw new TypeError("Connector maxArtifactBytes must be a positive safe integer.")
  }

  return maxArtifactBytes
}

export function createCheckHealthEffect(
  dependencies: ConnectorsServiceDependencies
): ConnectorsService["checkHealthEffect"] {
  return Effect.fn("connectors.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName: dependencies.packageName,
    } satisfies ConnectorsHealth)
  )
}
