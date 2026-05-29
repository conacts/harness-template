import { createConnectorsService } from "@repo/connectors"

import {
  createConnectionEffect,
  getConnectionEffect,
  listConnectionsEffect,
  checkConnectionHealthEffect,
} from "./connections.js"
import { fetchArtifactEffect, materializeArtifactEffect } from "./external-artifacts.js"
import { listExternalResourcesEffect } from "./external-resources.js"
import {
  serializeConnectorConnection,
  serializeConnectorExternalArtifact,
  serializeConnectorExternalResource,
  serializeConnectorSyncJob,
} from "./serializers.js"
import { startSyncEffect } from "./sync-jobs.js"
import type { ConnectorsApiService, CreateConnectorsApiServiceOptions } from "./types.js"

export function createConnectorsApiService(
  options: CreateConnectorsApiServiceOptions = {}
): ConnectorsApiService {
  const connectors = options.connectors ?? createConnectorsService({ storage: options.storage })

  return {
    checkConnectionHealthEffect: (actor, input) =>
      checkConnectionHealthEffect(connectors, actor, input),
    createConnectionEffect: (actor, input) => createConnectionEffect(connectors, actor, input),
    fetchArtifactEffect: (actor, input) => fetchArtifactEffect(connectors, actor, input),
    materializeArtifactEffect: (actor, input) =>
      materializeArtifactEffect(connectors, actor, input),
    getConnectionEffect: (actor, input) => getConnectionEffect(connectors, actor, input),
    listConnectionsEffect: (actor, query) => listConnectionsEffect(connectors, actor, query),
    listExternalResourcesEffect: (actor, query) =>
      listExternalResourcesEffect(connectors, actor, query),
    startSyncEffect: (actor, input) => startSyncEffect(connectors, actor, input),
  }
}

export {
  serializeConnectorConnection,
  serializeConnectorExternalArtifact,
  serializeConnectorExternalResource,
  serializeConnectorSyncJob,
}
export type {
  ConnectorsApiService,
  ConnectorsApiServiceEffect,
  CreateConnectorsApiServiceOptions,
} from "./types.js"
