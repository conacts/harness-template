import { inspect } from "node:util"

import { createLogger } from "@repo/logger"
import { Cause, Schema } from "effect"
import { describe, expect, it, vi } from "vitest"

import {
  PaymentsAuditRecordError,
  PaymentsProviderError,
  PaymentsRepositoryError,
  PaymentsWebhookVerificationError,
} from "./errors.js"

const sensitiveValues = [
  "sk_test_har148_must_not_log",
  "4242424242424242",
  "whsec_har148_must_not_log",
  "Bearer har148_must_not_log",
  '{"secret":"har148_request_body_must_not_log"}',
] as const

describe("Payments foreign error causes", () => {
  it("replaces every package error cause with one schema-safe marker", () => {
    const auditError = new PaymentsAuditRecordError({
      cause: createSensitiveCause(),
    })
    const repositoryError = new PaymentsRepositoryError({
      cause: createSensitiveCause(),
      operation: "createBillingCustomerRecord",
    })
    const providerError = new PaymentsProviderError({
      cause: createSensitiveCause(),
      operation: "stripe.checkout.sessions.create",
      providerCode: "api_connection_error",
    })
    const webhookError = new PaymentsWebhookVerificationError({
      cause: createSensitiveCause(),
    })
    const fixtures = [
      {
        encoded: Schema.encodeUnknownSync(PaymentsAuditRecordError)(auditError),
        error: auditError,
      },
      {
        encoded: Schema.encodeUnknownSync(PaymentsRepositoryError)(repositoryError),
        error: repositoryError,
      },
      {
        encoded: Schema.encodeUnknownSync(PaymentsProviderError)(providerError),
        error: providerError,
      },
      {
        encoded: Schema.encodeUnknownSync(PaymentsWebhookVerificationError)(webhookError),
        error: webhookError,
      },
    ]

    for (const fixture of fixtures) {
      expect(fixture.error.cause).toBe("redacted")
      expect(fixture.encoded).toMatchObject({
        cause: "redacted",
      })
      expectSensitiveValuesAbsent(JSON.stringify(fixture.error))
      expectSensitiveValuesAbsent(inspect(fixture.error, { depth: null }))
      expectSensitiveValuesAbsent(JSON.stringify(fixture.encoded))
      expectSensitiveValuesAbsent(Cause.pretty(Cause.fail(fixture.error)))
    }

    expect(providerError).toMatchObject({
      operation: "stripe.checkout.sessions.create",
      provider: "stripe",
      providerCode: "api_connection_error",
    })
  })

  it("keeps sentinels out of the emitted structured logger events", () => {
    const errors = [
      new PaymentsAuditRecordError({ cause: createSensitiveCause() }),
      new PaymentsRepositoryError({
        cause: createSensitiveCause(),
        operation: "findBillingCustomerByOrganization",
      }),
      new PaymentsProviderError({
        cause: createSensitiveCause(),
        operation: "stripe.customers.create",
        providerCode: "api_connection_error",
      }),
      new PaymentsWebhookVerificationError({ cause: createSensitiveCause() }),
    ]

    const emittedEvents = withConsoleLogSuppressed(() =>
      errors.map((error) => {
        const logger = createLogger({
          operation: "payments.error.redaction",
        })

        logger.error(error)

        return logger.emit()
      })
    )

    expect(emittedEvents).toHaveLength(errors.length)
    expect(emittedEvents).not.toContain(null)
    expectSensitiveValuesAbsent(JSON.stringify(emittedEvents))
    expectSensitiveValuesAbsent(inspect(emittedEvents, { depth: null }))
  })
})

function createSensitiveCause(): Error {
  return Object.assign(new Error(sensitiveValues.join(" | ")), {
    authorization: sensitiveValues[3],
    cardNumber: sensitiveValues[1],
    code: sensitiveValues[0],
    request: {
      body: sensitiveValues[4],
    },
    webhookSecret: sensitiveValues[2],
  })
}

function expectSensitiveValuesAbsent(output: string): void {
  for (const sensitiveValue of sensitiveValues) {
    expect(output).not.toContain(sensitiveValue)
  }
}

function withConsoleLogSuppressed<T>(run: () => T): T {
  const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => undefined)

  try {
    return run()
  } finally {
    consoleLogSpy.mockRestore()
  }
}
