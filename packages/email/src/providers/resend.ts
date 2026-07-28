import { Effect } from "effect"
import { Resend } from "resend"

import { EmailConfigurationError, EmailProviderError } from "../errors.js"
import type { EmailTransport, RenderedEmail } from "./types.js"

type ResendErrorResponse = {
  readonly name?: string
  readonly statusCode?: number
}

export type ResendEmailClient = {
  readonly emails: {
    readonly send: (
      email: {
        readonly from: string
        readonly html: string
        readonly subject: string
        readonly text: string
        readonly to: string
      },
      options: { readonly idempotencyKey: string }
    ) => Promise<{
      readonly data: { readonly id: string } | null
      readonly error: ResendErrorResponse | null
    }>
  }
}

export function createResendEmailTransport(options: {
  readonly apiKey?: string
  readonly createClient?: (apiKey: string) => ResendEmailClient
  readonly from?: string
}): EmailTransport {
  const createClient = options.createClient ?? createResendEmailClient

  return {
    sendEffect: (email) => {
      const { apiKey, from } = options
      const missingKeys = [
        ...(apiKey !== undefined && apiKey.length > 0 ? [] : (["RESEND_API_KEY"] as const)),
        ...(from !== undefined && from.length > 0 ? [] : (["RESEND_FROM"] as const)),
      ]

      if (apiKey === undefined || apiKey.length === 0 || from === undefined || from.length === 0) {
        return Effect.fail(new EmailConfigurationError({ missingKeys }))
      }

      const client = createClient(apiKey)

      return Effect.tryPromise({
        catch: () =>
          new EmailProviderError({
            providerCode: "transport_error",
            retryable: true,
          }),
        try: () => sendWithResend(client, from, email),
      }).pipe(
        Effect.flatMap((response) => {
          if (response.error) {
            const statusCode = response.error.statusCode

            return Effect.fail(
              new EmailProviderError({
                providerCode: normalizeProviderCode(response.error.name),
                retryable: statusCode === 429 || (statusCode !== undefined && statusCode >= 500),
                ...(statusCode === undefined ? {} : { statusCode }),
              })
            )
          }

          if (response.data?.id === undefined || response.data.id.length === 0) {
            return Effect.fail(
              new EmailProviderError({
                providerCode: "missing_delivery_id",
                retryable: false,
              })
            )
          }

          return Effect.succeed({
            deliveryId: response.data.id,
            mode: "resend" as const,
          })
        })
      )
    },
  }
}

function createResendEmailClient(apiKey: string): ResendEmailClient {
  const resend = new Resend(apiKey)
  return {
    emails: {
      send: async (email, options) => {
        const result = await resend.emails.send(email, options)
        return {
          data: result.data ? { id: result.data.id } : null,
          error: result.error
            ? {
                name: result.error.name,
                statusCode: result.error.statusCode ?? undefined,
              }
            : null,
        }
      },
    },
  }
}

function sendWithResend(client: ResendEmailClient, from: string, email: RenderedEmail) {
  return client.emails.send(
    {
      from,
      html: email.html,
      subject: email.subject,
      text: email.text,
      to: email.to,
    },
    {
      idempotencyKey: email.idempotencyKey,
    }
  )
}

function normalizeProviderCode(value: string | undefined): string {
  const normalized = value
    ?.trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9_-]/g, "_")

  const truncated = normalized?.slice(0, 80) ?? ""

  return truncated.length > 0 ? truncated : "provider_error"
}
