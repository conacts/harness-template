import type { CreateResolvedExampleInput, ResolvedExample } from "./types.js"

export function createResolvedExample(input: CreateResolvedExampleInput): ResolvedExample {
  return {
    agentRunIds: input.agentRunIds ?? [],
    chatIds: input.chatIds ?? [],
    cleanupHints: input.cleanupHints ?? [],
    createdAt: input.createdAt,
    documentIds: input.documentIds ?? [],
    evidenceClaimIds: input.evidenceClaimIds ?? [],
    exportArtifactIds: input.exportArtifactIds ?? [],
    id: input.id,
    metadataJson: input.metadataJson ?? {},
    name: input.name,
    organizationId: input.organizationId,
    resources: input.resources ?? [],
    storageObjectIds: input.storageObjectIds ?? [],
    userIds: input.userIds ?? [],
    workspaceId: input.workspaceId,
  }
}
