import type {
  ConnectorConnectionHealthStatus,
  ConnectorExternalArtifactKind,
  ConnectorExternalArtifactStatus,
  ConnectorJsonObject,
  ConnectorProviderId,
  ConnectorSyncMode,
} from "../connectors.js"
import type { ConnectorsProviderError } from "../errors.js"
import type {
  ConnectorConnectionRecord,
  ConnectorExternalResourceRecord,
  ConnectorSyncCursorRecord,
} from "../repository/index.js"
import type { SyncConnectorExternalResourceInput } from "../service/types.js"
import type { Effect } from "effect"

export type ConnectorProviderOperation = "fetch_artifact" | "health" | "resolve" | "sync"

export type ConnectorProviderHealthCheckResult = {
  readonly healthMessage?: string | null
  readonly healthStatus: Extract<ConnectorConnectionHealthStatus, "healthy" | "unhealthy">
}

export type ConnectorProviderSyncInput = {
  readonly connection: ConnectorConnectionRecord
  readonly cursor: ConnectorSyncCursorRecord | null
  readonly cursorKey: string | null
  readonly mode: ConnectorSyncMode
}

export type ConnectorProviderSyncResult = {
  readonly artifactCount?: number
  readonly cursor?: {
    readonly key: string
    readonly value: ConnectorJsonObject | null
  } | null
  readonly metadata?: ConnectorJsonObject | null
  readonly resources: readonly SyncConnectorExternalResourceInput[]
}

export type ConnectorProviderFetchArtifactInput = {
  readonly connection: ConnectorConnectionRecord
  readonly externalResource: ConnectorExternalResourceRecord
  readonly kind: ConnectorExternalArtifactKind
}

export type ConnectorProviderFetchedArtifact = {
  readonly byteSize: number
  readonly checksumSha256?: string | null
  readonly contentBase64?: string | null
  readonly contentText?: string | null
  readonly contentType: string
  readonly errorCode?: string | null
  readonly errorMessage?: string | null
  readonly kind?: ConnectorExternalArtifactKind
  readonly metadata?: ConnectorJsonObject | null
  readonly originalFilename?: string | null
  readonly providerVersion?: string | null
  readonly status?: ConnectorExternalArtifactStatus
}

export type ConnectorProviderDefinition = {
  readonly checkHealthEffect: (
    input: ConnectorProviderHealthCheckInput
  ) => Effect.Effect<ConnectorProviderHealthCheckResult, ConnectorsProviderError>
  readonly defaultCursorKey?: string
  readonly displayName: string
  readonly fetchArtifactEffect: (
    input: ConnectorProviderFetchArtifactInput
  ) => Effect.Effect<ConnectorProviderFetchedArtifact, ConnectorsProviderError>
  readonly id: ConnectorProviderId
  readonly syncEffect: (
    input: ConnectorProviderSyncInput
  ) => Effect.Effect<ConnectorProviderSyncResult, ConnectorsProviderError>
}

export type ConnectorProviderHealthCheckInput = {
  readonly connection: ConnectorConnectionRecord
}
