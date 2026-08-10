import type { MaterializedArtifactWorkflowIdentity } from "./identity.js"
import type { ArtifactWorkflowMaterializationContext } from "./types.js"

type ArtifactWorkflowMaterializationIdentity = Pick<
  MaterializedArtifactWorkflowIdentity,
  "actor" | "auditContext" | "organizationRecord" | "userRecord" | "workspace"
>

export function createArtifactWorkflowMaterializationContext(input: {
  readonly identity: ArtifactWorkflowMaterializationIdentity
  readonly runId: string
  readonly storageService: ArtifactWorkflowMaterializationContext["storageService"]
}): ArtifactWorkflowMaterializationContext {
  return {
    actor: input.identity.actor,
    auditContext: input.identity.auditContext,
    organizationId: input.identity.organizationRecord.id,
    runId: input.runId,
    storageService: input.storageService,
    userId: input.identity.userRecord.id,
    workspaceId: input.identity.workspace.id,
  }
}
