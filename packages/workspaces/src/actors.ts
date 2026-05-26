import type { AccessActorInput, AccessPermissionGrant } from "@repo/access"
import type { AuditActorType } from "@repo/audit"

export type WorkspaceAccessAuthorizationInput = {
  readonly actor: AccessActorInput
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly AccessPermissionGrant[]
}

export type WorkspaceActorContext = {
  readonly actorId?: string | null
  readonly actorType: AuditActorType
  readonly authorization?: WorkspaceAccessAuthorizationInput
  readonly configId?: string | null
  readonly environment?: string | null
  readonly organizationId: string | null
}
