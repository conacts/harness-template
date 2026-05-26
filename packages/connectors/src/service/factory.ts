import { createConnectorArtifactOperations } from "./artifacts.js"
import { createConnectorConnectionOperations } from "./connections.js"
import { createCheckHealthEffect, createConnectorsServiceDependencies } from "./dependencies.js"
import { createConnectorSyncJobOperations } from "./sync-jobs.js"
import type { ConnectorsService, CreateConnectorsServiceOptions } from "./types.js"

export function createConnectorsService(
  options: CreateConnectorsServiceOptions = {}
): ConnectorsService {
  const dependencies = createConnectorsServiceDependencies(options)

  return {
    ...createConnectorArtifactOperations(dependencies),
    ...createConnectorConnectionOperations(dependencies),
    ...createConnectorSyncJobOperations(dependencies),
    checkHealthEffect: createCheckHealthEffect(dependencies),
  }
}
