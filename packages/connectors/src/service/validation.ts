import { Effect } from "effect"

import {
  connectorConnectionHealthStatusValues,
  connectorConnectionStatusValues,
  connectorCredentialRefTypeValues,
  connectorExternalArtifactKindValues,
  connectorExternalArtifactStatusValues,
  connectorExternalResourceStatusValues,
  connectorProviderIdValues,
  connectorRematerializationPolicyValues,
  connectorSyncModeValues,
  type ConnectorConnectionHealthStatus,
  type ConnectorConnectionStatus,
  type ConnectorCredentialRefType,
  type ConnectorExternalArtifactKind,
  type ConnectorExternalArtifactStatus,
  type ConnectorExternalResourceStatus,
  type ConnectorJsonObject,
  type ConnectorProviderId,
  type ConnectorRematerializationPolicy,
  type ConnectorSyncMode,
} from "../connectors.js"
import { ConnectorsInputError, ConnectorsNotFoundError, ConnectorsStateError } from "../errors.js"
import type {
  ConnectorConnectionRecord,
  ConnectorSyncJobRecord,
  ConnectorsRepository,
} from "../repository/index.js"

const defaultConnectorListLimit = 100
const maxConnectorListLimit = 500

export const normalizeRequiredTextEffect = Effect.fn("connectors.service.normalizeRequiredText")(
  function* (field: string, value: string | null | undefined) {
    if (typeof value !== "string") {
      return yield* Effect.fail(
        new ConnectorsInputError({
          field,
          message: `Connector ${field} must be a non-empty string.`,
        })
      )
    }

    const normalized = value.trim()

    if (!normalized) {
      return yield* Effect.fail(
        new ConnectorsInputError({
          field,
          message: `Connector ${field} must be a non-empty string.`,
        })
      )
    }

    return normalized
  }
)

export const normalizeOptionalTextEffect = Effect.fn("connectors.service.normalizeOptionalText")(
  function* (field: string, value: string | null | undefined) {
    if (value === null || value === undefined) {
      return null
    }

    return yield* normalizeRequiredTextEffect(field, value)
  }
)

export const normalizeDateEffect = Effect.fn("connectors.service.normalizeDate")(function* (
  field: string,
  value: Date
) {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
    return yield* Effect.fail(
      new ConnectorsInputError({
        field,
        message: `Connector ${field} must be a valid Date.`,
      })
    )
  }

  return value
})

export const normalizeLimitEffect = Effect.fn("connectors.service.normalizeLimit")(function* (
  value: number | undefined
) {
  if (value === undefined) {
    return defaultConnectorListLimit
  }

  if (!Number.isSafeInteger(value) || value < 1 || value > maxConnectorListLimit) {
    return yield* Effect.fail(
      new ConnectorsInputError({
        field: "limit",
        message: `Connector limit must be a safe integer from 1 through ${maxConnectorListLimit}.`,
      })
    )
  }

  return value
})

export const normalizeByteSizeEffect = Effect.fn("connectors.service.normalizeByteSize")(function* (
  field: string,
  value: number | null | undefined
) {
  if (value === null || value === undefined) {
    return null
  }

  if (!Number.isSafeInteger(value) || value < 0) {
    return yield* Effect.fail(
      new ConnectorsInputError({
        field,
        message: `Connector ${field} must be a non-negative safe integer.`,
      })
    )
  }

  return value
})

export const normalizeRequiredByteSizeEffect = Effect.fn(
  "connectors.service.normalizeRequiredByteSize"
)(function* (field: string, value: number) {
  const normalized = yield* normalizeByteSizeEffect(field, value)

  if (normalized === null) {
    return yield* Effect.fail(
      new ConnectorsInputError({
        field,
        message: `Connector ${field} must be a non-negative safe integer.`,
      })
    )
  }

  return normalized
})

export const normalizeNonNegativeIntegerEffect = Effect.fn(
  "connectors.service.normalizeNonNegativeInteger"
)(function* (field: string, value: number | undefined, defaultValue: number = 0) {
  const effectiveValue = value ?? defaultValue

  if (!Number.isSafeInteger(effectiveValue) || effectiveValue < 0) {
    return yield* Effect.fail(
      new ConnectorsInputError({
        field,
        message: `Connector ${field} must be a non-negative safe integer.`,
      })
    )
  }

  return effectiveValue
})

export const normalizeMetadataJsonEffect = Effect.fn("connectors.service.normalizeMetadataJson")(
  function* (field: string, value: ConnectorJsonObject | null | undefined) {
    const normalized = yield* normalizeJsonObjectEffect(field, value)

    if (normalized) {
      yield* rejectCredentialLikeMetadataEffect(field, normalized)
    }

    return normalized
  }
)

