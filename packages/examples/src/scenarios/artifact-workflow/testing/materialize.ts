import { Effect } from "effect"

import { materializeArtifactWorkflowAgentChatEffect } from "./agent-chat.js"
import { materializeArtifactWorkflowDocumentEvidenceEffect } from "./document-evidence.js"
import { materializeArtifactWorkflowExportEffect } from "./export-artifact.js"
import { materializeArtifactWorkflowIdentityEffect } from "./identity.js"
import { createMaterializedArtifactWorkflowResolvedExample } from "./resolved.js"
import { createArtifactWorkflowStorageService } from "./storage.js"
import type {
  MaterializedArtifactWorkflow,
  MaterializeArtifactWorkflowExampleInput,
} from "./types.js"

export type {
  DbClientModule,
  MaterializedArtifactWorkflow,
  MaterializeArtifactWorkflowExampleInput,
} from "./types.js"

export const materializeArtifactWorkflowExampleEffect = Effect.fn(
  "examples.testing.materializeArtifactWorkflow"
)(function* (input: MaterializeArtifactWorkflowExampleInput) {
  const identity = yield* materializeArtifactWorkflowIdentityEffect(input)
  const storageService = createArtifactWorkflowStorageService(input.runId)
  const documentEvidence = yield* materializeArtifactWorkflowDocumentEvidenceEffect({
    actor: identity.actor,
    auditContext: identity.auditContext,
    organizationId: identity.organizationRecord.id,
    runId: input.runId,
    storageService,
    userId: identity.userRecord.id,
    workspaceId: identity.workspace.id,
  })
  const exportResult = yield* materializeArtifactWorkflowExportEffect({
    actor: identity.actor,
    auditContext: identity.auditContext,
    documentEvidence,
    organizationId: identity.organizationRecord.id,
    runId: input.runId,
    storageService,
    userId: identity.userRecord.id,
    workspaceId: identity.workspace.id,
  })
  const agentChat = yield* materializeArtifactWorkflowAgentChatEffect({
    actor: identity.actor,
    auditContext: identity.auditContext,
    exportResult,
    organizationId: identity.organizationRecord.id,
    runId: input.runId,
    storageService,
    userId: identity.userRecord.id,
    workspaceId: identity.workspace.id,
  })
  const resolvedExample = createMaterializedArtifactWorkflowResolvedExample({
    agentChat,
    documentEvidence,
    exportResult,
    identity,
    runId: input.runId,
  })

  return {
    agentArtifact: agentChat.agentArtifact,
    agentPermissionSnapshot: agentChat.agentPermissionSnapshot,
    agentProfile: agentChat.agentProfile,
    agentRun: agentChat.agentRun,
    agentRunStep: agentChat.agentRunStep,
    agentToolInvocation: agentChat.agentToolInvocation,
    chat: agentChat.chat,
    chatAgentParticipant: agentChat.chatAgentParticipant,
    chatAssistantMessage: agentChat.chatAssistantMessage,
    chatStream: agentChat.chatStream,
    chatUserMessage: agentChat.chatUserMessage,
    chatUserParticipant: agentChat.chatUserParticipant,
    context: agentChat.context,
    document: documentEvidence.documentRecord,
    documentChunks: documentEvidence.documentChunks,
    evidenceClaim: documentEvidence.supportedClaim,
    exportArtifact: exportResult.exportArtifact,
    exportStorageObject: exportResult.exportStorageObject,
    member: identity.memberRecord,
    organization: identity.organizationRecord,
    resolvedExample,
    sourceStorageObject: documentEvidence.sourceStorageObject,
    user: identity.userRecord,
    workspace: identity.workspace,
  } satisfies MaterializedArtifactWorkflow
})
