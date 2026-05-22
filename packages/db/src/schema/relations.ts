import { relations } from "drizzle-orm"

import { account } from "./accounts.js"
import {
  agentApprovalRequest,
  agentArtifact,
  agentPermissionSnapshot,
  agentProfile,
  agentRun,
  agentRunStep,
  agentToolInvocation,
} from "./agents.js"
import { aiGeneration } from "./ai-generations.js"
import { auditEvent } from "./audit-events.js"
import {
  conversation,
  conversationMessage,
  conversationMessageAttachment,
  conversationMessageCitation,
  conversationParticipant,
  conversationStream,
} from "./conversations.js"
import {
  document,
  documentChunk,
  documentParseRun,
  documentSourceSpan,
  documentVersion,
} from "./documents.js"
import { invitation } from "./invitations.js"
import { member } from "./memberships.js"
import { organization } from "./organizations.js"
import { workspace } from "./workspaces.js"
import { session } from "./sessions.js"
import { storageObject } from "./storage-objects.js"
import { user } from "./users.js"

export const userRelations = relations(user, ({ many }) => ({
  accounts: many(account),
  agentApprovalsResolved: many(agentApprovalRequest),
  aiGenerationsCreated: many(aiGeneration),
  conversationsOwned: many(conversation),
  conversationParticipants: many(conversationParticipant),
  invitationsSent: many(invitation),
  members: many(member),
  sessions: many(session),
  storageObjectsCreated: many(storageObject),
}))

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}))

export const sessionRelations = relations(session, ({ one }) => ({
  activeOrganization: one(organization, {
    fields: [session.activeOrganizationId],
    references: [organization.id],
  }),
  impersonator: one(user, {
    fields: [session.impersonatedBy],
    references: [user.id],
  }),
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}))

export const organizationRelations = relations(organization, ({ many }) => ({
  agentApprovalRequests: many(agentApprovalRequest),
  agentArtifacts: many(agentArtifact),
  agentPermissionSnapshots: many(agentPermissionSnapshot),
  agentProfiles: many(agentProfile),
  agentRuns: many(agentRun),
  agentRunSteps: many(agentRunStep),
  agentToolInvocations: many(agentToolInvocation),
  aiGenerations: many(aiGeneration),
  auditEvents: many(auditEvent),
  conversationMessageAttachments: many(conversationMessageAttachment),
  conversationMessageCitations: many(conversationMessageCitation),
  conversationMessages: many(conversationMessage),
  conversationParticipants: many(conversationParticipant),
  conversationStreams: many(conversationStream),
  conversations: many(conversation),
  documentChunks: many(documentChunk),
  documentParseRuns: many(documentParseRun),
  documentSourceSpans: many(documentSourceSpan),
  documentVersions: many(documentVersion),
  documents: many(document),
  invitations: many(invitation),
  members: many(member),
  workspaces: many(workspace),
  sessions: many(session),
  storageObjects: many(storageObject),
}))

export const memberRelations = relations(member, ({ one }) => ({
  organization: one(organization, {
    fields: [member.organizationId],
    references: [organization.id],
  }),
  user: one(user, {
    fields: [member.userId],
    references: [user.id],
  }),
}))

export const invitationRelations = relations(invitation, ({ one }) => ({
  inviter: one(user, {
    fields: [invitation.inviterId],
    references: [user.id],
  }),
  organization: one(organization, {
    fields: [invitation.organizationId],
    references: [organization.id],
  }),
}))

export const workspaceRelations = relations(workspace, ({ many, one }) => ({
  agentApprovalRequests: many(agentApprovalRequest),
  agentArtifacts: many(agentArtifact),
  agentPermissionSnapshots: many(agentPermissionSnapshot),
  agentRuns: many(agentRun),
  agentRunSteps: many(agentRunStep),
  agentToolInvocations: many(agentToolInvocation),
  aiGenerations: many(aiGeneration),
  conversationMessageAttachments: many(conversationMessageAttachment),
  conversationMessageCitations: many(conversationMessageCitation),
  conversationMessages: many(conversationMessage),
  conversationParticipants: many(conversationParticipant),
  conversationStreams: many(conversationStream),
  conversations: many(conversation),
  organization: one(organization, {
    fields: [workspace.organizationId],
    references: [organization.id],
  }),
}))

