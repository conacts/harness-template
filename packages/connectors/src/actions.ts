import { defineAction, type ActionDefinition } from "@repo/actions"

import { connectorAuditActions } from "./audit/actions.js"

const documentVersionCreatedAuditAction = "document.version.created"

const connectorJourneyRequirement = {
  journeyId: "connectors.mock-materialization-evidence",
  mode: "api-live",
} as const

export const connectorActionManifest = [
  defineAction({
    auditExpectations: [{ action: connectorAuditActions.connectionCreated, outcomes: ["success"] }],
    id: "connectors.connection.create",
    journeyRequirements: [connectorJourneyRequirement],
    kind: "mutation",
    owner: "@repo/connectors",
    requiredPermissions: [{ permissions: ["create"], resource: "connector_connection" }],
    surfaces: [
      { operationId: "createConnectorConnection", type: "api" },
      { command: "connectors connections create", type: "cli" },
    ],
  }),
  defineAction({
    id: "connectors.connection.list",
    kind: "query",
    owner: "@repo/connectors",
    requiredPermissions: [{ permissions: ["read"], resource: "connector_connection" }],
    surfaces: [
      { operationId: "listConnectorConnections", type: "api" },
      { command: "connectors connections list", type: "cli" },
    ],
  }),
  defineAction({
    id: "connectors.connection.get",
    kind: "query",
    owner: "@repo/connectors",
    requiredPermissions: [{ permissions: ["read"], resource: "connector_connection" }],
    surfaces: [
      { operationId: "getConnectorConnection", type: "api" },
      { command: "connectors connections get", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [
      { action: connectorAuditActions.connectionHealthChecked, outcomes: ["success", "failure"] },
    ],
    id: "connectors.connection.health_check",
    kind: "mutation",
    owner: "@repo/connectors",
    requiredPermissions: [{ permissions: ["update"], resource: "connector_connection" }],
    surfaces: [
      { operationId: "checkConnectorConnectionHealth", type: "api" },
      { command: "connectors connections health-check", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [
      { action: connectorAuditActions.syncStarted, outcomes: ["success"] },
      { action: connectorAuditActions.syncCompleted, outcomes: ["success"] },
      { action: connectorAuditActions.syncFailed, outcomes: ["failure"] },
    ],
    id: "connectors.sync.start",
    journeyRequirements: [connectorJourneyRequirement],
    kind: "workflow",
    owner: "@repo/connectors",
    requiredPermissions: [
      { permissions: ["create"], resource: "connector_sync_job" },
      { permissions: ["create"], resource: "connector_external_resource" },
    ],
    surfaces: [
      { operationId: "startConnectorSync", type: "api" },
      { command: "connectors sync start", type: "cli" },
    ],
  }),
  defineAction({
    id: "connectors.resources.list",
    journeyRequirements: [connectorJourneyRequirement],
    kind: "query",
    owner: "@repo/connectors",
    requiredPermissions: [{ permissions: ["read"], resource: "connector_external_resource" }],
    surfaces: [
      { operationId: "listConnectorExternalResources", type: "api" },
      { command: "connectors resources list", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [
      { action: connectorAuditActions.artifactFetched, outcomes: ["success", "failure"] },
    ],
    id: "connectors.artifact.fetch",
    journeyRequirements: [connectorJourneyRequirement],
    kind: "mutation",
    owner: "@repo/connectors",
    requiredPermissions: [{ permissions: ["create"], resource: "connector_external_artifact" }],
    surfaces: [
      { operationId: "fetchConnectorArtifact", type: "api" },
      { command: "connectors artifacts fetch", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [
      { action: connectorAuditActions.artifactFetched, outcomes: ["success", "failure"] },
      { action: documentVersionCreatedAuditAction, outcomes: ["success"] },
    ],
    id: "connectors.artifact.materialize",
    journeyRequirements: [connectorJourneyRequirement],
    kind: "mutation",
    owner: "@repo/connectors",
    requiredPermissions: [
      { permissions: ["create"], resource: "connector_external_artifact" },
      { permissions: ["create"], resource: "document_version" },
      { permissions: ["create"], resource: "storage_object" },
    ],
    surfaces: [
      { operationId: "materializeConnectorArtifact", type: "api" },
      { command: "connectors artifacts materialize", type: "cli" },
    ],
  }),
] satisfies readonly ActionDefinition[]
