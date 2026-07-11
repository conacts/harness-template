import type { AuditMetadataInput } from "./metadata.js"

export const auditActorTypes = ["user", "api_key", "system", "workflow", "connector", "ai"] as const

export type AuditActorType = (typeof auditActorTypes)[number]

export const auditOutcomes = ["success", "failure", "denied", "skipped"] as const

export type AuditOutcome = (typeof auditOutcomes)[number]

export type AuditActor = {
  readonly id?: string | null
  readonly type: AuditActorType
}

export type AuditResource = {
  readonly id: string
  readonly type: string
}

export type AuditContext = {
  readonly correlationId?: string | null
  readonly idempotencyKey?: string | null
  readonly requestId?: string | null
  readonly workflowRunId?: string | null
}

export type RecordAuditEventInput = {
  readonly action: string
  readonly actor: AuditActor
  readonly context?: AuditContext
  readonly message?: string | null
  readonly metadata?: AuditMetadataInput | null
  readonly occurredAt?: Date
  readonly organizationId: string
  readonly outcome: AuditOutcome
  readonly resource: AuditResource
  readonly target?: AuditResource | null
}

export type ListAuditEventsInput = {
  readonly action?: string
  readonly idempotencyKey?: string | null
  readonly limit?: number
  readonly organizationId: string
  readonly resource?: AuditResource
}

export type GetResourceTimelineInput = {
  readonly limit?: number
  readonly organizationId: string
  readonly resource: AuditResource
}
