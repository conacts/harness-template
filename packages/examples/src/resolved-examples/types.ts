import type { ExampleName } from "../examples.js"

export const resolvedExampleContractVersion = 1

export type ExampleCleanupOperation = "archive" | "delete" | "manual" | "reset"

export type ExampleResourceLifecycle = "created" | "referenced"

export type ExampleResourceReferenceInput = {
  readonly label?: string | null
  readonly lifecycle?: ExampleResourceLifecycle
  readonly ownerPackage?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ExampleResourceReference = {
  readonly label: string | null
  readonly lifecycle: ExampleResourceLifecycle
  readonly ownerPackage: string | null
  readonly resourceId: string
  readonly resourceKey: string
  readonly resourceType: string
}

export type ExampleCleanupHintInput = {
  readonly operation: ExampleCleanupOperation
  readonly order: number
  readonly reason?: string | null
  readonly resourceId: string
  readonly resourceType: string
}

export type ExampleCleanupHint = {
  readonly operation: ExampleCleanupOperation
  readonly order: number
  readonly reason: string | null
  readonly resourceId: string
  readonly resourceKey: string
  readonly resourceType: string
}

export type ExampleGraphInput = {
  readonly agentRunIds: readonly string[]
  readonly chatIds: readonly string[]
  readonly documentIds: readonly string[]
  readonly evidenceClaimIds: readonly string[]
  readonly exportArtifactIds: readonly string[]
  readonly organizationId: string
  readonly primaryResourceKey?: string | null
  readonly resources: readonly ExampleResourceReferenceInput[]
  readonly storageObjectIds: readonly string[]
  readonly userIds: readonly string[]
  readonly workspaceId: string
}

export type ExampleGraph = Omit<ExampleGraphInput, "primaryResourceKey" | "resources"> & {
  readonly primaryResourceKey: string | null
  readonly resourceKeys: readonly string[]
  readonly resources: readonly ExampleResourceReference[]
}

export type ExampleMetadata = {
  readonly cleanupHints: readonly ExampleCleanupHint[]
  readonly values: Readonly<Record<string, unknown>>
}

export type ResolvedExample = {
  readonly contractVersion: typeof resolvedExampleContractVersion
  readonly createdAt: Date
  readonly graph: ExampleGraph
  readonly id: string
  readonly kind: "resolved_example"
  readonly metadata: ExampleMetadata
  readonly name: ExampleName
}

export type CreateResolvedExampleInput = {
  readonly cleanupHints?: readonly ExampleCleanupHintInput[]
  readonly createdAt: Date
  readonly graph: ExampleGraphInput
  readonly id: string
  readonly metadataValues?: Readonly<Record<string, unknown>>
  readonly name: ExampleName
}
