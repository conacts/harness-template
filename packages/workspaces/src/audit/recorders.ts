import type { AuditService } from "@repo/audit"
import { Effect } from "effect"

import type { WorkspaceActorContext } from "../actors.js"
import { WorkspaceAuditRecordError } from "../errors.js"
import { workspaceResourceType } from "../workspaces.js"
import type { WorkspaceRecord } from "../repository.js"
import { workspaceAuditActions } from "./actions.js"

export function recordWorkspaceCreatedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: WorkspaceActorContext
    readonly workspace: WorkspaceRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: workspaceAuditActions.created,
      actor: {
        id: input.actor.actorId,
        type: input.actor.actorType,
      },
      message: "Workspace created.",
      metadata: createWorkspaceAuditMetadata(input.actor, {
        workspaceSlug: input.workspace.slug,
      }),
      organizationId: input.workspace.organizationId,
      outcome: "success",
      resource: {
        id: input.workspace.id,
        type: workspaceResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new WorkspaceAuditRecordError({ cause })))
}

export function recordWorkspaceUpdatedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: WorkspaceActorContext
    readonly updatedFields: readonly string[]
    readonly workspace: WorkspaceRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: workspaceAuditActions.updated,
      actor: {
        id: input.actor.actorId,
        type: input.actor.actorType,
      },
      message: "Workspace updated.",
      metadata: createWorkspaceAuditMetadata(input.actor, {
        updatedFields: input.updatedFields,
        workspaceSlug: input.workspace.slug,
      }),
      organizationId: input.workspace.organizationId,
      outcome: "success",
      resource: {
        id: input.workspace.id,
        type: workspaceResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new WorkspaceAuditRecordError({ cause })))
}

export function recordWorkspaceDeletedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: WorkspaceActorContext
    readonly workspace: WorkspaceRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: workspaceAuditActions.deleted,
      actor: {
        id: input.actor.actorId,
        type: input.actor.actorType,
      },
      message: "Workspace deleted.",
      metadata: createWorkspaceAuditMetadata(input.actor, {
        workspaceSlug: input.workspace.slug,
      }),
      organizationId: input.workspace.organizationId,
      outcome: "success",
      resource: {
        id: input.workspace.id,
        type: workspaceResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new WorkspaceAuditRecordError({ cause })))
}

function createWorkspaceAuditMetadata(
  actor: WorkspaceActorContext,
  metadata: Readonly<Record<string, unknown>>
): Readonly<Record<string, unknown>> {
  return {
    ...(actor.configId === undefined ? {} : { actorConfigId: actor.configId }),
    ...(actor.environment === undefined ? {} : { actorEnvironment: actor.environment }),
    ...metadata,
  }
}
