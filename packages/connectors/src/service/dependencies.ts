import { createAuditService } from "@repo/audit"
import type { DocumentsService } from "@repo/documents"
import type { StorageProviderError, StorageService } from "@repo/storage/core"
import { Effect } from "effect"

import type { ConnectorProviderId } from "../connectors.js"
import {
  ConnectorsMaterializationError,
  type ConnectorsProviderError,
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
    StorageService<unknown>,
    ConnectorsMaterializationError
  >
  readonly runLifecycleTransactionEffect: RunConnectorLifecycleTransactionEffect
}

const defaultConnectorMaxArtifactBytes = 25 * 1024 * 1024

export function createConnectorsServiceDependencies<ProviderError = StorageProviderError>(
  options: CreateConnectorsServiceOptions<ProviderError> = {}
): ConnectorsServiceDependencies {
  validateConnectorsPersistenceOptions(options)

  const persistenceMode = options.persistenceMode ?? "database"
  const getRepository = persistenceMode === "database" ? undefined : options.getRepository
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
          const { createStorageService } = await import("@repo/storage/core")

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
  const runLifecycleTransactionEffect = (() => {
    switch (options.persistenceMode) {
      case undefined:
      case "database":
        return createConnectorLifecycleTransactionRunner({
          mode: "database",
        })
      case "direct":
        return createConnectorLifecycleTransactionRunner({
          auditService: options.audit ?? createAuditService(),
          mode: "direct",
          resolveRepositoryEffect,
        })
      case "custom-transaction":
        return createConnectorLifecycleTransactionRunner({
          mode: "custom-transaction",
          runLifecycleTransactionEffect: options.runLifecycleTransactionEffect,
        })
    }
  })()

  return {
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
    runLifecycleTransactionEffect,
  }
}

type ConnectorsPersistenceOptionsValidationInput = {
  readonly audit?: unknown
  readonly getRepository?: unknown
  readonly persistenceMode?: unknown
  readonly runLifecycleTransactionEffect?: unknown
}

function validateConnectorsPersistenceOptions(
  options: ConnectorsPersistenceOptionsValidationInput
): void {
  const persistenceMode = options.persistenceMode

  switch (persistenceMode) {
    case undefined:
    case "database":
      if (
        options.audit !== undefined ||
        options.getRepository !== undefined ||
        options.runLifecycleTransactionEffect !== undefined
      ) {
        throw new TypeError(
          "Connectors database persistence does not accept audit, repository, or lifecycle transaction runner overrides. Select direct or custom-transaction persistence explicitly."
        )
      }
      return
    case "direct":
      if (options.runLifecycleTransactionEffect !== undefined) {
        throw new TypeError(
          "Connectors direct persistence does not accept a lifecycle transaction runner. Select custom-transaction persistence explicitly."
        )
      }
      if (options.getRepository !== undefined && typeof options.getRepository !== "function") {
        throw new TypeError(
          "Connectors direct persistence getRepository must be a repository resolver function."
        )
      }
      return
    case "custom-transaction":
      if (options.audit !== undefined) {
        throw new TypeError(
          "Connectors custom-transaction persistence does not accept an audit override. The lifecycle transaction runner must provide its transaction-scoped audit service."
        )
      }
      if (typeof options.runLifecycleTransactionEffect !== "function") {
        throw new TypeError(
          "Connectors custom-transaction persistence requires runLifecycleTransactionEffect."
        )
      }
      if (typeof options.getRepository !== "function") {
        throw new TypeError(
          "Connectors custom-transaction persistence requires getRepository for root reads outside lifecycle transactions."
        )
      }
      return
    default:
      throw new TypeError(`Unsupported Connectors persistence mode: ${String(persistenceMode)}.`)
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
