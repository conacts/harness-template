import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { Effect } from "effect"

import type { CliResult } from "../output.js"
import { type CommandOptions, runApiOperationCommandEffect } from "./shared.js"

export type ConnectorConnectionCreateResponse = OperationResponse<"createConnectorConnection", 201>
export type ConnectorConnectionResponse = OperationResponse<"getConnectorConnection", 200>
export type ConnectorConnectionListResponse = OperationResponse<"listConnectorConnections", 200>
export type ConnectorSyncJobResponse = OperationResponse<"startConnectorSync", 201>
export type ConnectorExternalResourceListResponse = OperationResponse<
  "listConnectorExternalResources",
  200
>
export type FetchConnectorArtifactResponse = OperationResponse<"fetchConnectorArtifact", 201>
export type MaterializeConnectorArtifactResponse = OperationResponse<
  "materializeConnectorArtifact",
  201
>

export type ConnectorConnectionCreateOptions = CommandOptions &
  OperationRequestBody<"createConnectorConnection">

export type ConnectorConnectionListOptions = CommandOptions &
  OperationQuery<"listConnectorConnections">

export type ConnectorConnectionGetOptions = CommandOptions &
  OperationPathParams<"getConnectorConnection"> &
  OperationQuery<"getConnectorConnection">

export type ConnectorConnectionHealthCheckOptions = CommandOptions &
  OperationPathParams<"checkConnectorConnectionHealth"> &
  OperationRequestBody<"checkConnectorConnectionHealth">

export type ConnectorSyncStartOptions = CommandOptions &
  OperationPathParams<"startConnectorSync"> &
  OperationRequestBody<"startConnectorSync">

export type ConnectorExternalResourceListOptions = CommandOptions &
  OperationQuery<"listConnectorExternalResources">

export type ConnectorArtifactFetchOptions = CommandOptions &
  OperationPathParams<"fetchConnectorArtifact"> &
  OperationRequestBody<"fetchConnectorArtifact">

export type ConnectorArtifactMaterializeOptions = CommandOptions &
  OperationPathParams<"materializeConnectorArtifact"> &
  OperationRequestBody<"materializeConnectorArtifact">

export function runConnectorConnectionCreate(
  options: ConnectorConnectionCreateOptions
): Promise<CliResult<ConnectorConnectionCreateResponse>> {
  return Effect.runPromise(runConnectorConnectionCreateEffect(options))
}

export function runConnectorConnectionList(
  options: ConnectorConnectionListOptions
): Promise<CliResult<ConnectorConnectionListResponse>> {
  return Effect.runPromise(runConnectorConnectionListEffect(options))
}

export function runConnectorConnectionGet(
  options: ConnectorConnectionGetOptions
): Promise<CliResult<ConnectorConnectionResponse>> {
  return Effect.runPromise(runConnectorConnectionGetEffect(options))
}

export function runConnectorConnectionHealthCheck(
  options: ConnectorConnectionHealthCheckOptions
): Promise<CliResult<ConnectorConnectionResponse>> {
  return Effect.runPromise(runConnectorConnectionHealthCheckEffect(options))
}

export function runConnectorSyncStart(
  options: ConnectorSyncStartOptions
): Promise<CliResult<ConnectorSyncJobResponse>> {
  return Effect.runPromise(runConnectorSyncStartEffect(options))
}

export function runConnectorExternalResourceList(
  options: ConnectorExternalResourceListOptions
): Promise<CliResult<ConnectorExternalResourceListResponse>> {
  return Effect.runPromise(runConnectorExternalResourceListEffect(options))
}

export function runConnectorArtifactFetch(
  options: ConnectorArtifactFetchOptions
): Promise<CliResult<FetchConnectorArtifactResponse>> {
  return Effect.runPromise(runConnectorArtifactFetchEffect(options))
}

export function runConnectorArtifactMaterialize(
  options: ConnectorArtifactMaterializeOptions
): Promise<CliResult<MaterializeConnectorArtifactResponse>> {
  return Effect.runPromise(runConnectorArtifactMaterializeEffect(options))
}

