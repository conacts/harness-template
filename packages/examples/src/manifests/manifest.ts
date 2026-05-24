import type { CreateExampleScenarioManifestInput, ExampleScenarioManifest } from "./types.js"

export function createExampleScenarioManifest(
  input: CreateExampleScenarioManifestInput
): ExampleScenarioManifest {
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
