import { Resend } from "resend"

import { env } from "./env.js"

export { env as emailEnv } from "./env.js"
export { WelcomeEmail } from "./templates/index.js"

let resendClient: Resend | undefined

export function getResendClient(): Resend {
  if (!env.RESEND_API_KEY) {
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
  if (!env.RESEND_FROM) {
    throw new Error(
      [
        "RESEND_FROM is required to send email.",
        "Set RESEND_FROM to a verified sender address.",
      ].join("\n")
    )
  }

  return env.RESEND_FROM
}
