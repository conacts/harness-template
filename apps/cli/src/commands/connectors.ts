import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { Effect } from "effect"

import type { CliResult } from "../output.js"
import { type CommandOptions, runApiCommandEffect } from "./shared.js"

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
    return yield* runApiCommandEffect<ConnectorConnectionCreateResponse>(
      "connectors connections create",
      "/connectors/connections",
      options,
      {
        body: {
          credentialRef: options.credentialRef,
          displayName: options.displayName,
          externalAccountId: options.externalAccountId,
          metadata: options.metadata,
          organizationId: options.organizationId,
          providerId: options.providerId,
        },
        method: "POST",
      }
    )
  }
)

const runConnectorConnectionListEffect = Effect.fn("cli.commands.connectors.listConnections")(
  function* (options: ConnectorConnectionListOptions) {
    return yield* runApiCommandEffect<ConnectorConnectionListResponse>(
      "connectors connections list",
      buildConnectorConnectionListPath(options),
      options
    )
  }
)

const runConnectorConnectionGetEffect = Effect.fn("cli.commands.connectors.getConnection")(
  function* (options: ConnectorConnectionGetOptions) {
    return yield* runApiCommandEffect<ConnectorConnectionResponse>(
      "connectors connections get",
      buildConnectorConnectionGetPath(options),
      options
    )
  }
)

const runConnectorConnectionHealthCheckEffect = Effect.fn(
  "cli.commands.connectors.checkConnectionHealth"
)(function* (options: ConnectorConnectionHealthCheckOptions) {
  return yield* runApiCommandEffect<ConnectorConnectionResponse>(
    "connectors connections health-check",
    buildConnectorConnectionHealthPath(options.connectionId),
    options,
    {
      body: {
        organizationId: options.organizationId,
      },
      method: "POST",
    }
  )
})

const runConnectorSyncStartEffect = Effect.fn("cli.commands.connectors.startSync")(function* (
  options: ConnectorSyncStartOptions
) {
  return yield* runApiCommandEffect<ConnectorSyncJobResponse>(
    "connectors sync start",
    buildConnectorSyncPath(options.connectionId),
    options,
    {
      body: {
        cursorKey: options.cursorKey,
        metadata: options.metadata,
        mode: options.mode,
        organizationId: options.organizationId,
      },
      method: "POST",
    }
  )
})

const runConnectorExternalResourceListEffect = Effect.fn("cli.commands.connectors.listResources")(
  function* (options: ConnectorExternalResourceListOptions) {
    return yield* runApiCommandEffect<ConnectorExternalResourceListResponse>(
      "connectors resources list",
      buildConnectorResourceListPath(options),
      options
    )
  }
)

const runConnectorArtifactFetchEffect = Effect.fn("cli.commands.connectors.fetchArtifact")(
  function* (options: ConnectorArtifactFetchOptions) {
    return yield* runApiCommandEffect<FetchConnectorArtifactResponse>(
      "connectors artifacts fetch",
      buildConnectorArtifactFetchPath(options.externalResourceId),
      options,
      {
        body: {
          kind: options.kind,
          organizationId: options.organizationId,
          syncJobId: options.syncJobId,
        },
        method: "POST",
      }
    )
  }
)

const runConnectorArtifactMaterializeEffect = Effect.fn(
  "cli.commands.connectors.materializeArtifact"
)(function* (options: ConnectorArtifactMaterializeOptions) {
  return yield* runApiCommandEffect<MaterializeConnectorArtifactResponse>(
    "connectors artifacts materialize",
    buildConnectorArtifactMaterializePath(options.externalResourceId),
    options,
    {
      body: {
        documentId: options.documentId,
        kind: options.kind,
        organizationId: options.organizationId,
        syncJobId: options.syncJobId,
      },
      method: "POST",
    }
  )
})

function buildConnectorConnectionListPath(options: ConnectorConnectionListOptions): string {
  const query = new URLSearchParams({
    organizationId: options.organizationId,
  })

  if (options.limit !== undefined) {
    query.set("limit", String(options.limit))
  }
  if (options.providerId !== undefined) {
    query.set("providerId", options.providerId)
  }
  if (options.status !== undefined) {
    query.set("status", options.status)
  }

  return `/connectors/connections?${query}`
}

function buildConnectorConnectionGetPath(options: ConnectorConnectionGetOptions): string {
  const query = new URLSearchParams({
    organizationId: options.organizationId,
  })

  return `/connectors/connections/${encodeURIComponent(options.connectionId)}?${query}`
}

function buildConnectorConnectionHealthPath(connectionId: string): string {
  return `/connectors/connections/${encodeURIComponent(connectionId)}/health-check`
}

function buildConnectorSyncPath(connectionId: string): string {
  return `/connectors/connections/${encodeURIComponent(connectionId)}/sync`
}

function buildConnectorResourceListPath(options: ConnectorExternalResourceListOptions): string {
  const query = new URLSearchParams({
    organizationId: options.organizationId,
  })

  if (options.connectionId !== undefined) {
    query.set("connectionId", options.connectionId)
  }
  if (options.limit !== undefined) {
    query.set("limit", String(options.limit))
  }
  if (options.providerId !== undefined) {
    query.set("providerId", options.providerId)
  }
  if (options.status !== undefined) {
    query.set("status", options.status)
  }

  return `/connectors/resources?${query}`
}

function buildConnectorArtifactFetchPath(externalResourceId: string): string {
  return `/connectors/resources/${encodeURIComponent(externalResourceId)}/artifact`
}

function buildConnectorArtifactMaterializePath(externalResourceId: string): string {
  return `/connectors/resources/${encodeURIComponent(externalResourceId)}/materialize`
}
