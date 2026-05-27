import type { ApiActorContext } from "@repo/auth"
import type { ConnectorsService } from "@repo/connectors"
import { Effect } from "effect"

import type { StartConnectorSyncRequest } from "../schemas.js"

import {
  assertOrganizationAccessEffect,
  createAuditActor,
  createConnectorAccessAuthorization,
} from "./context.js"
import { serializeConnectorSyncJob } from "./serializers.js"

export const startSyncEffect = Effect.fn("api.connectors.service.startSync")(function* (
  connectors: ConnectorsService,
  actor: ApiActorContext,
  input: {
    readonly connectionId: string
    readonly values: StartConnectorSyncRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const syncJob = yield* connectors.syncConnectionEffect({
    actor: createAuditActor(actor),
    authorization: createConnectorAccessAuthorization(actor),
    connectionId: input.connectionId,
    cursorKey: input.values.cursorKey,
    metadata: input.values.metadata,
    mode: input.values.mode,
    organizationId: input.values.organizationId,
  })

  return serializeConnectorSyncJob(syncJob)
})
