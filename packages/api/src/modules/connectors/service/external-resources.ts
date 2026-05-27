import type { ApiActorContext } from "@repo/auth"
import type { ConnectorsService } from "@repo/connectors"
import { Effect } from "effect"

import type {
  ConnectorExternalResourceListQuery,
  ConnectorExternalResourceListResponse,
} from "../schemas.js"

import { assertOrganizationAccessEffect, createConnectorAccessAuthorization } from "./context.js"
import { serializeConnectorExternalResource } from "./serializers.js"

export const listExternalResourcesEffect = Effect.fn(
  "api.connectors.service.listExternalResources"
)(function* (
  connectors: ConnectorsService,
  actor: ApiActorContext,
  query: ConnectorExternalResourceListQuery
) {
  yield* assertOrganizationAccessEffect(actor, query.organizationId)

  const resources = yield* connectors.listExternalResourcesEffect({
    authorization: createConnectorAccessAuthorization(actor),
    connectionId: query.connectionId,
    limit: query.limit,
    organizationId: query.organizationId,
    providerId: query.providerId,
    status: query.status,
  })

  return {
    resources: resources.map(serializeConnectorExternalResource),
    total: resources.length,
  } satisfies ConnectorExternalResourceListResponse
})
