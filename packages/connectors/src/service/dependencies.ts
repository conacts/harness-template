import { createAuditService, type AuditService } from "@repo/audit"
import { Effect } from "effect"

import type { ConnectorProviderId } from "../connectors.js"
import { ConnectorsProviderError, ConnectorsRepositoryError } from "../errors.js"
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
  readonly now: () => Date
  readonly packageName: string
  readonly resolveProviderEffect: (
    providerId: ConnectorProviderId
  ) => Effect.Effect<ConnectorProviderDefinition, ConnectorsProviderError>
  readonly resolveRepositoryEffect: () => Effect.Effect<
    ConnectorsRepository,
    ConnectorsRepositoryError
  >
  readonly runLifecycleTransactionEffect: RunConnectorLifecycleTransactionEffect
}

export function createConnectorsServiceDependencies(
  options: CreateConnectorsServiceOptions = {}
): ConnectorsServiceDependencies {
  const getRepository = options.getRepository
  const auditService = options.audit ?? createAuditService()
  const providerRegistry = createConnectorProviderRegistry({
    providers: options.providers,
  })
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

  return {
    auditService,
    createArtifactId: options.createArtifactId ?? createConnectorExternalArtifactId,
    createConnectionId: options.createConnectionId ?? createConnectorConnectionId,
    createCursorId: options.createCursorId ?? createConnectorSyncCursorId,
    createExternalResourceId: options.createExternalResourceId ?? createConnectorExternalResourceId,
    createSyncJobId: options.createSyncJobId ?? createConnectorSyncJobId,
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/connectors",
    resolveProviderEffect: providerRegistry.getProviderEffect,
    resolveRepositoryEffect,
    runLifecycleTransactionEffect: createConnectorLifecycleTransactionRunner({
      auditService,
      resolveRepositoryEffect,
      useDefaultTransaction: !options.audit && !getRepository,
    }),
  }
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
