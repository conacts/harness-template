export const evidenceClaimSupportStatuses = [
  "unassessed",
  "supported",
  "partially_supported",
  "unsupported",
  "contradicted",
] as const

export type EvidenceClaimSupportStatus = (typeof evidenceClaimSupportStatuses)[number]

export const evidenceCitationRelations = ["supports", "contradicts", "related"] as const

export type EvidenceCitationRelation = (typeof evidenceCitationRelations)[number]
