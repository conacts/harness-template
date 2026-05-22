import { relations } from "drizzle-orm"

import { account } from "./accounts.js"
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

export const conversationStreamRelations = relations(conversationStream, ({ one }) => ({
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
