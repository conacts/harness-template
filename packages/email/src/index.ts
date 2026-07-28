import { Resend } from "resend"

import { env } from "./env.js"

export { env as emailEnv } from "./env.js"
export {
  EmailConfigurationError,
  EmailInputError,
  EmailProviderError,
  EmailTemplateRenderError,
} from "./errors.js"
export type { EmailDeliveryError } from "./errors.js"
export { sendOrganizationInvitationEmail } from "./default-service.js"
export { createResendEmailTransport } from "./providers/resend.js"
export type { ResendEmailClient } from "./providers/resend.js"
export type { EmailDeliveryReceipt, EmailTransport } from "./providers/types.js"
export {
  EmailService,
  createEmailService,
  createEmailServiceLayer,
  sendOrganizationInvitationEmailEffect,
} from "./service.js"
export type { EmailServiceShape, OrganizationInvitationEmailInput } from "./service.js"
export { OrganizationInvitationEmail, WelcomeEmail } from "./templates/index.js"

let resendClient: Resend | undefined

export function getResendClient(): Resend {
  if (env.RESEND_API_KEY === undefined || env.RESEND_API_KEY.length === 0) {
    throw new Error(
      [
        "RESEND_API_KEY is required to send email.",
        "Set RESEND_API_KEY in .env.local or the current runtime environment.",
      ].join("\n")
    )
  }

  resendClient ??= new Resend(env.RESEND_API_KEY)

  return resendClient
}

export function getDefaultEmailFromAddress(): string {
  if (env.RESEND_FROM === undefined || env.RESEND_FROM.length === 0) {
    throw new Error(
      [
        "RESEND_FROM is required to send email.",
        "Set RESEND_FROM to a verified sender address.",
      ].join("\n")
    )
  }

  return env.RESEND_FROM
}
