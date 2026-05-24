import type { ExampleName } from "../examples.js"

export type ExampleCleanupOperation = "archive" | "delete" | "manual" | "reset"

export type ExampleResourceReference = {
  readonly label?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ExampleCleanupHint = {
  readonly operation: ExampleCleanupOperation
  readonly order: number
  readonly reason?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ExampleGraph = {
  readonly agentRunIds: readonly string[]
  readonly chatIds: readonly string[]
  readonly documentIds: readonly string[]
  readonly evidenceClaimIds: readonly string[]
  readonly exportArtifactIds: readonly string[]
  readonly organizationId: string
  readonly resources: readonly ExampleResourceReference[]
  readonly storageObjectIds: readonly string[]
  readonly userIds: readonly string[]
  readonly workspaceId: string
}

export type ExampleMetadata = {
  readonly cleanupHints: readonly ExampleCleanupHint[]
  readonly values: Readonly<Record<string, unknown>>
}

export type ResolvedExample = {
  readonly createdAt: Date
  readonly graph: ExampleGraph
  readonly id: string
  readonly metadata: ExampleMetadata
  readonly name: ExampleName
}

export type CreateResolvedExampleInput = {
  readonly cleanupHints?: readonly ExampleCleanupHint[]
  readonly createdAt: Date
  readonly graph: ExampleGraph
  readonly id: string
  readonly metadataValues?: Readonly<Record<string, unknown>>
  readonly name: ExampleName
}
