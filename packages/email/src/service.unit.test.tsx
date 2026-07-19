import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

import { EmailConfigurationError, EmailInputError, EmailProviderError } from "./errors.js"
import { createInMemoryEmailTransport } from "./providers/capture.js"
import { createResendEmailTransport, type ResendEmailClient } from "./providers/resend.js"
import { createEmailService } from "./service.js"

const validInput = {
  acceptUrl: "https://app.example.test/accept-invitation?id=invitation_secret_token",
  expiresAt: new Date("2030-01-02T12:00:00.000Z"),
  invitationId: "invitation_secret_token",
  inviterId: "user_inviter",
  inviterName: "Inviting Owner",
  organizationId: "org_123",
  organizationName: "Acme",
  recipientEmail: "invitee@example.test",
  role: "member",
} as const

describe("EmailService", () => {
  it.effect("renders and captures an organization invitation idempotently", () =>
    Effect.gen(function* () {
      const transport = createInMemoryEmailTransport({
        from: "Harness Template <no-reply@harness.local>",
        now: () => new Date("2030-01-01T12:00:00.000Z"),
      })
      const service = createEmailService({
        now: () => new Date("2030-01-01T12:00:00.000Z"),
        transport,
      })

      const firstReceipt = yield* service.sendOrganizationInvitationEffect(validInput)
      const secondReceipt = yield* service.sendOrganizationInvitationEffect(validInput)
      const captured = transport.list()

      assert.deepStrictEqual(secondReceipt, firstReceipt)
      expect(firstReceipt).toMatchObject({
        deliveryId: expect.stringMatching(/^capture_/),
        mode: "capture",
      })
      expect(captured).toHaveLength(1)
      expect(captured[0]).toMatchObject({
        capturedAt: "2030-01-01T12:00:00.000Z",
        subject: "Join Acme on Harness Template",
        to: "invitee@example.test",
      })
      expect(captured[0]?.html).toContain("Accept invitation")
      expect(captured[0]?.text).toContain("Inviting Owner")
      expect(captured[0]?.idempotencyKey).not.toContain(validInput.invitationId)
    })
  )

  it.effect("rejects an expired invitation before transport delivery", () =>
    Effect.gen(function* () {
      const transport = createInMemoryEmailTransport({
        from: "Harness Template <no-reply@harness.local>",
      })
      const service = createEmailService({
        now: () => new Date("2030-01-03T12:00:00.000Z"),
        transport,
      })
      const exit = yield* Effect.exit(service.sendOrganizationInvitationEffect(validInput))

      assert.strictEqual(exit._tag, "Failure")

      if (exit._tag === "Failure") {
        const error = exit.cause.reasons.find((reason) => reason._tag === "Fail")?.error

        expect(error).toBeInstanceOf(EmailInputError)
      }

      expect(transport.list()).toHaveLength(0)
    })
  )
})

describe("Resend email transport", () => {
  it.effect("fails loudly when provider credentials are missing", () =>
    Effect.gen(function* () {
      const service = createEmailService({
        now: () => new Date("2030-01-01T12:00:00.000Z"),
        transport: createResendEmailTransport({}),
      })
      const exit = yield* Effect.exit(service.sendOrganizationInvitationEffect(validInput))

      assert.strictEqual(exit._tag, "Failure")

      if (exit._tag === "Failure") {
        const error = exit.cause.reasons.find((reason) => reason._tag === "Fail")?.error

        expect(error).toBeInstanceOf(EmailConfigurationError)
        expect(error).toMatchObject({
          missingKeys: ["RESEND_API_KEY", "RESEND_FROM"],
          retryable: false,
        })
      }
    })
  )

  it.effect("uses the hashed idempotency key and returns the provider receipt", () =>
    Effect.gen(function* () {
      let receivedIdempotencyKey = ""
      const client = createResendClient(async (_email, options) => {
        receivedIdempotencyKey = options.idempotencyKey

        return {
          data: { id: "email_provider_123" },
          error: null,
        }
      })
      const service = createEmailService({
        now: () => new Date("2030-01-01T12:00:00.000Z"),
        transport: createResendEmailTransport({
          apiKey: "re_test",
          createClient: () => client,
          from: "verified@example.test",
        }),
      })

      const receipt = yield* service.sendOrganizationInvitationEffect(validInput)

      expect(receipt).toEqual({
        deliveryId: "email_provider_123",
        mode: "resend",
      })
      expect(receivedIdempotencyKey).toMatch(/^organization-invitation-/)
      expect(receivedIdempotencyKey).not.toContain(validInput.invitationId)
    })
  )

  it.effect("classifies provider failure without exposing recipient or invitation token", () =>
    Effect.gen(function* () {
      const client = createResendClient(async () => ({
        data: null,
        error: {
          name: "rate_limit_exceeded",
          statusCode: 429,
        },
      }))
      const service = createEmailService({
        now: () => new Date("2030-01-01T12:00:00.000Z"),
        transport: createResendEmailTransport({
          apiKey: "re_test",
          createClient: () => client,
          from: "verified@example.test",
        }),
      })
      const exit = yield* Effect.exit(service.sendOrganizationInvitationEffect(validInput))

      assert.strictEqual(exit._tag, "Failure")

      if (exit._tag === "Failure") {
        const error = exit.cause.reasons.find((reason) => reason._tag === "Fail")?.error

        expect(error).toBeInstanceOf(EmailProviderError)
        expect(error).toMatchObject({
          providerCode: "rate_limit_exceeded",
          retryable: true,
          statusCode: 429,
        })
        expect(JSON.stringify(error)).not.toContain(validInput.invitationId)
        expect(JSON.stringify(error)).not.toContain(validInput.recipientEmail)
      }
    })
  )

  it.effect("does not mark deterministic provider rejection as retryable", () =>
    Effect.gen(function* () {
      const client = createResendClient(async () => ({
        data: null,
        error: {
          name: "validation_error",
          statusCode: 422,
        },
      }))
      const service = createEmailService({
        now: () => new Date("2030-01-01T12:00:00.000Z"),
        transport: createResendEmailTransport({
          apiKey: "re_test",
          createClient: () => client,
          from: "verified@example.test",
        }),
      })
      const exit = yield* Effect.exit(service.sendOrganizationInvitationEffect(validInput))

      assert.strictEqual(exit._tag, "Failure")

      if (exit._tag === "Failure") {
        const error = exit.cause.reasons.find((reason) => reason._tag === "Fail")?.error

        expect(error).toMatchObject({
          providerCode: "validation_error",
          retryable: false,
          statusCode: 422,
        })
      }
    })
  )
})

function createResendClient(send: ResendEmailClient["emails"]["send"]): ResendEmailClient {
  return {
    emails: {
      send,
    },
  }
}
