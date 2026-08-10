import { createResolvedExample } from "../../../resolved-examples/index.js"
import type { ResolvedExample } from "../../../resolved-examples/index.js"
import { artifactWorkflowExampleDate, artifactWorkflowExampleName } from "../definition.js"
import {
  createMaterializedArtifactWorkflowCleanupHints,
  createMaterializedArtifactWorkflowGraph,
} from "../graph.js"
import type { MaterializedArtifactWorkflowAgentChat } from "./agent-chat.js"
import type { MaterializedArtifactWorkflowDocumentEvidence } from "./document-evidence.js"
import type { MaterializedArtifactWorkflowExport } from "./export-artifact.js"
import type { MaterializedArtifactWorkflowIdentity } from "./identity.js"

export function createMaterializedArtifactWorkflowResolvedExample(input: {
  readonly agentChat: MaterializedArtifactWorkflowAgentChat
  readonly documentEvidence: MaterializedArtifactWorkflowDocumentEvidence
  readonly exportResult: MaterializedArtifactWorkflowExport
  readonly identity: MaterializedArtifactWorkflowIdentity
  readonly runId: string
}): ResolvedExample<typeof artifactWorkflowExampleName> {
  return createResolvedExample({
    cleanupHints: createMaterializedArtifactWorkflowCleanupHints({
      agentArtifactId: input.agentChat.agentArtifact.id,
      agentPermissionSnapshotId: input.agentChat.agentPermissionSnapshot.id,
      agentProfileId: input.agentChat.agentProfile.id,
      agentRunId: input.agentChat.agentRun.id,
      agentRunStepId: input.agentChat.agentRunStep.id,
      agentToolInvocationId: input.agentChat.agentToolInvocation.id,
      chatAgentParticipantId: input.agentChat.chatAgentParticipant.id,
      chatAssistantMessageId: input.agentChat.chatAssistantMessage.id,
      chatId: input.agentChat.chat.id,
      chatStreamId: input.agentChat.chatStream.id,
      chatUserMessageId: input.agentChat.chatUserMessage.id,
      chatUserParticipantId: input.agentChat.chatUserParticipant.id,
      documentChunkId: input.documentEvidence.documentChunk.id,
      documentId: input.documentEvidence.documentRecord.id,
      documentParseRunId: input.documentEvidence.parseRun.id,
      documentSourceSpanId: input.documentEvidence.documentSourceSpan.id,
      documentVersionId: input.documentEvidence.documentVersion.id,
      evidenceCitationId: input.documentEvidence.evidenceCitation.id,
      evidenceClaimId: input.documentEvidence.supportedClaim.id,
      exportArtifactId: input.exportResult.exportArtifact.id,
      exportStorageObjectId: input.exportResult.exportStorageObject.id,
      memberId: input.identity.memberRecord.id,
      organizationId: input.identity.organizationRecord.id,
      sourceStorageObjectId: input.documentEvidence.sourceStorageObject.id,
      userId: input.identity.userRecord.id,
      workspaceId: input.identity.workspace.id,
    }),
    createdAt: artifactWorkflowExampleDate,
    graph: createMaterializedArtifactWorkflowGraph({
      agentArtifactId: input.agentChat.agentArtifact.id,
      agentPermissionSnapshotId: input.agentChat.agentPermissionSnapshot.id,
      agentProfileId: input.agentChat.agentProfile.id,
      agentRunId: input.agentChat.agentRun.id,
      agentRunStepId: input.agentChat.agentRunStep.id,
      agentToolInvocationId: input.agentChat.agentToolInvocation.id,
      chatAgentParticipantId: input.agentChat.chatAgentParticipant.id,
      chatAssistantMessageId: input.agentChat.chatAssistantMessage.id,
      chatId: input.agentChat.chat.id,
      chatStreamId: input.agentChat.chatStream.id,
      chatUserMessageId: input.agentChat.chatUserMessage.id,
      chatUserParticipantId: input.agentChat.chatUserParticipant.id,
      documentChunkId: input.documentEvidence.documentChunk.id,
      documentId: input.documentEvidence.documentRecord.id,
      documentParseRunId: input.documentEvidence.parseRun.id,
      documentSourceSpanId: input.documentEvidence.documentSourceSpan.id,
      documentVersionId: input.documentEvidence.documentVersion.id,
      evidenceCitationId: input.documentEvidence.evidenceCitation.id,
      evidenceClaimId: input.documentEvidence.supportedClaim.id,
      exportArtifactId: input.exportResult.exportArtifact.id,
      exportStorageObjectId: input.exportResult.exportStorageObject.id,
      memberId: input.identity.memberRecord.id,
      organizationId: input.identity.organizationRecord.id,
      sourceStorageObjectId: input.documentEvidence.sourceStorageObject.id,
      userId: input.identity.userRecord.id,
      workspaceId: input.identity.workspace.id,
    }),
    id: `resolved_example_examples_int_${input.runId}`,
    metadataValues: {
      materialized: true,
      source: "db-backed-composition-test",
    },
    name: artifactWorkflowExampleName,
  })
}
