export const connectorProviderIdValues = ["mock", "google_drive"] as const
export const connectorCredentialRefTypeValues = [
  "better_auth_account",
  "credential_vault",
  "test_fixture",
] as const
export const connectorConnectionStatusValues = [
  "pending",
  "active",
  "unhealthy",
  "disabled",
  "deleted",
] as const
export const connectorConnectionHealthStatusValues = ["unknown", "healthy", "unhealthy"] as const
export const connectorSyncJobStatusValues = ["running", "completed", "failed", "canceled"] as const
export const connectorSyncModeValues = ["incremental", "full"] as const
export const connectorExternalResourceStatusValues = ["active", "deleted", "unavailable"] as const
export const connectorExternalArtifactStatusValues = ["available", "failed", "deleted"] as const
export const connectorExternalArtifactKindValues = ["source", "export", "metadata"] as const
export const connectorRematerializationPolicyValues = ["create_new_version"] as const

export type ConnectorProviderId = (typeof connectorProviderIdValues)[number]
export type ConnectorCredentialRefType = (typeof connectorCredentialRefTypeValues)[number]
export type ConnectorConnectionStatus = (typeof connectorConnectionStatusValues)[number]
export type ConnectorConnectionHealthStatus = (typeof connectorConnectionHealthStatusValues)[number]
export type ConnectorSyncJobStatus = (typeof connectorSyncJobStatusValues)[number]
export type ConnectorSyncMode = (typeof connectorSyncModeValues)[number]
export type ConnectorExternalResourceStatus = (typeof connectorExternalResourceStatusValues)[number]
export type ConnectorExternalArtifactStatus = (typeof connectorExternalArtifactStatusValues)[number]
export type ConnectorExternalArtifactKind = (typeof connectorExternalArtifactKindValues)[number]
export type ConnectorRematerializationPolicy =
  (typeof connectorRematerializationPolicyValues)[number]
export type ConnectorJsonObject = Readonly<Record<string, unknown>>
