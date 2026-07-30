import type { StorageProviderError } from "@repo/storage/core"

import { createConnectorArtifactOperations } from "./artifacts.js"
import { createConnectorConnectionOperations } from "./connections.js"
import { createCheckHealthEffect, createConnectorsServiceDependencies } from "./dependencies.js"
import { createConnectorMaterializationOperations } from "./materialization.js"
import { createConnectorProviderWorkflowOperations } from "./provider-workflows.js"
import { createConnectorSyncJobOperations } from "./sync-jobs.js"
import type { ConnectorsService, CreateConnectorsServiceOptions } from "./types.js"

export function createConnectorsService<ProviderError = StorageProviderError>(
  options: CreateConnectorsServiceOptions<ProviderError> = {}
): ConnectorsService {
  const dependencies = createConnectorsServiceDependencies(options)
  const artifactOperations = createConnectorArtifactOperations(dependencies)
  const connectionOperations = createConnectorConnectionOperations(dependencies)
  const syncJobOperations = createConnectorSyncJobOperations(dependencies)
  const providerWorkflowOperations = createConnectorProviderWorkflowOperations(dependencies, {
    completeSyncJobEffect: syncJobOperations.completeSyncJobEffect,
    failSyncJobEffect: syncJobOperations.failSyncJobEffect,
    recordConnectionHealthCheckEffect: connectionOperations.recordConnectionHealthCheckEffect,
    recordFetchedArtifactAfterAccessEffect:
      artifactOperations.recordFetchedArtifactAfterAccessEffect,
    startSyncJobEffect: syncJobOperations.startSyncJobEffect,
  })
  const materializationOperations = createConnectorMaterializationOperations(dependencies, {
    fetchArtifactAfterAccessEffect: providerWorkflowOperations.fetchArtifactAfterAccessEffect,
  })
  const {
    recordFetchedArtifactAfterAccessEffect: _recordFetchedArtifactAfterAccessEffect,
    ...publicArtifactOperations
  } = artifactOperations
  const {
    fetchArtifactAfterAccessEffect: _fetchArtifactAfterAccessEffect,
    ...publicProviderWorkflowOperations
  } = providerWorkflowOperations

  return {
    ...publicArtifactOperations,
    ...connectionOperations,
    ...materializationOperations,
    ...publicProviderWorkflowOperations,
    ...syncJobOperations,
    checkHealthEffect: createCheckHealthEffect(dependencies),
  }
}
