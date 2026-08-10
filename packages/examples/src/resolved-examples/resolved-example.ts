import type {
  CreateResolvedExampleInput,
  ExampleCleanupHint,
  ExampleCleanupHintInput,
  ExampleGraph,
  ExampleGraphInput,
  ExampleResourceReference,
  ExampleResourceReferenceInput,
  ResolvedExample,
} from "./types.js"
import { resolvedExampleContractVersion } from "./types.js"

export function createResolvedExample<const Name extends string>(
  input: CreateResolvedExampleInput<Name>
): ResolvedExample<Name> {
  const graph = normalizeExampleGraph(input.graph)

  return {
    contractVersion: resolvedExampleContractVersion,
    createdAt: input.createdAt,
    graph,
    id: input.id,
    kind: "resolved_example",
    metadata: {
      cleanupHints: normalizeCleanupHints(input.cleanupHints ?? []),
      values: input.metadataValues ?? {},
    },
    name: input.name,
  }
}

export function createExampleResourceKey(resourceType: string, resourceId: string): string {
  return `${resourceType}:${resourceId}`
}

function normalizeExampleGraph(input: ExampleGraphInput): ExampleGraph {
  const resources = normalizeResources(input.resources)
  const resourceKeys = resources.map((resource) => resource.resourceKey)
  const primaryResourceKey =
    typeof input.primaryResourceKey === "string" &&
    input.primaryResourceKey.length > 0 &&
    resourceKeys.includes(input.primaryResourceKey)
      ? input.primaryResourceKey
      : (resourceKeys[0] ?? null)

  return {
    agentRunIds: sortUnique(input.agentRunIds),
    chatIds: sortUnique(input.chatIds),
    documentIds: sortUnique(input.documentIds),
    evidenceClaimIds: sortUnique(input.evidenceClaimIds),
    exportArtifactIds: sortUnique(input.exportArtifactIds),
    organizationId: input.organizationId,
    primaryResourceKey,
    resourceKeys,
    resources,
    storageObjectIds: sortUnique(input.storageObjectIds),
    userIds: sortUnique(input.userIds),
    workspaceId: input.workspaceId,
  }
}

function normalizeResources(
  resources: readonly ExampleResourceReferenceInput[]
): readonly ExampleResourceReference[] {
  const resourcesByKey = new Map<string, ExampleResourceReference>()

  for (const resource of resources) {
    const resourceKey = createExampleResourceKey(resource.resourceType, resource.resourceId)

    if (resourcesByKey.has(resourceKey)) {
      continue
    }

    resourcesByKey.set(resourceKey, {
      label: resource.label ?? null,
      lifecycle: resource.lifecycle ?? "created",
      ownerPackage: resource.ownerPackage ?? null,
      resourceId: resource.resourceId,
      resourceKey,
      resourceType: resource.resourceType,
    })
  }

  return [...resourcesByKey.values()].sort(compareResources)
}

function normalizeCleanupHints(
  cleanupHints: readonly ExampleCleanupHintInput[]
): readonly ExampleCleanupHint[] {
  const hintsByKey = new Map<string, ExampleCleanupHint>()

  for (const hint of cleanupHints) {
    const resourceKey = createExampleResourceKey(hint.resourceType, hint.resourceId)
    const cleanupKey = `${hint.operation}:${resourceKey}`

    if (hintsByKey.has(cleanupKey)) {
      continue
    }

    hintsByKey.set(cleanupKey, {
      operation: hint.operation,
      order: hint.order,
      reason: hint.reason ?? null,
      resourceId: hint.resourceId,
      resourceKey,
      resourceType: hint.resourceType,
    })
  }

  return [...hintsByKey.values()].sort(compareCleanupHints)
}

function compareResources(left: ExampleResourceReference, right: ExampleResourceReference): number {
  return left.resourceKey.localeCompare(right.resourceKey)
}

function compareCleanupHints(left: ExampleCleanupHint, right: ExampleCleanupHint): number {
  const orderDifference = left.order - right.order

  if (orderDifference !== 0) {
    return orderDifference
  }

  return left.resourceKey.localeCompare(right.resourceKey)
}

function sortUnique(values: readonly string[]): readonly string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right))
}
