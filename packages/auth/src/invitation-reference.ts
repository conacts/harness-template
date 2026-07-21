import { createHash } from "node:crypto"

export function createOrganizationInvitationReference(invitationId: string): string {
  return createHash("sha256")
    .update(`organization-invitation-management:${invitationId}`)
    .digest("hex")
}
