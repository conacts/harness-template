import type { DemoScenarioName } from "../demo-data.js"

export type DemoScenarioCleanupOperation = "archive" | "delete" | "manual" | "reset"

export type DemoScenarioResourceReference = {
  readonly label?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type DemoScenarioCleanupHint = {
  readonly operation: DemoScenarioCleanupOperation
  readonly order: number
  readonly reason?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type DemoScenarioManifestMetadata = Readonly<Record<string, unknown>>

export type DemoScenarioManifest = {
  readonly agentRunIds: readonly string[]
  readonly chatIds: readonly string[]
  readonly cleanupHints: readonly DemoScenarioCleanupHint[]
  readonly createdAt: Date
  readonly documentIds: readonly string[]
  readonly evidenceClaimIds: readonly string[]
  readonly exportArtifactIds: readonly string[]
  readonly id: string
  readonly metadataJson: DemoScenarioManifestMetadata
  readonly name: DemoScenarioName
  readonly organizationId: string
  readonly resources: readonly DemoScenarioResourceReference[]
  readonly storageObjectIds: readonly string[]
  readonly userIds: readonly string[]
  readonly workspaceId: string
}

export type CreateDemoScenarioManifestInput = {
  readonly agentRunIds?: readonly string[]
  readonly chatIds?: readonly string[]
  readonly cleanupHints?: readonly DemoScenarioCleanupHint[]
  readonly createdAt: Date
  readonly documentIds?: readonly string[]
  readonly evidenceClaimIds?: readonly string[]
  readonly exportArtifactIds?: readonly string[]
  readonly id: string
  readonly metadataJson?: DemoScenarioManifestMetadata
  readonly name: DemoScenarioName
  readonly organizationId: string
  readonly resources?: readonly DemoScenarioResourceReference[]
  readonly storageObjectIds?: readonly string[]
  readonly userIds?: readonly string[]
  readonly workspaceId: string
}
