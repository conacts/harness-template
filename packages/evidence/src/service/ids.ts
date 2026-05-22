export function createEvidenceClaimId(): string {
  return `eclaim_${crypto.randomUUID()}`
}

export function createEvidenceCitationId(): string {
  return `ecite_${crypto.randomUUID()}`
}
