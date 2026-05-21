import { relations } from "drizzle-orm"

import { account } from "./accounts.js"
import { aiGeneration } from "./ai-generations.js"
import { auditEvent } from "./audit-events.js"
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
  organization: one(organization, {
    fields: [workspace.organizationId],
    references: [organization.id],
  }),
}))

export const aiGenerationRelations = relations(aiGeneration, ({ one }) => ({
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

export const documentSourceSpanRelations = relations(documentSourceSpan, ({ one }) => ({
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

export const storageObjectRelations = relations(storageObject, ({ one }) => ({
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
