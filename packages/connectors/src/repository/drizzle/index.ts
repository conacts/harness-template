import type { ConnectorsDatabase, ConnectorsRepository } from "../types.js"
import { createDrizzleConnectorConnectionRepository } from "./connections.js"
import { createDrizzleConnectorSyncCursorRepository } from "./cursors.js"
import { createDrizzleConnectorExternalArtifactRepository } from "./external-artifacts.js"
import { createDrizzleConnectorExternalResourceRepository } from "./external-resources.js"
import { createDrizzleConnectorSyncJobRepository } from "./sync-jobs.js"

export function createDrizzleConnectorsRepository(
  database: ConnectorsDatabase
): ConnectorsRepository {
  return {
    ...createDrizzleConnectorConnectionRepository(database),
    ...createDrizzleConnectorExternalArtifactRepository(database),
    ...createDrizzleConnectorExternalResourceRepository(database),
    ...createDrizzleConnectorSyncCursorRepository(database),
    ...createDrizzleConnectorSyncJobRepository(database),
  }
}
