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
      metadata: {
        actorConfigId: input.actor.configId,
        actorEnvironment: input.actor.environment,
        workspaceSlug: input.workspace.slug,
      },
      organizationId: input.workspace.organizationId,
      outcome: "success",
      resource: {
        id: input.workspace.id,
        type: workspaceResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new WorkspaceAuditRecordError({ cause })))
}
