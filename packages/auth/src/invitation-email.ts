import {
  sendOrganizationInvitationEmail,
  type OrganizationInvitationEmailInput,
} from "@repo/email/delivery"

type BetterAuthInvitationEmailData = {
  readonly email: string
  readonly id: string
  readonly invitation: {
    readonly email: string
    readonly expiresAt?: Date
    readonly id: string
    readonly inviterId: string
    readonly organizationId: string
    readonly role: string
    readonly status: string
  }
  readonly inviter: {
    readonly user: {
      readonly id: string
      readonly name: string
    }
  }
  readonly organization: {
    readonly id: string
    readonly name: string
  }
  readonly role: string
}

export class InvitationEmailBoundaryError extends Error {
  readonly code = "AUTH_INVITATION_EMAIL_BOUNDARY_INVALID"

  constructor(
    readonly boundary:
      | "email"
      | "expiration"
      | "inviter"
      | "link"
      | "organization"
      | "role"
      | "status"
  ) {
    super(`Organization invitation email ${boundary} boundary is invalid.`)
    this.name = "InvitationEmailBoundaryError"
  }
}

export function createOrganizationInvitationEmailSender(options: {
  readonly allowInsecureHttp?: boolean
  readonly appUrl: string
  readonly now?: () => Date
  readonly sendEmail?: (input: OrganizationInvitationEmailInput) => Promise<unknown>
}) {
  const appUrl = new URL(options.appUrl)
  assertInvitationBoundary(
    appUrl.protocol === "https:" ||
      (options.allowInsecureHttp === true && appUrl.protocol === "http:"),
    "link"
  )
  const now = options.now ?? (() => new Date())
  const sendEmail = options.sendEmail ?? sendOrganizationInvitationEmail

  return async (data: BetterAuthInvitationEmailData): Promise<void> => {
    assertInvitationBoundary(data.id === data.invitation.id, "link")
    assertInvitationBoundary(
      data.organization.id === data.invitation.organizationId,
      "organization"
    )
    assertInvitationBoundary(data.inviter.user.id === data.invitation.inviterId, "inviter")
    assertInvitationBoundary(
      data.email.trim().toLowerCase() === data.invitation.email.trim().toLowerCase(),
      "email"
    )
    assertInvitationBoundary(data.role === data.invitation.role, "role")
    assertInvitationBoundary(data.invitation.status === "pending", "status")

    const expiresAt = data.invitation.expiresAt

    assertInvitationBoundary(
      expiresAt instanceof Date && Number.isFinite(expiresAt.getTime()) && expiresAt > now(),
      "expiration"
    )

    const acceptUrl = new URL("/accept-invitation", appUrl)
    acceptUrl.searchParams.set("id", data.id)

    assertInvitationBoundary(acceptUrl.origin === appUrl.origin, "link")

    await sendEmail({
      acceptUrl: acceptUrl.toString(),
      expiresAt,
      invitationId: data.id,
      inviterId: data.inviter.user.id,
      inviterName: data.inviter.user.name,
      organizationId: data.organization.id,
      organizationName: data.organization.name,
      recipientEmail: data.email,
      role: data.role,
    })
  }
}

function assertInvitationBoundary(
  condition: boolean,
  boundary: InvitationEmailBoundaryError["boundary"]
): asserts condition {
  if (!condition) {
    throw new InvitationEmailBoundaryError(boundary)
  }
}
