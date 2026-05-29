import type { ApiActorContext } from "@repo/auth"
import type { ConnectorsService } from "@repo/connectors"
import type { StorageService } from "@repo/storage"
import type { Effect } from "effect"

import type { ConnectorsApiServiceError } from "../errors.js"
import type {
  CheckConnectorConnectionHealthRequest,
  ConnectorConnectionListQuery,
  ConnectorConnectionListResponse,
  ConnectorConnectionResponse,
  ConnectorExternalResourceListQuery,
  ConnectorExternalResourceListResponse,
  ConnectorSyncJobResponse,
  CreateConnectorConnectionRequest,
  FetchConnectorArtifactRequest,
  FetchConnectorArtifactResponse,
  MaterializeConnectorArtifactRequest,
  MaterializeConnectorArtifactResponse,
  ConnectorOrganizationQuery,
  StartConnectorSyncRequest,
} from "../schemas.js"

export type ConnectorsApiServiceEffect<T> = Effect.Effect<T, ConnectorsApiServiceError>

export type ConnectorsApiService = {
  readonly checkConnectionHealthEffect: (
    actor: ApiActorContext,
    input: {
      readonly connectionId: string
      readonly values: CheckConnectorConnectionHealthRequest
    }
  ) => ConnectorsApiServiceEffect<ConnectorConnectionResponse>
  readonly createConnectionEffect: (
    actor: ApiActorContext,
    input: CreateConnectorConnectionRequest
  ) => ConnectorsApiServiceEffect<ConnectorConnectionResponse>
  readonly fetchArtifactEffect: (
    actor: ApiActorContext,
    input: {
      readonly externalResourceId: string
      readonly values: FetchConnectorArtifactRequest
    }
  ) => ConnectorsApiServiceEffect<FetchConnectorArtifactResponse>
  readonly materializeArtifactEffect: (
    actor: ApiActorContext,
    input: {
      readonly externalResourceId: string
      readonly values: MaterializeConnectorArtifactRequest
    }
  ) => ConnectorsApiServiceEffect<MaterializeConnectorArtifactResponse>
  readonly getConnectionEffect: (
    actor: ApiActorContext,
    input: {
      readonly connectionId: string
      readonly query: ConnectorOrganizationQuery
    }
  ) => ConnectorsApiServiceEffect<ConnectorConnectionResponse>
  readonly listConnectionsEffect: (
    actor: ApiActorContext,
    query: ConnectorConnectionListQuery
  ) => ConnectorsApiServiceEffect<ConnectorConnectionListResponse>
  readonly listExternalResourcesEffect: (
    actor: ApiActorContext,
    query: ConnectorExternalResourceListQuery
  ) => ConnectorsApiServiceEffect<ConnectorExternalResourceListResponse>
  readonly startSyncEffect: (
    actor: ApiActorContext,
    input: {
      readonly connectionId: string
      readonly values: StartConnectorSyncRequest
    }
  ) => ConnectorsApiServiceEffect<ConnectorSyncJobResponse>
}

export type CreateConnectorsApiServiceOptions = {
  readonly connectors?: ConnectorsService
  readonly storage?: StorageService
}
