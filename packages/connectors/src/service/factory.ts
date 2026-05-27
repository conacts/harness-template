import { createConnectorArtifactOperations } from "./artifacts.js"
import { createConnectorConnectionOperations } from "./connections.js"
import { createCheckHealthEffect, createConnectorsServiceDependencies } from "./dependencies.js"
import { createConnectorMaterializationOperations } from "./materialization.js"
import { createConnectorProviderWorkflowOperations } from "./provider-workflows.js"
import { createConnectorSyncJobOperations } from "./sync-jobs.js"
import type { ConnectorsService, CreateConnectorsServiceOptions } from "./types.js"

export function createConnectorsService(
  options: CreateConnectorsServiceOptions = {}
): ConnectorsService {
  const dependencies = createConnectorsServiceDependencies(options)
  const artifactOperations = createConnectorArtifactOperations(dependencies)
  const connectionOperations = createConnectorConnectionOperations(dependencies)
  const syncJobOperations = createConnectorSyncJobOperations(dependencies)
  const providerWorkflowOperations = createConnectorProviderWorkflowOperations(dependencies, {
    completeSyncJobEffect: syncJobOperations.completeSyncJobEffect,
    failSyncJobEffect: syncJobOperations.failSyncJobEffect,
    recordConnectionHealthCheckEffect: connectionOperations.recordConnectionHealthCheckEffect,
    recordFetchedArtifactEffect: artifactOperations.recordFetchedArtifactEffect,
    startSyncJobEffect: syncJobOperations.startSyncJobEffect,
  })
  const materializationOperations = createConnectorMaterializationOperations(dependencies, {
    fetchArtifactEffect: providerWorkflowOperations.fetchArtifactEffect,
  })

  return {
    ...artifactOperations,
    ...connectionOperations,
    ...materializationOperations,
    ...providerWorkflowOperations,
    ...syncJobOperations,
    checkHealthEffect: createCheckHealthEffect(dependencies),
  }
}