export const aiGenerationRelations = relations(aiGeneration, ({ many, one }) => ({
  agentRunSteps: many(agentRunStep),
  agentToolInvocations: many(agentToolInvocation),
  conversationMessages: many(conversationMessage),
  conversationStreams: many(conversationStream),
  createdByUser: one(user, {
    fields: [aiGeneration.createdByUserId],
    references: [user.id],
  }),
  organization: one(organization, {
    fields: [aiGeneration.organizationId],
    references: [organization.id],
  }),
  workspace: one(workspace, {
    fields: [aiGeneration.workspaceId],
    references: [workspace.id],
  }),
}))

export const documentRelations = relations(document, ({ many, one }) => ({
  agentArtifacts: many(agentArtifact),
  chunks: many(documentChunk),
  conversationMessageCitations: many(conversationMessageCitation),
  createdByUser: one(user, {
    fields: [document.createdByUserId],
    references: [user.id],
  }),
  organization: one(organization, {
    fields: [document.organizationId],
    references: [organization.id],
  }),
  parseRuns: many(documentParseRun),
  sourceSpans: many(documentSourceSpan),
  versions: many(documentVersion),
}))

export const documentVersionRelations = relations(documentVersion, ({ many, one }) => ({
  chunks: many(documentChunk),
  document: one(document, {
    fields: [documentVersion.documentId],
    references: [document.id],
  }),
  organization: one(organization, {
    fields: [documentVersion.organizationId],
    references: [organization.id],
  }),
  parseRuns: many(documentParseRun),
  sourceSpans: many(documentSourceSpan),
  storageObject: one(storageObject, {
    fields: [documentVersion.storageObjectId],
    references: [storageObject.id],
  }),
}))

export const documentParseRunRelations = relations(documentParseRun, ({ many, one }) => ({
  chunks: many(documentChunk),
  document: one(document, {
    fields: [documentParseRun.documentId],
    references: [document.id],
  }),
  documentVersion: one(documentVersion, {
    fields: [documentParseRun.documentVersionId],
    references: [documentVersion.id],
  }),
  organization: one(organization, {
    fields: [documentParseRun.organizationId],
    references: [organization.id],
  }),
}))

export const documentChunkRelations = relations(documentChunk, ({ many, one }) => ({
  conversationMessageCitations: many(conversationMessageCitation),
  document: one(document, {
    fields: [documentChunk.documentId],
    references: [document.id],
  }),
  documentParseRun: one(documentParseRun, {
    fields: [documentChunk.documentParseRunId],
    references: [documentParseRun.id],
  }),
  documentVersion: one(documentVersion, {
    fields: [documentChunk.documentVersionId],
    references: [documentVersion.id],
  }),
  organization: one(organization, {
    fields: [documentChunk.organizationId],
    references: [organization.id],
  }),
  sourceSpans: many(documentSourceSpan),
}))

export const documentSourceSpanRelations = relations(documentSourceSpan, ({ many, one }) => ({
  conversationMessageCitations: many(conversationMessageCitation),
  document: one(document, {
    fields: [documentSourceSpan.documentId],
    references: [document.id],
  }),
  documentChunk: one(documentChunk, {
    fields: [documentSourceSpan.documentChunkId],
    references: [documentChunk.id],
  }),
  documentVersion: one(documentVersion, {
    fields: [documentSourceSpan.documentVersionId],
    references: [documentVersion.id],
  }),
  organization: one(organization, {
    fields: [documentSourceSpan.organizationId],
    references: [organization.id],
  }),
}))

export const storageObjectRelations = relations(storageObject, ({ many, one }) => ({
  agentArtifacts: many(agentArtifact),
  conversationMessageAttachments: many(conversationMessageAttachment),
  createdByUser: one(user, {
    fields: [storageObject.createdByUserId],
    references: [user.id],
  }),
  organization: one(organization, {
    fields: [storageObject.organizationId],
    references: [organization.id],
  }),
}))

export const auditEventRelations = relations(auditEvent, ({ one }) => ({
  organization: one(organization, {
    fields: [auditEvent.organizationId],
    references: [organization.id],
  }),
}))

export const conversationRelations = relations(conversation, ({ many, one }) => ({
  agentRuns: many(agentRun),
  attachments: many(conversationMessageAttachment),
  citations: many(conversationMessageCitation),
  forkedFromConversation: one(conversation, {
    fields: [conversation.forkedFromConversationId],
    references: [conversation.id],
    relationName: "conversation_forks",
  }),
  forks: many(conversation, {
    relationName: "conversation_forks",
  }),
  messages: many(conversationMessage),
  organization: one(organization, {
    fields: [conversation.organizationId],
    references: [organization.id],
  }),
  ownerUser: one(user, {
    fields: [conversation.ownerUserId],
    references: [user.id],
  }),
  participants: many(conversationParticipant),
  streams: many(conversationStream),
  workspace: one(workspace, {
    fields: [conversation.workspaceId],
    references: [workspace.id],
  }),
}))

