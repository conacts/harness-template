import type { ServiceMethodAccessClassifications } from "@repo/access"

import type { ConnectorActionId } from "./access.js"
import type { ConnectorsService } from "./types.js"

export const connectorServiceAccessClassifications = {
  checkConnectionHealthEffect: {
    actionIds: ["connectors.connection.health_check"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  checkHealthEffect: {
    allowedCallers: ["system readiness adapters", "package tests"],
    boundary: "diagnostic",
    constraint: "Diagnostic health only; it must not expose organization product state.",
    kind: "internal-port",
  },
  completeSyncJobEffect: {
    allowedCallers: ["connector provider workflow"],
    boundary: "workflow",
    constraint:
      "Only the provider workflow that authorized and started the sync may record its terminal state.",
    kind: "internal-port",
  },
  createConnectionEffect: {
    actionIds: ["connectors.connection.create"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  failSyncJobEffect: {
    allowedCallers: ["connector provider workflow"],
    boundary: "workflow",
    constraint:
      "Only the provider workflow that authorized and started the sync may record its terminal state.",
    kind: "internal-port",
  },
  fetchArtifactEffect: {
    actionIds: ["connectors.artifact.fetch"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  getConnectionEffect: {
    actionIds: ["connectors.connection.get"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  getExternalArtifactEffect: {
    allowedCallers: ["connector artifact orchestration", "package tests"],
    constraint:
      "The caller must authorize the enclosing connector action and preserve organization ownership.",
    kind: "resource-reader",
  },
  getExternalResourceEffect: {
    allowedCallers: ["connector artifact orchestration", "package tests"],
    constraint:
      "The caller must authorize the enclosing connector action and preserve organization ownership.",
    kind: "resource-reader",
  },
  getSyncJobEffect: {
    allowedCallers: ["connector provider workflow", "package tests"],
    constraint:
      "The caller must own the authorized sync workflow and preserve organization ownership.",
    kind: "resource-reader",
  },
  listConnectionsEffect: {
    actionIds: ["connectors.connection.list"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  listExternalArtifactsEffect: {
    allowedCallers: ["connector artifact orchestration", "package tests"],
    constraint:
      "The caller must authorize the enclosing connector action before exposing organization results.",
    kind: "resource-reader",
  },
  listExternalResourcesEffect: {
    actionIds: ["connectors.resources.list"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  materializeArtifactEffect: {
    actionIds: ["connectors.artifact.materialize"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  recordConnectionHealthCheckEffect: {
    actionIds: ["connectors.connection.health_check"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  recordFetchedArtifactEffect: {
    actionIds: ["connectors.artifact.fetch"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  startSyncJobEffect: {
    actionIds: ["connectors.sync.start"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  syncConnectionEffect: {
    actionIds: ["connectors.sync.start"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
} satisfies ServiceMethodAccessClassifications<ConnectorsService, ConnectorActionId>