export const normalizeCursorValueJsonEffect = Effect.fn(
  "connectors.service.normalizeCursorValueJson"
)(function* (field: string, value: ConnectorJsonObject | null | undefined) {
  return yield* normalizeJsonObjectEffect(field, value)
})

export const normalizeProviderIdEffect = Effect.fn("connectors.service.normalizeProviderId")(
  function* (value: ConnectorProviderId) {
    return yield* normalizeEnumEffect("providerId", value, connectorProviderIdValues)
  }
)

export const normalizeCredentialRefTypeEffect = Effect.fn(
  "connectors.service.normalizeCredentialRefType"
)(function* (value: ConnectorCredentialRefType) {
  return yield* normalizeEnumEffect("credentialRef.type", value, connectorCredentialRefTypeValues)
})

export const normalizeConnectionStatusEffect = Effect.fn(
  "connectors.service.normalizeConnectionStatus"
)(function* (value: ConnectorConnectionStatus) {
  return yield* normalizeEnumEffect("status", value, connectorConnectionStatusValues)
})

export const normalizeConnectionHealthStatusEffect = Effect.fn(
  "connectors.service.normalizeConnectionHealthStatus"
)(function* (value: ConnectorConnectionHealthStatus) {
  return yield* normalizeEnumEffect("healthStatus", value, connectorConnectionHealthStatusValues)
})

export const normalizeSyncModeEffect = Effect.fn("connectors.service.normalizeSyncMode")(function* (
  value: ConnectorSyncMode
) {
  return yield* normalizeEnumEffect("mode", value, connectorSyncModeValues)
})

export const normalizeExternalResourceStatusEffect = Effect.fn(
  "connectors.service.normalizeExternalResourceStatus"
)(function* (value: ConnectorExternalResourceStatus | undefined) {
  return yield* normalizeEnumEffect(
    "resource.status",
    value ?? "active",
    connectorExternalResourceStatusValues
  )
})

export const normalizeExternalArtifactKindEffect = Effect.fn(
  "connectors.service.normalizeExternalArtifactKind"
)(function* (value: ConnectorExternalArtifactKind) {
  return yield* normalizeEnumEffect("artifact.kind", value, connectorExternalArtifactKindValues)
})

export const normalizeExternalArtifactStatusEffect = Effect.fn(
  "connectors.service.normalizeExternalArtifactStatus"
)(function* (value: ConnectorExternalArtifactStatus | undefined) {
  return yield* normalizeEnumEffect(
    "artifact.status",
    value ?? "available",
    connectorExternalArtifactStatusValues
  )
})

export const normalizeRematerializationPolicyEffect = Effect.fn(
  "connectors.service.normalizeRematerializationPolicy"
)(function* (value: ConnectorRematerializationPolicy | undefined) {
  return yield* normalizeEnumEffect(
    "rematerializationPolicy",
    value ?? "create_new_version",
    connectorRematerializationPolicyValues
  )
})

export function statusForHealthStatus(
  healthStatus: ConnectorConnectionHealthStatus
): ConnectorConnectionStatus {
  if (healthStatus === "healthy") {
    return "active"
  }

  if (healthStatus === "unhealthy") {
    return "unhealthy"
  }

  return "pending"
}

export function requireConnectionSyncableEffect(
  connection: ConnectorConnectionRecord
): Effect.Effect<void, ConnectorsStateError> {
  if (connection.status !== "active") {
    return Effect.fail(
      new ConnectorsStateError({
        message: `Connector connection ${connection.id} cannot run provider sync or fetch while ${connection.status}.`,
        resourceId: connection.id,
        resourceType: "connector_connection",
        state: connection.status,
      })
    )
  }

  return Effect.void
}

export function requireRunningSyncJobEffect(
  syncJob: ConnectorSyncJobRecord
): Effect.Effect<void, ConnectorsStateError> {
  if (syncJob.status !== "running") {
    return Effect.fail(
      new ConnectorsStateError({
        message: `Connector sync job ${syncJob.id} is ${syncJob.status}, not running.`,
        resourceId: syncJob.id,
        resourceType: "connector_sync_job",
        state: syncJob.status,
      })
    )
  }

  return Effect.void
}

export const getConnectionRecordEffect = Effect.fn("connectors.service.getConnectionRecord")(
  function* (
    repository: ConnectorsRepository,
    input: {
      readonly connectionId: string
      readonly organizationId: string
    }
  ) {
    const connectionId = yield* normalizeRequiredTextEffect("connectionId", input.connectionId)
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const record = yield* repository.getConnectorConnectionEffect({
      connectionId,
      organizationId,
    })

    if (!record) {
      return yield* Effect.fail(
        new ConnectorsNotFoundError({
          resourceId: connectionId,
          resourceType: "connector_connection",
        })
      )
    }

    return record
  }
)

