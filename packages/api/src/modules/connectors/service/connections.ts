import type { ApiActorContext } from "@repo/auth"
import type { ConnectorsService } from "@repo/connectors"
import { Effect } from "effect"

import type {
  CheckConnectorConnectionHealthRequest,
  ConnectorConnectionListQuery,
  ConnectorConnectionListResponse,
  ConnectorOrganizationQuery,
  CreateConnectorConnectionRequest,
} from "../schemas.js"

import {
  assertApiCredentialRefSupportedEffect,
  assertOrganizationAccessEffect,
  createAuditActor,
} from "./context.js"
import { serializeConnectorConnection } from "./serializers.js"

export const createConnectionEffect = Effect.fn("api.connectors.service.createConnection")(
  function* (
    connectors: ConnectorsService,
    actor: ApiActorContext,
    input: CreateConnectorConnectionRequest
  ) {
    yield* assertOrganizationAccessEffect(actor, input.organizationId)
    yield* assertApiCredentialRefSupportedEffect(input.credentialRef)

    const connection = yield* connectors.createConnectionEffect({
      actor: createAuditActor(actor),
      credentialRef: input.credentialRef,
      displayName: input.displayName,
      externalAccountId: input.externalAccountId,
      metadata: input.metadata,
      organizationId: input.organizationId,
      providerId: input.providerId,
    })

    return serializeConnectorConnection(connection)
  }
)

export const listConnectionsEffect = Effect.fn("api.connectors.service.listConnections")(function* (
  connectors: ConnectorsService,
  actor: ApiActorContext,
  query: ConnectorConnectionListQuery
) {
  yield* assertOrganizationAccessEffect(actor, query.organizationId)

  const connections = yield* connectors.listConnectionsEffect({
    limit: query.limit,
    organizationId: query.organizationId,
    providerId: query.providerId,
    status: query.status,
  })

  return {
    connections: connections.map(serializeConnectorConnection),
    total: connections.length,
  } satisfies ConnectorConnectionListResponse
})

export const getConnectionEffect = Effect.fn("api.connectors.service.getConnection")(function* (
  connectors: ConnectorsService,
  actor: ApiActorContext,
  input: {
    readonly connectionId: string
    readonly query: ConnectorOrganizationQuery
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.query.organizationId)

  const connection = yield* connectors.getConnectionEffect({
    connectionId: input.connectionId,
    organizationId: input.query.organizationId,
  })

  return serializeConnectorConnection(connection)
})

export const checkConnectionHealthEffect = Effect.fn("api.connectors.service.checkHealth")(
  function* (
    connectors: ConnectorsService,
    actor: ApiActorContext,
    input: {
      readonly connectionId: string
      readonly values: CheckConnectorConnectionHealthRequest
    }
  ) {
    yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

    const connection = yield* connectors.checkConnectionHealthEffect({
      actor: createAuditActor(actor),
      connectionId: input.connectionId,
      organizationId: input.values.organizationId,
    })

    return serializeConnectorConnection(connection)
  }
)
