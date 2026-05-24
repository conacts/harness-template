export const agentsTestDate = new Date("2026-01-01T00:00:00.000Z")

export type AgentScenarioCleanupOperation = "archive" | "delete" | "manual" | "reset"

export type AgentScenarioResourceReference = {
  readonly label?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type AgentScenarioCleanupHint = {
  readonly operation: AgentScenarioCleanupOperation
  readonly order: number
  readonly reason?: string | null
  readonly resourceId: string
  readonly resourceType: string
}
