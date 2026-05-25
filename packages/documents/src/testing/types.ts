export const documentsTestDate = new Date("2026-05-20T00:00:00.000Z")

export type DocumentScenarioCleanupOperation = "archive" | "delete" | "manual" | "reset"

export type DocumentScenarioResourceReference = {
  readonly label?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type DocumentScenarioCleanupHint = {
  readonly operation: DocumentScenarioCleanupOperation
  readonly order: number
  readonly reason?: string | null
  readonly resourceId: string
  readonly resourceType: string
}