export const getSyncJobRecordEffect = Effect.fn("connectors.service.getSyncJobRecord")(function* (
  repository: ConnectorsRepository,
  input: {
    readonly organizationId: string
    readonly syncJobId: string
  }
) {
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const syncJobId = yield* normalizeRequiredTextEffect("syncJobId", input.syncJobId)
  const record = yield* repository.getConnectorSyncJobEffect({
    organizationId,
    syncJobId,
  })

  if (!record) {
    return yield* Effect.fail(
      new ConnectorsNotFoundError({
        resourceId: syncJobId,
        resourceType: "connector_sync_job",
      })
    )
  }

  return record
})

export const getExternalResourceRecordEffect = Effect.fn(
  "connectors.service.getExternalResourceRecord"
)(function* (
  repository: ConnectorsRepository,
  input: {
    readonly externalResourceId: string
    readonly organizationId: string
  }
) {
  const externalResourceId = yield* normalizeRequiredTextEffect(
    "externalResourceId",
    input.externalResourceId
  )
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const record = yield* repository.getConnectorExternalResourceEffect({
    externalResourceId,
    organizationId,
  })

  if (!record) {
    return yield* Effect.fail(
      new ConnectorsNotFoundError({
        resourceId: externalResourceId,
        resourceType: "connector_external_resource",
      })
    )
  }

  return record
})

export const getExternalArtifactRecordEffect = Effect.fn(
  "connectors.service.getExternalArtifactRecord"
)(function* (
  repository: ConnectorsRepository,
  input: {
    readonly externalArtifactId: string
    readonly organizationId: string
  }
) {
  const externalArtifactId = yield* normalizeRequiredTextEffect(
    "externalArtifactId",
    input.externalArtifactId
  )
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const record = yield* repository.getConnectorExternalArtifactEffect({
    externalArtifactId,
    organizationId,
  })

  if (!record) {
    return yield* Effect.fail(
      new ConnectorsNotFoundError({
        resourceId: externalArtifactId,
        resourceType: "connector_external_artifact",
      })
    )
  }

  return record
})

function normalizeJsonObjectEffect(
  field: string,
  value: ConnectorJsonObject | null | undefined
): Effect.Effect<ConnectorJsonObject | null, ConnectorsInputError> {
  if (value === null || value === undefined) {
    return Effect.succeed(null)
  }

  if (typeof value !== "object" || Array.isArray(value)) {
    return Effect.fail(
      new ConnectorsInputError({
        field,
        message: `Connector ${field} must be an object when provided.`,
      })
    )
  }

  return Effect.succeed(value)
}

function normalizeEnumEffect<const TValues extends readonly [string, ...string[]]>(
  field: string,
  value: string | undefined,
  values: TValues
): Effect.Effect<TValues[number], ConnectorsInputError> {
  if (typeof value !== "string" || !values.includes(value)) {
    return Effect.fail(
      new ConnectorsInputError({
        field,
        message: `Connector ${field} must be one of: ${values.join(", ")}.`,
      })
    )
  }

  return Effect.succeed(value)
}

function rejectCredentialLikeMetadataEffect(
  field: string,
  value: ConnectorJsonObject
): Effect.Effect<void, ConnectorsInputError> {
  const path = findCredentialLikeMetadataPath(value)

  if (path !== null && path.length > 0) {
    return Effect.fail(
      new ConnectorsInputError({
        field: `${field}.${path}`,
        message: `Connector ${field} must not contain credential secret metadata.`,
      })
    )
  }

  return Effect.void
}

function findCredentialLikeMetadataPath(value: unknown): string | null {
  const sensitiveKeys = new Set([
    "accesstoken",
    "apikey",
    "clientsecret",
    "password",
    "refreshtoken",
    "secret",
  ])

  if (Array.isArray(value)) {
    for (const [index, entry] of value.entries()) {
      const path = findCredentialLikeMetadataPath(entry)

      if (path !== null && path.length > 0) {
        return `${index}.${path}`
      }
    }

    return null
  }

  if (typeof value !== "object" || value === null) {
    return null
  }

  for (const [key, entry] of Object.entries(value)) {
    if (sensitiveKeys.has(key.toLowerCase().replaceAll(/[^a-z0-9]/g, ""))) {
      return key
    }

    const path = findCredentialLikeMetadataPath(entry)

    if (path !== null && path.length > 0) {
      return `${key}.${path}`
    }
  }

  return null
}
