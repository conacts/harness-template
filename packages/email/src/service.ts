import { createHash } from "node:crypto"
import { render } from "@react-email/render"
import { Context, Effect, Layer } from "effect"
import { createElement } from "react"
import { z } from "zod"

import { EmailInputError, EmailTemplateRenderError, type EmailDeliveryError } from "./errors.js"
import type { EmailDeliveryReceipt, EmailTransport } from "./providers/types.js"
import { OrganizationInvitationEmail } from "./templates/organization-invitation-content.js"

const organizationInvitationEmailInputSchema = z.object({
  acceptUrl: z.url(),
  expiresAt: z.date(),
  invitationId: z.string().min(1),
  inviterId: z.string().min(1),
  inviterName: z.string().trim().min(1).max(200),
  organizationId: z.string().min(1),
  organizationName: z.string().trim().min(1).max(200),
  recipientEmail: z.email(),
  role: z.string().trim().min(1).max(100),
})

export type OrganizationInvitationEmailInput = z.infer<
  typeof organizationInvitationEmailInputSchema
>

export type EmailServiceShape = {
  readonly sendOrganizationInvitationEffect: (
    input: OrganizationInvitationEmailInput
  ) => Effect.Effect<EmailDeliveryReceipt, EmailDeliveryError>
}

export class EmailService extends Context.Service<EmailService, EmailServiceShape>()(
  "email.EmailService"
) {}

export function createEmailService(options: {
  readonly now?: () => Date
  readonly transport: EmailTransport
}): EmailServiceShape {
  const now = options.now ?? (() => new Date())

  const sendOrganizationInvitationEffect: EmailServiceShape["sendOrganizationInvitationEffect"] =
    Effect.fn("email.sendOrganizationInvitation")(function* (input) {
      const parsed = organizationInvitationEmailInputSchema.safeParse(input)

      if (!parsed.success) {
        return yield* Effect.fail(
          new EmailInputError({
            issues: parsed.error.issues.map((issue) => ({
              message: issue.message,
              path: issue.path.map((segment) =>
                typeof segment === "symbol" ? (segment.description ?? "symbol") : segment
              ),
            })),
          })
        )
      }

      if (parsed.data.expiresAt.getTime() <= now().getTime()) {
        return yield* Effect.fail(
          new EmailInputError({
            issues: [
              {
                message: "Invitation expiration must be in the future.",
                path: ["expiresAt"],
              },
            ],
          })
        )
      }

      const rendered = yield* renderOrganizationInvitationEffect(parsed.data)

      return yield* options.transport.sendEffect({
        ...rendered,
        idempotencyKey: createInvitationIdempotencyKey(parsed.data),
        subject: createInvitationSubject(parsed.data.organizationName),
        to: parsed.data.recipientEmail,
      })
    })

  return {
    sendOrganizationInvitationEffect,
  }
}

export function createEmailServiceLayer(options: {
  readonly now?: () => Date
  readonly transport: EmailTransport
}) {
  return Layer.succeed(EmailService)(createEmailService(options))
}

export const sendOrganizationInvitationEmailEffect = Effect.fn(
  "email.sendOrganizationInvitationEmail"
)(function* (input: OrganizationInvitationEmailInput) {
  const service = yield* EmailService

  return yield* service.sendOrganizationInvitationEffect(input)
})

function renderOrganizationInvitationEffect(input: OrganizationInvitationEmailInput) {
  const email = createElement(OrganizationInvitationEmail, {
    acceptUrl: input.acceptUrl,
    expiresAt: input.expiresAt.toISOString(),
    inviterName: input.inviterName,
    organizationName: input.organizationName,
    role: input.role,
  })

  return Effect.tryPromise({
    catch: () => new EmailTemplateRenderError(),
    try: async () => ({
      html: await render(email),
      text: await render(email, { plainText: true }),
    }),
  })
}

function createInvitationIdempotencyKey(input: OrganizationInvitationEmailInput): string {
  const digest = createHash("sha256")
    .update(`${input.organizationId}\u0000${input.invitationId}`)
    .digest("hex")

  return `organization-invitation-${digest}`
}

function createInvitationSubject(organizationName: string): string {
  const safeOrganizationName = organizationName.replaceAll(/\s+/g, " ").trim()

  return `Join ${safeOrganizationName} on Harness Template`
}
