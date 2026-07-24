import { defineAction, type ActionDefinition } from "@repo/actions"

import { connectorAuditActions } from "./audit/actions.js"

const documentVersionCreatedAuditAction = "document.version.created"
const connectorAuditRecorderPath = "packages/connectors/src/audit/recorders.ts"
const connectorIntegrationTestPath = "packages/connectors/src/service.int.test.ts"
const connectorArtifactUnitTestPath = "packages/connectors/src/service/artifacts.unit.test.ts"
const connectorConnectionUnitTestPath = "packages/connectors/src/service/connections.unit.test.ts"
const connectorSyncUnitTestPath = "packages/connectors/src/service/sync-jobs.unit.test.ts"

const connectorJourneyRequirement = {
  journeyId: "connectors.mock-materialization-evidence",
  mode: "api-live",
} as const

export const connectorActionManifest = [
  defineAction({
    auditExpectations: [
      {
        action: connectorAuditActions.connectionCreated,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: [connectorAuditRecorderPath],
          servicePaths: ["packages/connectors/src/service/connections.ts"],
          tests: [{ kind: "rollback", path: connectorIntegrationTestPath }],
        },
      },
    ],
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
      {
        action: connectorAuditActions.connectionHealthChecked,
        outcomes: ["success", "failure"],
        proof: {
          auditRecorderPaths: [connectorAuditRecorderPath],
          servicePaths: ["packages/connectors/src/service/connections.ts"],
          tests: [{ kind: "unit", path: connectorConnectionUnitTestPath }],
        },
      },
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
      {
        action: connectorAuditActions.syncStarted,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: [connectorAuditRecorderPath],
          servicePaths: ["packages/connectors/src/service/sync-jobs.ts"],
          tests: [],
        },
      },
      {
        action: connectorAuditActions.syncCompleted,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: [connectorAuditRecorderPath],
          servicePaths: ["packages/connectors/src/service/sync-jobs.ts"],
          tests: [
            { kind: "rollback", path: connectorIntegrationTestPath },
            { kind: "unit", path: connectorSyncUnitTestPath },
          ],
        },
      },
      {
        action: connectorAuditActions.syncFailed,
        outcomes: ["failure"],
        proof: {
          auditRecorderPaths: [connectorAuditRecorderPath],
          servicePaths: ["packages/connectors/src/service/sync-jobs.ts"],
          tests: [],
        },
      },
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
      {
        action: connectorAuditActions.artifactFetched,
        outcomes: ["success", "failure"],
        proof: {
          auditRecorderPaths: [connectorAuditRecorderPath],
          servicePaths: ["packages/connectors/src/service/artifacts.ts"],
          tests: [{ kind: "unit", path: connectorArtifactUnitTestPath }],
        },
      },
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
      {
        action: connectorAuditActions.artifactFetched,
        outcomes: ["success", "failure"],
        proof: {
          auditRecorderPaths: [connectorAuditRecorderPath],
          servicePaths: [
            "packages/connectors/src/service/artifacts.ts",
            "packages/connectors/src/service/materialization.ts",
          ],
          tests: [{ kind: "unit", path: connectorArtifactUnitTestPath }],
        },
      },
      {
        action: documentVersionCreatedAuditAction,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: ["packages/documents/src/audit/recorders.ts"],
          exceptionReason:
            "Connector materialization delegates document-version creation and its audit event to @repo/documents; the connector transaction cannot prove cross-package rollback for that delegated lifecycle.",
          servicePaths: [
            "packages/connectors/src/service/materialization.ts",
            "packages/documents/src/service/versions.ts",
          ],
          tests: [],
        },
      },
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