export const conversationParticipantRelations = relations(conversationParticipant, ({ one }) => ({
  conversation: one(conversation, {
    fields: [conversationParticipant.conversationId],
    references: [conversation.id],
  }),
  organization: one(organization, {
    fields: [conversationParticipant.organizationId],
    references: [organization.id],
  }),
  user: one(user, {
    fields: [conversationParticipant.userId],
    references: [user.id],
  }),
  workspace: one(workspace, {
    fields: [conversationParticipant.workspaceId],
    references: [workspace.id],
  }),
}))

export const conversationMessageRelations = relations(conversationMessage, ({ many, one }) => ({
  agentArtifacts: many(agentArtifact),
  triggeredAgentRuns: many(agentRun),
  aiGeneration: one(aiGeneration, {
    fields: [conversationMessage.aiGenerationId],
    references: [aiGeneration.id],
  }),
  attachments: many(conversationMessageAttachment),
  citations: many(conversationMessageCitation),
  conversation: one(conversation, {
    fields: [conversationMessage.conversationId],
    references: [conversation.id],
  }),
  organization: one(organization, {
    fields: [conversationMessage.organizationId],
    references: [organization.id],
  }),
  responseStreams: many(conversationStream),
  workspace: one(workspace, {
    fields: [conversationMessage.workspaceId],
    references: [workspace.id],
  }),
}))

export const conversationMessageAttachmentRelations = relations(
  conversationMessageAttachment,
  ({ one }) => ({
    conversation: one(conversation, {
      fields: [conversationMessageAttachment.conversationId],
      references: [conversation.id],
    }),
    message: one(conversationMessage, {
      fields: [conversationMessageAttachment.conversationMessageId],
      references: [conversationMessage.id],
    }),
    organization: one(organization, {
      fields: [conversationMessageAttachment.organizationId],
      references: [organization.id],
    }),
    storageObject: one(storageObject, {
      fields: [conversationMessageAttachment.storageObjectId],
      references: [storageObject.id],
    }),
    workspace: one(workspace, {
      fields: [conversationMessageAttachment.workspaceId],
      references: [workspace.id],
    }),
  })
)

export const conversationMessageCitationRelations = relations(
  conversationMessageCitation,
  ({ one }) => ({
    conversation: one(conversation, {
      fields: [conversationMessageCitation.conversationId],
      references: [conversation.id],
    }),
    document: one(document, {
      fields: [conversationMessageCitation.documentId],
      references: [document.id],
    }),
    documentChunk: one(documentChunk, {
      fields: [conversationMessageCitation.documentChunkId],
      references: [documentChunk.id],
    }),
    documentSourceSpan: one(documentSourceSpan, {
      fields: [conversationMessageCitation.documentSourceSpanId],
      references: [documentSourceSpan.id],
    }),
    message: one(conversationMessage, {
      fields: [conversationMessageCitation.conversationMessageId],
      references: [conversationMessage.id],
    }),
    organization: one(organization, {
      fields: [conversationMessageCitation.organizationId],
      references: [organization.id],
    }),
    workspace: one(workspace, {
      fields: [conversationMessageCitation.workspaceId],
      references: [workspace.id],
    }),
  })
)

export const conversationStreamRelations = relations(conversationStream, ({ many, one }) => ({
  agentRuns: many(agentRun),
  aiGeneration: one(aiGeneration, {
    fields: [conversationStream.aiGenerationId],
    references: [aiGeneration.id],
  }),
  conversation: one(conversation, {
    fields: [conversationStream.conversationId],
    references: [conversation.id],
  }),
  organization: one(organization, {
    fields: [conversationStream.organizationId],
    references: [organization.id],
  }),
  responseMessage: one(conversationMessage, {
    fields: [conversationStream.responseMessageId],
    references: [conversationMessage.id],
  }),
  workspace: one(workspace, {
    fields: [conversationStream.workspaceId],
    references: [workspace.id],
  }),
}))

export const agentProfileRelations = relations(agentProfile, ({ many, one }) => ({
  organization: one(organization, {
    fields: [agentProfile.organizationId],
    references: [organization.id],
  }),
  runs: many(agentRun),
}))

