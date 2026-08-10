import { EmailProviderError } from "@repo/email/delivery"
import { describe, expect, it, vi } from "vitest"

import {
  createOrganizationInvitationEmailSender,
  InvitationEmailBoundaryError,
} from "./invitation-email.js"

const invitationId = "invitation_secret_token"
const expiresAt = new Date("2030-01-02T12:00:00.000Z")

describe("organization invitation email sender", () => {
  it("validates the Better Auth boundary and builds the trusted acceptance link", async () => {
    const sendEmail = vi.fn<SendEmail>().mockResolvedValue(undefined)
    const sender = createOrganizationInvitationEmailSender({
      appUrl: "https://app.example.test/base/path",
      now: () => new Date("2030-01-01T12:00:00.000Z"),
      sendEmail,
    })

    await sender(createInvitationData())

    expect(sendEmail).toHaveBeenCalledWith({
      acceptUrl: `https://app.example.test/accept-invitation?id=${invitationId}`,
      expiresAt,
      invitationId,
      inviterId: "user_inviter",
      inviterName: "Inviting Owner",
      organizationId: "org_123",
      organizationName: "Acme",
      recipientEmail: "invitee@example.test",
      role: "member",
    })
  })

  it("allows an HTTP acceptance link when a non-Vercel runtime explicitly opts in", async () => {
    const sendEmail = vi.fn<SendEmail>().mockResolvedValue(undefined)
    const sender = createOrganizationInvitationEmailSender({
      allowInsecureHttp: true,
      appUrl: "http://staging.local:4100",
      now: () => new Date("2030-01-01T12:00:00.000Z"),
      sendEmail,
    })

    await sender(createInvitationData())

    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        acceptUrl: `http://staging.local:4100/accept-invitation?id=${invitationId}`,
      })
    )
  })

  it("rejects an HTTP acceptance link unless the caller explicitly opts in", () => {
    expect(() =>
      createOrganizationInvitationEmailSender({
        appUrl: "http://staging.local:4100",
      })
    ).toThrow(
      expect.objectContaining({
        boundary: "link",
        code: "AUTH_INVITATION_EMAIL_BOUNDARY_INVALID",
      })
    )
  })

  it("rejects inconsistent tenant data without exposing the invitation token", async () => {
    const sendEmail = vi.fn<SendEmail>().mockResolvedValue(undefined)
    const sender = createOrganizationInvitationEmailSender({
      appUrl: "https://app.example.test",
      now: () => new Date("2030-01-01T12:00:00.000Z"),
      sendEmail,
    })

    const failure = sender(
      createInvitationData({
        invitation: {
          ...createInvitationData().invitation,
          organizationId: "org_other",
        },
      })
    )

    const error = await failure.catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(InvitationEmailBoundaryError)
    expect(error).toMatchObject({
      boundary: "organization",
      code: "AUTH_INVITATION_EMAIL_BOUNDARY_INVALID",
    })
    expect(JSON.stringify(error)).not.toContain(invitationId)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it("propagates typed provider failure instead of reporting delivery success", async () => {
    const providerFailure = new EmailProviderError({
      providerCode: "rate_limit_exceeded",
      retryable: true,
      statusCode: 429,
    })
    const sender = createOrganizationInvitationEmailSender({
      appUrl: "https://app.example.test",
      now: () => new Date("2030-01-01T12:00:00.000Z"),
      sendEmail: vi.fn<SendEmail>().mockRejectedValue(providerFailure),
    })

    await expect(sender(createInvitationData())).rejects.toBe(providerFailure)
  })
})

function createInvitationData(overrides: Partial<InvitationEmailData> = {}): InvitationEmailData {
  return {
    email: "invitee@example.test",
    id: invitationId,
    invitation: {
      email: "invitee@example.test",
      expiresAt,
      id: invitationId,
      inviterId: "user_inviter",
      organizationId: "org_123",
      role: "member",
      status: "pending",
    },
    inviter: {
      user: {
        id: "user_inviter",
        name: "Inviting Owner",
      },
    },
    organization: {
      id: "org_123",
      name: "Acme",
    },
    role: "member",
    ...overrides,
  }
}

type InvitationEmailData = Parameters<ReturnType<typeof createOrganizationInvitationEmailSender>>[0]
type SendEmail = NonNullable<
  Parameters<typeof createOrganizationInvitationEmailSender>[0]["sendEmail"]
>
