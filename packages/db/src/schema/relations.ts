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
  chat,
  chatMessage,
  chatMessageAttachment,
  chatMessageCitation,
  chatParticipant,
  chatStream,
} from "./chats.js"
import {
  connectorConnection,
  connectorExternalArtifact,
  connectorExternalResource,
  connectorSyncCursor,
  connectorSyncJob,
} from "./connectors.js"
import {
  document,
  documentChunk,
  documentParseRun,
  documentSourceSpan,
  documentVersion,
} from "./documents.js"
import { evidenceCitation, evidenceClaim } from "./evidence.js"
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
  chatsOwned: many(chat),
  chatParticipants: many(chatParticipant),
  connectorConnectionsCreated: many(connectorConnection),
  evidenceClaimsCreated: many(evidenceClaim),
  invitationsSent: many(invitation),
  members: many(member),
  sessions: many(session, {
    relationName: "session_user",
  }),
  sessionsImpersonated: many(session, {
    relationName: "session_impersonator",
  }),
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
    relationName: "session_impersonator",
  }),
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
    relationName: "session_user",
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
  chatMessageAttachments: many(chatMessageAttachment),
  chatMessageCitations: many(chatMessageCitation),
  chatMessages: many(chatMessage),
  chatParticipants: many(chatParticipant),
  chatStreams: many(chatStream),
  chats: many(chat),
  connectorConnections: many(connectorConnection),
  connectorExternalArtifacts: many(connectorExternalArtifact),
  connectorExternalResources: many(connectorExternalResource),
  connectorSyncCursors: many(connectorSyncCursor),
  connectorSyncJobs: many(connectorSyncJob),
  documentChunks: many(documentChunk),
  documentParseRuns: many(documentParseRun),
  documentSourceSpans: many(documentSourceSpan),
  documentVersions: many(documentVersion),
  documents: many(document),
  evidenceCitations: many(evidenceCitation),
  evidenceClaims: many(evidenceClaim),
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
  chatMessageAttachments: many(chatMessageAttachment),
  chatMessageCitations: many(chatMessageCitation),
  chatMessages: many(chatMessage),
  chatParticipants: many(chatParticipant),
  chatStreams: many(chatStream),
  chats: many(chat),
  evidenceCitations: many(evidenceCitation),
  evidenceClaims: many(evidenceClaim),
  organization: one(organization, {
    fields: [workspace.organizationId],
    references: [organization.id],
  }),
}))

