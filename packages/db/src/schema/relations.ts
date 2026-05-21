import { relations } from "drizzle-orm"

import { account } from "./accounts.js"
import { auditEvent } from "./audit-events.js"
import { invitation } from "./invitations.js"
import { member } from "./memberships.js"
import { organization } from "./organizations.js"
import { project } from "./projects.js"
import { session } from "./sessions.js"
import { storageObject } from "./storage-objects.js"
import { user } from "./users.js"

export const userRelations = relations(user, ({ many }) => ({
  accounts: many(account),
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
  auditEvents: many(auditEvent),
  invitations: many(invitation),
  members: many(member),
  projects: many(project),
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

export const projectRelations = relations(project, ({ one }) => ({
  organization: one(organization, {
    fields: [project.organizationId],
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
