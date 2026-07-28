import type { AuditActor, AuditContext, AuditService } from "@repo/audit"
import { Effect } from "effect"

import { ConnectorsAuditRecordError } from "../errors.js"
import type {
  ConnectorConnectionRecord,
  ConnectorExternalArtifactRecord,
  ConnectorSyncJobRecord,
} from "../repository/index.js"
import { connectorAuditActions } from "./actions.js"

export type ConnectorAuditContext = {
  readonly actor?: AuditActor
  readonly context?: AuditContext
}

type ResolveConnectorAuditActorInput = ConnectorAuditContext & {
  readonly createdByUserId?: string | null
}

export function resolveConnectorAuditActor(input: ResolveConnectorAuditActorInput): AuditActor {
  if (input.actor) {
    return input.actor
  }

  if (
    input.createdByUserId !== null &&
    input.createdByUserId !== undefined &&
    input.createdByUserId.length > 0
  ) {
    return {
      id: input.createdByUserId,
      type: "user",
    }
  }

  return {
    type: "system",
  }
}

export function recordConnectorConnectionCreatedAuditEffect(
  auditService: AuditService,
  input: ConnectorAuditContext & {
    readonly connection: ConnectorConnectionRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: connectorAuditActions.connectionCreated,
      actor: resolveConnectorAuditActor({
        actor: input.actor,
        createdByUserId: input.connection.createdByUserId,
      }),
      context: input.context,
      metadata: {
        credentialRefType: input.connection.credentialRefType,
        externalAccountId: input.connection.externalAccountId,
        healthStatus: input.connection.healthStatus,
        providerId: input.connection.providerId,
        status: input.connection.status,
      },
      occurredAt: input.connection.createdAt,
      organizationId: input.connection.organizationId,
      outcome: "success",
      resource: {
        id: input.connection.id,
        type: "connector_connection",
      },
    })
    .pipe(Effect.mapError((cause) => new ConnectorsAuditRecordError({ cause })))
}

export function recordConnectorConnectionHealthCheckedAuditEffect(
  auditService: AuditService,
  input: ConnectorAuditContext & {
    readonly connection: ConnectorConnectionRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: connectorAuditActions.connectionHealthChecked,
      actor: resolveConnectorAuditActor(input),
      context: input.context,
      metadata: {
        healthStatus: input.connection.healthStatus,
        providerId: input.connection.providerId,
        status: input.connection.status,
      },
      occurredAt: input.connection.lastHealthCheckedAt ?? input.connection.updatedAt,
      organizationId: input.connection.organizationId,
      outcome: input.connection.healthStatus === "unhealthy" ? "failure" : "success",
      resource: {
        id: input.connection.id,
        type: "connector_connection",
      },
    })
    .pipe(Effect.mapError((cause) => new ConnectorsAuditRecordError({ cause })))
}

export function recordConnectorSyncStartedAuditEffect(
  auditService: AuditService,
  input: ConnectorAuditContext & {
    readonly syncJob: ConnectorSyncJobRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: connectorAuditActions.syncStarted,
      actor: resolveConnectorAuditActor(input),
      context: input.context,
      metadata: {
        cursorKey: input.syncJob.cursorKey,
        mode: input.syncJob.mode,
        providerId: input.syncJob.providerId,
        status: input.syncJob.status,
      },
      occurredAt: input.syncJob.startedAt,
      organizationId: input.syncJob.organizationId,
      outcome: "success",
      resource: {
        id: input.syncJob.id,
        type: "connector_sync_job",
      },
      target: {
        id: input.syncJob.connectionId,
        type: "connector_connection",
      },
    })
    .pipe(Effect.mapError((cause) => new ConnectorsAuditRecordError({ cause })))
}

export function recordConnectorSyncCompletedAuditEffect(
  auditService: AuditService,
  input: ConnectorAuditContext & {
    readonly syncJob: ConnectorSyncJobRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: connectorAuditActions.syncCompleted,
      actor: resolveConnectorAuditActor(input),
      context: input.context,
      metadata: {
        artifactCount: input.syncJob.artifactCount,
        cursorKey: input.syncJob.cursorKey,
        mode: input.syncJob.mode,
        providerId: input.syncJob.providerId,
        resourceCount: input.syncJob.resourceCount,
        status: input.syncJob.status,
      },
      occurredAt: input.syncJob.completedAt ?? input.syncJob.updatedAt,
      organizationId: input.syncJob.organizationId,
      outcome: "success",
      resource: {
        id: input.syncJob.id,
        type: "connector_sync_job",
      },
      target: {
        id: input.syncJob.connectionId,
        type: "connector_connection",
      },
    })
    .pipe(Effect.mapError((cause) => new ConnectorsAuditRecordError({ cause })))
}

export function recordConnectorSyncFailedAuditEffect(
  auditService: AuditService,
  input: ConnectorAuditContext & {
    readonly syncJob: ConnectorSyncJobRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: connectorAuditActions.syncFailed,
      actor: resolveConnectorAuditActor(input),
      context: input.context,
      metadata: {
        errorCode: input.syncJob.errorCode,
        mode: input.syncJob.mode,
        providerId: input.syncJob.providerId,
        status: input.syncJob.status,
      },
      occurredAt: input.syncJob.failedAt ?? input.syncJob.updatedAt,
      organizationId: input.syncJob.organizationId,
      outcome: "failure",
      resource: {
        id: input.syncJob.id,
        type: "connector_sync_job",
      },
      target: {
        id: input.syncJob.connectionId,
        type: "connector_connection",
      },
    })
    .pipe(Effect.mapError((cause) => new ConnectorsAuditRecordError({ cause })))
}

export function recordConnectorArtifactFetchedAuditEffect(
  auditService: AuditService,
  input: ConnectorAuditContext & {
    readonly artifact: ConnectorExternalArtifactRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: connectorAuditActions.artifactFetched,
      actor: resolveConnectorAuditActor(input),
      context: input.context,
      metadata: {
        byteSize: input.artifact.byteSize,
        checksumSha256: input.artifact.checksumSha256,
        contentType: input.artifact.contentType,
        kind: input.artifact.kind,
        providerId: input.artifact.providerId,
        status: input.artifact.status,
        syncJobId: input.artifact.syncJobId,
      },
      occurredAt: input.artifact.fetchedAt,
      organizationId: input.artifact.organizationId,
      outcome: input.artifact.status === "failed" ? "failure" : "success",
      resource: {
        id: input.artifact.id,
        type: "connector_external_artifact",
      },
      target: {
        id: input.artifact.externalResourceId,
        type: "connector_external_resource",
      },
    })
    .pipe(Effect.mapError((cause) => new ConnectorsAuditRecordError({ cause })))
}
