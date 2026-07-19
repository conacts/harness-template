import { Cause, Effect, Exit } from "effect"

import { EmailConfigurationError } from "./errors.js"
import { env } from "./env.js"
import { createInMemoryEmailTransport } from "./providers/capture.js"
import { createResendEmailTransport } from "./providers/resend.js"
import type { EmailTransport } from "./providers/types.js"
import {
  createEmailService,
  type EmailServiceShape,
  type OrganizationInvitationEmailInput,
} from "./service.js"

const localCaptureTransport = createInMemoryEmailTransport({
  from: "Harness Template <no-reply@harness.local>",
})

let defaultEmailService: EmailServiceShape | undefined

function getDefaultEmailService(): EmailServiceShape {
  defaultEmailService ??= createEmailService({
    transport: createDefaultEmailTransport(),
  })

  return defaultEmailService
}

export async function sendOrganizationInvitationEmail(input: OrganizationInvitationEmailInput) {
  return runEmailEffectOrThrow(getDefaultEmailService().sendOrganizationInvitationEffect(input))
}

export function clearLocalCapturedEmails(): void {
  localCaptureTransport.clear()
}

export function listLocalCapturedEmails() {
  return localCaptureTransport.list()
}

function createDefaultEmailTransport(): EmailTransport {
  const mode = env.EMAIL_DELIVERY_MODE ?? (env.NODE_ENV === "production" ? undefined : "capture")

  if (mode === "capture") {
    return localCaptureTransport
  }

  if (mode === "resend") {
    return createResendEmailTransport({
      apiKey: env.RESEND_API_KEY,
      from: env.RESEND_FROM,
    })
  }

  return {
    sendEffect: () =>
      Effect.fail(
        new EmailConfigurationError({
          missingKeys: ["EMAIL_DELIVERY_MODE"],
        })
      ),
  }
}

async function runEmailEffectOrThrow<A, E>(effect: Effect.Effect<A, E>): Promise<A> {
  const exit = await Effect.runPromiseExit(effect)

  if (Exit.isSuccess(exit)) {
    return exit.value
  }

  const failedReason = exit.cause.reasons.find(Cause.isFailReason)

  if (failedReason) {
    throw failedReason.error
  }

  const defectReason = exit.cause.reasons.find(Cause.isDieReason)

  if (defectReason) {
    throw defectReason.defect
  }

  throw new Error(Cause.pretty(exit.cause))
}
