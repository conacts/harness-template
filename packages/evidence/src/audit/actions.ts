export const evidenceAuditActions = {
  citationAttached: "evidence.citation.attached",
  claimCreated: "evidence.claim.created",
  supportStatusUpdated: "evidence.claim.support_status.updated",
} as const

export type EvidenceAuditAction = (typeof evidenceAuditActions)[keyof typeof evidenceAuditActions]
