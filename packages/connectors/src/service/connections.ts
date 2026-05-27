import { Effect } from "effect"

import {
  recordConnectorConnectionCreatedAuditEffect,
  recordConnectorConnectionHealthCheckedAuditEffect,
} from "../audit/index.js"
import { ConnectorsNotFoundError, ConnectorsStateError } from "../errors.js"
import type { ConnectorsServiceDependencies } from "./dependencies.js"
import type {
  ConnectorsService,
  CreateConnectorConnectionInput,
  ListConnectorConnectionsInput,
  RecordConnectorConnectionHealthCheckInput,
} from "./types.js"
import {
  getConnectionRecordEffect,
  normalizeConnectionHealthStatusEffect,
  normalizeConnectionStatusEffect,
  normalizeCredentialRefTypeEffect,
  normalizeLimitEffect,
  normalizeMetadataJsonEffect,
  normalizeOptionalTextEffect,
  normalizeProviderIdEffect,
  normalizeRequiredTextEffect,
  statusForHealthStatus,
} from "./validation.js"

export function createConnectorConnectionOperations(
  dependencies: ConnectorsServiceDependencies
): Pick<
  ConnectorsService,
  | "createConnectionEffect"
  | "getConnectionEffect"
  | "listConnectionsEffect"
  | "recordConnectionHealthCheckEffect"
> {
  const createConnectionEffect = Effect.fn("connectors.service.createConnection")(function* (
    input: CreateConnectorConnectionInput
  ) {
    const now = dependencies.now()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const providerId = yield* normalizeProviderIdEffect(input.providerId)
    const displayName = yield* normalizeRequiredTextEffect("displayName", input.displayName)
    const credentialRefType = yield* normalizeCredentialRefTypeEffect(input.credentialRef.type)
    const credentialRefId = yield* normalizeRequiredTextEffect(
      "credentialRef.id",
      input.credentialRef.id
    )
    const externalAccountId = yield* normalizeOptionalTextEffect(
      "externalAccountId",
      input.externalAccountId
    )
    const createdByUserId = yield* normalizeOptionalTextEffect(
      "createdByUserId",
      input.createdByUserId
    )
    const metadataJson = yield* normalizeMetadataJsonEffect("metadata", input.metadata)
    const status =
      input.status === undefined ? "pending" : yield* normalizeConnectionStatusEffect(input.status)

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const connection = yield* repository.createConnectorConnectionEffect({
          createdAt: now,
          createdByUserId,
          credentialRefId,
          credentialRefType,
          displayName,
          externalAccountId,
          healthStatus: "unknown",
          id: yield* normalizeRequiredTextEffect("connectionId", dependencies.createConnectionId()),
          metadataJson,
          organizationId,
          providerId,
          status,
          updatedAt: now,
        })

        yield* recordConnectorConnectionCreatedAuditEffect(auditService, {
          actor: input.actor,
          connection,
          context: input.context,
        })

        return connection
      })
    )
  })

  const getConnectionEffect = Effect.fn("connectors.service.getConnection")(function* (input) {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* getConnectionRecordEffect(repository, input)
  })

  const listConnectionsEffect = Effect.fn("connectors.service.listConnections")(function* (
    input: ListConnectorConnectionsInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const providerId =
      input.providerId === undefined
        ? undefined
        : yield* normalizeProviderIdEffect(input.providerId)
    const status =
      input.status === undefined ? undefined : yield* normalizeConnectionStatusEffect(input.status)
    const limit = yield* normalizeLimitEffect(input.limit)

    return yield* repository.listConnectorConnectionsEffect({
      limit,
      organizationId,
      providerId,
      status,
    })
  })

  const recordConnectionHealthCheckEffect = Effect.fn(
    "connectors.service.recordConnectionHealthCheck"
  )(function* (input: RecordConnectorConnectionHealthCheckInput) {
    const healthStatus = yield* normalizeConnectionHealthStatusEffect(input.healthStatus)
    const healthMessage = yield* normalizeOptionalTextEffect("healthMessage", input.healthMessage)
    const checkedAt = dependencies.now()

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const connection = yield* getConnectionRecordEffect(repository, input)

        if (connection.status === "disabled" || connection.status === "deleted") {
          return yield* Effect.fail(
            new ConnectorsStateError({
              message: `Connector connection ${connection.id} cannot record health while ${connection.status}.`,
              resourceId: connection.id,
              resourceType: "connector_connection",
              state: connection.status,
            })
          )
        }

        const updated = yield* repository.updateConnectorConnectionHealthEffect({
          connectionId: connection.id,
          organizationId: connection.organizationId,
          values: {
            healthMessage,
            healthStatus,
            lastHealthCheckedAt: checkedAt,
            status: statusForHealthStatus(healthStatus),
            updatedAt: checkedAt,
          },
        })

        if (!updated) {
          return yield* Effect.fail(
            new ConnectorsNotFoundError({
              resourceId: connection.id,
              resourceType: "connector_connection",
            })
          )
        }

        yield* recordConnectorConnectionHealthCheckedAuditEffect(auditService, {
          actor: input.actor,
          connection: updated,
          context: input.context,
        })

        return updated
      })
    )
  })

  return {
    createConnectionEffect,
    getConnectionEffect,
    listConnectionsEffect,
    recordConnectionHealthCheckEffect,
  }
}
