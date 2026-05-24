import type { ExampleName } from "../examples.js"

export type ResolvedExampleCleanupOperation = "archive" | "delete" | "manual" | "reset"

export type ResolvedExampleResourceReference = {
  readonly label?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ResolvedExampleCleanupHint = {
  readonly operation: ResolvedExampleCleanupOperation
  readonly order: number
  readonly reason?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ResolvedExampleMetadata = Readonly<Record<string, unknown>>

export type ResolvedExample = {
  readonly agentRunIds: readonly string[]
  readonly chatIds: readonly string[]
  readonly cleanupHints: readonly ResolvedExampleCleanupHint[]
  readonly createdAt: Date
  readonly documentIds: readonly string[]
  readonly evidenceClaimIds: readonly string[]
  readonly exportArtifactIds: readonly string[]
  readonly id: string
  readonly metadataJson: ResolvedExampleMetadata
  readonly name: ExampleName
  readonly organizationId: string
  readonly resources: readonly ResolvedExampleResourceReference[]
  readonly storageObjectIds: readonly string[]
  readonly userIds: readonly string[]
  readonly workspaceId: string
}

export type CreateResolvedExampleInput = {
  readonly agentRunIds?: readonly string[]
  readonly chatIds?: readonly string[]
  readonly cleanupHints?: readonly ResolvedExampleCleanupHint[]
  readonly createdAt: Date
  readonly documentIds?: readonly string[]
  readonly evidenceClaimIds?: readonly string[]
  readonly exportArtifactIds?: readonly string[]
  readonly id: string
  readonly metadataJson?: ResolvedExampleMetadata
  readonly name: ExampleName
  readonly organizationId: string
  readonly resources?: readonly ResolvedExampleResourceReference[]
  readonly storageObjectIds?: readonly string[]
  readonly userIds?: readonly string[]
  readonly workspaceId: string
}
