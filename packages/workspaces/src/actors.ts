import type { AuditActorType } from "@repo/audit"

export type WorkspaceActorContext = {
  readonly actorId?: string | null
  readonly actorType: AuditActorType
  readonly configId?: string | null
  readonly environment?: string | null
  readonly organizationId: string | null
}