export const aiGenerationRelations = relations(aiGeneration, ({ many, one }) => ({
  agentRunSteps: many(agentRunStep),
  agentToolInvocations: many(agentToolInvocation),
  chatMessages: many(chatMessage),
  chatStreams: many(chatStream),
  evidenceCitations: many(evidenceCitation),
  evidenceClaims: many(evidenceClaim),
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
  chatMessageCitations: many(chatMessageCitation),
  evidenceCitations: many(evidenceCitation),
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
  evidenceCitations: many(evidenceCitation),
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
  chatMessageCitations: many(chatMessageCitation),
  evidenceCitations: many(evidenceCitation),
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
  chatMessageCitations: many(chatMessageCitation),
  evidenceCitations: many(evidenceCitation),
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

export const connectorConnectionRelations = relations(connectorConnection, ({ many, one }) => ({
  artifacts: many(connectorExternalArtifact),
  createdByUser: one(user, {
    fields: [connectorConnection.createdByUserId],
    references: [user.id],
  }),
  cursors: many(connectorSyncCursor),
  externalResources: many(connectorExternalResource),
  organization: one(organization, {
    fields: [connectorConnection.organizationId],
    references: [organization.id],
  }),
  syncJobs: many(connectorSyncJob),
}))

export const connectorSyncJobRelations = relations(connectorSyncJob, ({ many, one }) => ({
  artifacts: many(connectorExternalArtifact),
  connection: one(connectorConnection, {
    fields: [connectorSyncJob.connectionId],
    references: [connectorConnection.id],
  }),
  organization: one(organization, {
    fields: [connectorSyncJob.organizationId],
    references: [organization.id],
  }),
}))

export const connectorSyncCursorRelations = relations(connectorSyncCursor, ({ one }) => ({
  connection: one(connectorConnection, {
    fields: [connectorSyncCursor.connectionId],
    references: [connectorConnection.id],
  }),
  organization: one(organization, {
    fields: [connectorSyncCursor.organizationId],
    references: [organization.id],
  }),
}))

export const connectorExternalResourceRelations = relations(
  connectorExternalResource,
  ({ many, one }) => ({
    artifacts: many(connectorExternalArtifact),
    connection: one(connectorConnection, {
      fields: [connectorExternalResource.connectionId],
      references: [connectorConnection.id],
    }),
    organization: one(organization, {
      fields: [connectorExternalResource.organizationId],
      references: [organization.id],
    }),
  })
)

export const connectorExternalArtifactRelations = relations(
  connectorExternalArtifact,
  ({ one }) => ({
    connection: one(connectorConnection, {
      fields: [connectorExternalArtifact.connectionId],
      references: [connectorConnection.id],
    }),
    externalResource: one(connectorExternalResource, {
      fields: [connectorExternalArtifact.externalResourceId],
      references: [connectorExternalResource.id],
    }),
    organization: one(organization, {
      fields: [connectorExternalArtifact.organizationId],
      references: [organization.id],
    }),
    syncJob: one(connectorSyncJob, {
      fields: [connectorExternalArtifact.syncJobId],
      references: [connectorSyncJob.id],
    }),
  })
)

export const evidenceClaimRelations = relations(evidenceClaim, ({ many, one }) => ({
  aiGeneration: one(aiGeneration, {
    fields: [evidenceClaim.aiGenerationId],
    references: [aiGeneration.id],
  }),
  citations: many(evidenceCitation),
  createdByUser: one(user, {
    fields: [evidenceClaim.createdByUserId],
    references: [user.id],
  }),
  organization: one(organization, {
    fields: [evidenceClaim.organizationId],
    references: [organization.id],
  }),
  workspace: one(workspace, {
    fields: [evidenceClaim.workspaceId],
    references: [workspace.id],
  }),
}))

export const evidenceCitationRelations = relations(evidenceCitation, ({ one }) => ({
  aiGeneration: one(aiGeneration, {
    fields: [evidenceCitation.aiGenerationId],
    references: [aiGeneration.id],
  }),
  claim: one(evidenceClaim, {
    fields: [evidenceCitation.evidenceClaimId],
    references: [evidenceClaim.id],
  }),
  document: one(document, {
    fields: [evidenceCitation.documentId],
    references: [document.id],
  }),
  documentChunk: one(documentChunk, {
    fields: [evidenceCitation.documentChunkId],
    references: [documentChunk.id],
  }),
  documentSourceSpan: one(documentSourceSpan, {
    fields: [evidenceCitation.documentSourceSpanId],
    references: [documentSourceSpan.id],
  }),
  documentVersion: one(documentVersion, {
    fields: [evidenceCitation.documentVersionId],
    references: [documentVersion.id],
  }),
  organization: one(organization, {
    fields: [evidenceCitation.organizationId],
    references: [organization.id],
  }),
  workspace: one(workspace, {
    fields: [evidenceCitation.workspaceId],
    references: [workspace.id],
  }),
}))

export const storageObjectRelations = relations(storageObject, ({ many, one }) => ({
  agentArtifacts: many(agentArtifact),
  chatMessageAttachments: many(chatMessageAttachment),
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

export const chatRelations = relations(chat, ({ many, one }) => ({
  agentRuns: many(agentRun),
  attachments: many(chatMessageAttachment),
  citations: many(chatMessageCitation),
  forkedFromChat: one(chat, {
    fields: [chat.forkedFromChatId],
    references: [chat.id],
    relationName: "chat_forks",
  }),
  forks: many(chat, {
    relationName: "chat_forks",
  }),
  messages: many(chatMessage),
  organization: one(organization, {
    fields: [chat.organizationId],
    references: [organization.id],
  }),
  ownerUser: one(user, {
    fields: [chat.ownerUserId],
    references: [user.id],
  }),
  participants: many(chatParticipant),
  streams: many(chatStream),
  workspace: one(workspace, {
    fields: [chat.workspaceId],
    references: [workspace.id],
  }),
}))

export const chatParticipantRelations = relations(chatParticipant, ({ one }) => ({
  chat: one(chat, {
    fields: [chatParticipant.chatId],
    references: [chat.id],
  }),
  organization: one(organization, {
    fields: [chatParticipant.organizationId],
    references: [organization.id],
  }),
  user: one(user, {
    fields: [chatParticipant.userId],
    references: [user.id],
  }),
  workspace: one(workspace, {
    fields: [chatParticipant.workspaceId],
    references: [workspace.id],
  }),
}))

export const chatMessageRelations = relations(chatMessage, ({ many, one }) => ({
  agentArtifacts: many(agentArtifact),
  triggeredAgentRuns: many(agentRun),
  aiGeneration: one(aiGeneration, {
    fields: [chatMessage.aiGenerationId],
    references: [aiGeneration.id],
  }),
  attachments: many(chatMessageAttachment),
  citations: many(chatMessageCitation),
  chat: one(chat, {
    fields: [chatMessage.chatId],
    references: [chat.id],
  }),
  organization: one(organization, {
    fields: [chatMessage.organizationId],
    references: [organization.id],
  }),
  responseStreams: many(chatStream),
  workspace: one(workspace, {
    fields: [chatMessage.workspaceId],
    references: [workspace.id],
  }),
}))

export const chatMessageAttachmentRelations = relations(chatMessageAttachment, ({ one }) => ({
  chat: one(chat, {
    fields: [chatMessageAttachment.chatId],
    references: [chat.id],
  }),
  message: one(chatMessage, {
    fields: [chatMessageAttachment.chatMessageId],
    references: [chatMessage.id],
  }),
  organization: one(organization, {
    fields: [chatMessageAttachment.organizationId],
    references: [organization.id],
  }),
  storageObject: one(storageObject, {
    fields: [chatMessageAttachment.storageObjectId],
    references: [storageObject.id],
  }),
  workspace: one(workspace, {
    fields: [chatMessageAttachment.workspaceId],
    references: [workspace.id],
  }),
}))

export const chatMessageCitationRelations = relations(chatMessageCitation, ({ one }) => ({
  chat: one(chat, {
    fields: [chatMessageCitation.chatId],
    references: [chat.id],
  }),
  document: one(document, {
    fields: [chatMessageCitation.documentId],
    references: [document.id],
  }),
  documentChunk: one(documentChunk, {
    fields: [chatMessageCitation.documentChunkId],
    references: [documentChunk.id],
  }),
  documentSourceSpan: one(documentSourceSpan, {
    fields: [chatMessageCitation.documentSourceSpanId],
    references: [documentSourceSpan.id],
  }),
  message: one(chatMessage, {
    fields: [chatMessageCitation.chatMessageId],
    references: [chatMessage.id],
  }),
  organization: one(organization, {
    fields: [chatMessageCitation.organizationId],
    references: [organization.id],
  }),
  workspace: one(workspace, {
    fields: [chatMessageCitation.workspaceId],
    references: [workspace.id],
  }),
}))

export const chatStreamRelations = relations(chatStream, ({ many, one }) => ({
  agentRuns: many(agentRun),
  aiGeneration: one(aiGeneration, {
    fields: [chatStream.aiGenerationId],
    references: [aiGeneration.id],
  }),
  chat: one(chat, {
    fields: [chatStream.chatId],
    references: [chat.id],
  }),
  organization: one(organization, {
    fields: [chatStream.organizationId],
    references: [organization.id],
  }),
  responseMessage: one(chatMessage, {
    fields: [chatStream.responseMessageId],
    references: [chatMessage.id],
  }),
  workspace: one(workspace, {
    fields: [chatStream.workspaceId],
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
  chat: one(chat, {
    fields: [agentRun.chatId],
    references: [chat.id],
  }),
  chatStream: one(chatStream, {
    fields: [agentRun.chatStreamId],
    references: [chatStream.id],
  }),
  organization: one(organization, {
    fields: [agentRun.organizationId],
    references: [organization.id],
  }),
  permissionSnapshots: many(agentPermissionSnapshot),
  steps: many(agentRunStep),
  toolInvocations: many(agentToolInvocation),
  triggerMessage: one(chatMessage, {
    fields: [agentRun.triggerMessageId],
    references: [chatMessage.id],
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
  chatMessage: one(chatMessage, {
    fields: [agentArtifact.chatMessageId],
    references: [chatMessage.id],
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
