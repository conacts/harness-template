import type { ExampleScenarioName } from "../examples.js"

export type ExampleScenarioCleanupOperation = "archive" | "delete" | "manual" | "reset"

export type ExampleScenarioResourceReference = {
  readonly label?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ExampleScenarioCleanupHint = {
  readonly operation: ExampleScenarioCleanupOperation
  readonly order: number
  readonly reason?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ExampleScenarioManifestMetadata = Readonly<Record<string, unknown>>

export type ExampleScenarioManifest = {
  readonly agentRunIds: readonly string[]
  readonly chatIds: readonly string[]
  readonly cleanupHints: readonly ExampleScenarioCleanupHint[]
  readonly createdAt: Date
  readonly documentIds: readonly string[]
  readonly evidenceClaimIds: readonly string[]
  readonly exportArtifactIds: readonly string[]
  readonly id: string
  readonly metadataJson: ExampleScenarioManifestMetadata
  readonly name: ExampleScenarioName
  readonly organizationId: string
  readonly resources: readonly ExampleScenarioResourceReference[]
  readonly storageObjectIds: readonly string[]
  readonly userIds: readonly string[]
  readonly workspaceId: string
}

export type CreateExampleScenarioManifestInput = {
  readonly agentRunIds?: readonly string[]
  readonly chatIds?: readonly string[]
  readonly cleanupHints?: readonly ExampleScenarioCleanupHint[]
  readonly createdAt: Date
  readonly documentIds?: readonly string[]
  readonly evidenceClaimIds?: readonly string[]
  readonly exportArtifactIds?: readonly string[]
  readonly id: string
  readonly metadataJson?: ExampleScenarioManifestMetadata
  readonly name: ExampleScenarioName
  readonly organizationId: string
  readonly resources?: readonly ExampleScenarioResourceReference[]
  readonly storageObjectIds?: readonly string[]
  readonly userIds?: readonly string[]
  readonly workspaceId: string
}
