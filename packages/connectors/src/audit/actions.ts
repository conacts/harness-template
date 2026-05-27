export const connectorAuditActions = {
  artifactFetched: "connector.artifact.fetched",
  connectionCreated: "connector.connection.created",
  connectionHealthChecked: "connector.connection.health.checked",
  syncCompleted: "connector.sync.completed",
  syncFailed: "connector.sync.failed",
  syncStarted: "connector.sync.started",
} as const

export type ConnectorAuditAction =
  (typeof connectorAuditActions)[keyof typeof connectorAuditActions]