const runConnectorConnectionCreateEffect = Effect.fn("cli.commands.connectors.createConnection")(
  function* (options: ConnectorConnectionCreateOptions) {
    return yield* runApiOperationCommandEffect<ConnectorConnectionCreateResponse>(
      "connectors connections create",
      options,
      (client) =>
        client.connectors.createConnectionEffect({
          credentialRef: options.credentialRef,
          displayName: options.displayName,
          externalAccountId: options.externalAccountId,
          metadata: options.metadata,
          organizationId: options.organizationId,
          providerId: options.providerId,
        })
    )
  }
)

const runConnectorConnectionListEffect = Effect.fn("cli.commands.connectors.listConnections")(
  function* (options: ConnectorConnectionListOptions) {
    return yield* runApiOperationCommandEffect<ConnectorConnectionListResponse>(
      "connectors connections list",
      options,
      (client) =>
        client.connectors.listConnectionsEffect({
          organizationId: options.organizationId,
          limit: options.limit,
          providerId: options.providerId,
          status: options.status,
        })
    )
  }
)

const runConnectorConnectionGetEffect = Effect.fn("cli.commands.connectors.getConnection")(
  function* (options: ConnectorConnectionGetOptions) {
    return yield* runApiOperationCommandEffect<ConnectorConnectionResponse>(
      "connectors connections get",
      options,
      (client) =>
        client.connectors.getConnectionEffect({
          connectionId: options.connectionId,
          organizationId: options.organizationId,
        })
    )
  }
)

const runConnectorConnectionHealthCheckEffect = Effect.fn(
  "cli.commands.connectors.checkConnectionHealth"
)(function* (options: ConnectorConnectionHealthCheckOptions) {
  return yield* runApiOperationCommandEffect<ConnectorConnectionResponse>(
    "connectors connections health-check",
    options,
    (client) =>
      client.connectors.checkConnectionHealthEffect({
        connectionId: options.connectionId,
        organizationId: options.organizationId,
      })
  )
})

const runConnectorSyncStartEffect = Effect.fn("cli.commands.connectors.startSync")(function* (
  options: ConnectorSyncStartOptions
) {
  return yield* runApiOperationCommandEffect<ConnectorSyncJobResponse>(
    "connectors sync start",
    options,
    (client) =>
      client.connectors.startSyncEffect({
        connectionId: options.connectionId,
        cursorKey: options.cursorKey,
        metadata: options.metadata,
        mode: options.mode,
        organizationId: options.organizationId,
      })
  )
})

const runConnectorExternalResourceListEffect = Effect.fn("cli.commands.connectors.listResources")(
  function* (options: ConnectorExternalResourceListOptions) {
    return yield* runApiOperationCommandEffect<ConnectorExternalResourceListResponse>(
      "connectors resources list",
      options,
      (client) =>
        client.connectors.listExternalResourcesEffect({
          organizationId: options.organizationId,
          connectionId: options.connectionId,
          limit: options.limit,
          providerId: options.providerId,
          status: options.status,
        })
    )
  }
)

const runConnectorArtifactFetchEffect = Effect.fn("cli.commands.connectors.fetchArtifact")(
  function* (options: ConnectorArtifactFetchOptions) {
    return yield* runApiOperationCommandEffect<FetchConnectorArtifactResponse>(
      "connectors artifacts fetch",
      options,
      (client) =>
        client.connectors.fetchArtifactEffect({
          externalResourceId: options.externalResourceId,
          kind: options.kind,
          organizationId: options.organizationId,
          syncJobId: options.syncJobId,
        })
    )
  }
)

const runConnectorArtifactMaterializeEffect = Effect.fn(
  "cli.commands.connectors.materializeArtifact"
)(function* (options: ConnectorArtifactMaterializeOptions) {
  return yield* runApiOperationCommandEffect<MaterializeConnectorArtifactResponse>(
    "connectors artifacts materialize",
    options,
    (client) =>
      client.connectors.materializeArtifactEffect({
        externalResourceId: options.externalResourceId,
        documentId: options.documentId,
        kind: options.kind,
        organizationId: options.organizationId,
        syncJobId: options.syncJobId,
      })
  )
})