export const agentRunRelations = relations(agentRun, ({ many, one }) => ({
  agentProfile: one(agentProfile, {
    fields: [agentRun.agentProfileId],
    references: [agentProfile.id],
  }),
  approvals: many(agentApprovalRequest),
  artifacts: many(agentArtifact),
  conversation: one(conversation, {
    fields: [agentRun.conversationId],
    references: [conversation.id],
  }),
  conversationStream: one(conversationStream, {
    fields: [agentRun.conversationStreamId],
    references: [conversationStream.id],
  }),
  organization: one(organization, {
    fields: [agentRun.organizationId],
    references: [organization.id],
  }),
  permissionSnapshots: many(agentPermissionSnapshot),
  steps: many(agentRunStep),
  toolInvocations: many(agentToolInvocation),
  triggerMessage: one(conversationMessage, {
    fields: [agentRun.triggerMessageId],
    references: [conversationMessage.id],
  }),
  workspace: one(workspace, {
    fields: [agentRun.workspaceId],
    references: [workspace.id],
  }),
}))

export const agentPermissionSnapshotRelations = relations(agentPermissionSnapshot, ({ one }) => ({
  agentRun: one(agentRun, {
    fields: [agentPermissionSnapshot.agentRunId],
    references: [agentRun.id],
  }),
  organization: one(organization, {
    fields: [agentPermissionSnapshot.organizationId],
    references: [organization.id],
  }),
  workspace: one(workspace, {
    fields: [agentPermissionSnapshot.workspaceId],
    references: [workspace.id],
  }),
}))

export const agentToolInvocationRelations = relations(agentToolInvocation, ({ many, one }) => ({
  agentRun: one(agentRun, {
    fields: [agentToolInvocation.agentRunId],
    references: [agentRun.id],
  }),
  aiGeneration: one(aiGeneration, {
    fields: [agentToolInvocation.aiGenerationId],
    references: [aiGeneration.id],
  }),
  approvalRequests: many(agentApprovalRequest),
  organization: one(organization, {
    fields: [agentToolInvocation.organizationId],
    references: [organization.id],
  }),
  steps: many(agentRunStep),
  workspace: one(workspace, {
    fields: [agentToolInvocation.workspaceId],
    references: [workspace.id],
  }),
}))

export const agentApprovalRequestRelations = relations(agentApprovalRequest, ({ many, one }) => ({
  agentRun: one(agentRun, {
    fields: [agentApprovalRequest.agentRunId],
    references: [agentRun.id],
  }),
  organization: one(organization, {
    fields: [agentApprovalRequest.organizationId],
    references: [organization.id],
  }),
  resolvedByUser: one(user, {
    fields: [agentApprovalRequest.resolvedByUserId],
    references: [user.id],
  }),
  steps: many(agentRunStep),
  toolInvocation: one(agentToolInvocation, {
    fields: [agentApprovalRequest.toolInvocationId],
    references: [agentToolInvocation.id],
  }),
  workspace: one(workspace, {
    fields: [agentApprovalRequest.workspaceId],
    references: [workspace.id],
  }),
}))

export const agentRunStepRelations = relations(agentRunStep, ({ one }) => ({
  agentRun: one(agentRun, {
    fields: [agentRunStep.agentRunId],
    references: [agentRun.id],
  }),
  aiGeneration: one(aiGeneration, {
    fields: [agentRunStep.aiGenerationId],
    references: [aiGeneration.id],
  }),
  approvalRequest: one(agentApprovalRequest, {
    fields: [agentRunStep.approvalRequestId],
    references: [agentApprovalRequest.id],
  }),
  organization: one(organization, {
    fields: [agentRunStep.organizationId],
    references: [organization.id],
  }),
  toolInvocation: one(agentToolInvocation, {
    fields: [agentRunStep.toolInvocationId],
    references: [agentToolInvocation.id],
  }),
  workspace: one(workspace, {
    fields: [agentRunStep.workspaceId],
    references: [workspace.id],
  }),
}))

export const agentArtifactRelations = relations(agentArtifact, ({ one }) => ({
  agentRun: one(agentRun, {
    fields: [agentArtifact.agentRunId],
    references: [agentRun.id],
  }),
  conversationMessage: one(conversationMessage, {
    fields: [agentArtifact.conversationMessageId],
    references: [conversationMessage.id],
  }),
  document: one(document, {
    fields: [agentArtifact.documentId],
    references: [document.id],
  }),
  organization: one(organization, {
    fields: [agentArtifact.organizationId],
    references: [organization.id],
  }),
  storageObject: one(storageObject, {
    fields: [agentArtifact.storageObjectId],
    references: [storageObject.id],
  }),
  workspace: one(workspace, {
    fields: [agentArtifact.workspaceId],
    references: [workspace.id],
  }),
}))
