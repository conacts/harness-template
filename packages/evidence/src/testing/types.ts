export const evidenceTestDate = new Date("2026-05-22T00:00:00.000Z")

export type EvidenceScenarioCleanupOperation = "archive" | "delete" | "manual" | "reset"

export type EvidenceScenarioResourceReference = {
  readonly label?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type EvidenceScenarioCleanupHint = {
  readonly operation: EvidenceScenarioCleanupOperation
  readonly order: number
  readonly reason?: string | null
  readonly resourceId: string
  readonly resourceType: string
}
