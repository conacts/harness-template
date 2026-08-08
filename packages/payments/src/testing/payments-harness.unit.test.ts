import { createAuditTestHarness } from "@repo/audit/testing"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import {
  PaymentsAuditRecordError,
  PaymentsProviderError,
  PaymentsRepositoryError,
  PaymentsWebhookVerificationError,
} from "../errors.js"
import type { CreateCheckoutSessionRecordInput } from "../repository/types.js"
import { createPaymentsService } from "../service/factory.js"
import {
  buildBillingCheckoutSessionRecord,
  buildBillingCustomerRecord,
  buildBillingSubscriptionRecord,
} from "./factories/payments.js"
import { createFakeStripeBillingProvider } from "./provider.js"
import { createMemoryPaymentsRepository } from "./repository.js"
import { paymentsTestDate } from "./types.js"

const organizationId = "org_payments_harness"
const authorization = {
  actor: {
    apiKeyId: "key_payments_harness",
    configId: organizationId,
    environment: "test",
    organizationId,
    type: "api_key",
  },
  permissionGrants: [{ permissions: ["create"], resource: "billing_checkout_session" }],
} as const

function setMetadataSourceName(
  metadata: Readonly<Record<string, unknown>> | null,
  name: string
): void {
  const source = metadata?.["source"]

  if (typeof source !== "object" || source === null) {
    throw new TypeError("Expected source metadata.")
  }

  Reflect.set(source, "name", name)
}

describe("Payments public testing harness", () => {
  it("defers memory repository reads and writes until Effect execution", async () => {
    let nowCalls = 0
    const repository = createMemoryPaymentsRepository({
      now: () => new Date(paymentsTestDate.getTime() + nowCalls++),
    })
    const createCustomer = repository.createBillingCustomerRecordEffect({
      id: "billing_customer_lazy",
      organizationId,
      provider: "stripe",
      providerCustomerId: "cus_payments_lazy",
    })
    const findCustomer = repository.findBillingCustomerByIdEffect({
      billingCustomerId: "billing_customer_lazy",
    })

    expect(nowCalls).toBe(0)

    const first = await Effect.runPromise(createCustomer)

    expect(nowCalls).toBe(1)
    await expect(Effect.runPromise(findCustomer)).resolves.toEqual(first)

    const secondError = await Effect.runPromise(Effect.flip(createCustomer))

    expect(secondError).toBeInstanceOf(PaymentsRepositoryError)
    expect(nowCalls).toBe(1)
  })

  it("isolates default repository timestamps from caller mutation", async () => {
    const expectedTimestamp = paymentsTestDate.getTime()
    const repository = createMemoryPaymentsRepository()
    const firstCustomer = await Effect.runPromise(
      repository.createBillingCustomerRecordEffect({
        id: "billing_customer_clock_first",
        organizationId: "org_payments_clock_first",
        provider: "stripe",
        providerCustomerId: "cus_payments_clock_first",
      })
    )

    firstCustomer.createdAt.setUTCFullYear(2040)

    const secondCustomer = await Effect.runPromise(
      repository.createBillingCustomerRecordEffect({
        id: "billing_customer_clock_second",
        organizationId: "org_payments_clock_second",
        provider: "stripe",
        providerCustomerId: "cus_payments_clock_second",
      })
    )
    const separateRepositoryCustomer = await Effect.runPromise(
      createMemoryPaymentsRepository().createBillingCustomerRecordEffect({
        id: "billing_customer_clock_separate",
        organizationId: "org_payments_clock_separate",
        provider: "stripe",
        providerCustomerId: "cus_payments_clock_separate",
      })
    )

    expect(paymentsTestDate.getTime()).toBe(expectedTimestamp)
    expect(secondCustomer.createdAt.getTime()).toBe(expectedTimestamp)
    expect(separateRepositoryCustomer.createdAt.getTime()).toBe(expectedTimestamp)
    expect(secondCustomer.createdAt).not.toBe(paymentsTestDate)
    expect(separateRepositoryCustomer.createdAt).not.toBe(paymentsTestDate)
  })

  it("isolates stored customer records from caller mutation", async () => {
    const repository = createMemoryPaymentsRepository()
    const metadataJson = { source: { name: "original" } }
    const createdCustomer = await Effect.runPromise(
      repository.createBillingCustomerRecordEffect({
        id: "billing_customer_record_isolation",
        metadataJson,
        organizationId: "org_payments_record_isolation",
        provider: "stripe",
        providerCustomerId: "cus_payments_record_isolation",
      })
    )

    createdCustomer.createdAt.setUTCFullYear(2040)
    metadataJson.source.name = "mutated input"
    setMetadataSourceName(createdCustomer.metadataJson, "mutated result")

    const firstRead = await Effect.runPromise(
      repository.findBillingCustomerByIdEffect({
        billingCustomerId: createdCustomer.id,
      })
    )

    expect(firstRead?.createdAt.getTime()).toBe(paymentsTestDate.getTime())
    expect(firstRead?.updatedAt.getTime()).toBe(paymentsTestDate.getTime())
    expect(firstRead?.metadataJson).toEqual({ source: { name: "original" } })
    expect(firstRead).not.toBe(createdCustomer)
    expect(firstRead?.createdAt).not.toBe(firstRead?.updatedAt)

    firstRead?.updatedAt.setUTCFullYear(2041)
    setMetadataSourceName(firstRead?.metadataJson ?? null, "mutated read")

    await expect(
      Effect.runPromise(
        repository.findBillingCustomerByIdEffect({
          billingCustomerId: createdCustomer.id,
        })
      )
    ).resolves.toMatchObject({
      createdAt: paymentsTestDate,
      metadataJson: { source: { name: "original" } },
      updatedAt: paymentsTestDate,
    })
  })

  it("normalizes metadata through durable JSON serialization before writes", async () => {
    const repository = createMemoryPaymentsRepository()
    const customer = await Effect.runPromise(
      repository.createBillingCustomerRecordEffect({
        id: "billing_customer_json_metadata",
        metadataJson: { optional: undefined, source: "customer" },
        organizationId,
        provider: "stripe",
        providerCustomerId: "cus_json_metadata",
      })
    )

    expect(customer.metadataJson).toEqual({ source: "customer" })

    const customerError = await Effect.runPromise(
      Effect.flip(
        repository.createBillingCustomerRecordEffect({
          id: "billing_customer_invalid_json_metadata",
          metadataJson: { amount: 1n },
          organizationId: "org_payments_invalid_customer_metadata",
          provider: "stripe",
          providerCustomerId: "cus_invalid_json_metadata",
        })
      )
    )

    expect(customerError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "createBillingCustomerRecord",
    })

    const checkoutInput = {
      billingCustomerId: customer.id,
      cancelUrl: "https://example.test/cancel",
      id: "billing_checkout_json_metadata",
      idempotencyKey: "checkout-json-metadata",
      metadataJson: { optional: undefined, source: "checkout" },
      mode: "subscription",
      organizationId,
      provider: "stripe",
      providerCheckoutSessionId: null,
      successUrl: "https://example.test/success",
    } as const
    const checkout = await Effect.runPromise(
      repository.createCheckoutSessionRecordEffect(checkoutInput)
    )

    expect(checkout.metadataJson).toEqual({ source: "checkout" })

    const claimError = await Effect.runPromise(
      Effect.flip(
        repository.claimPendingCheckoutSessionRecordEffect({
          ...checkoutInput,
          id: "billing_checkout_invalid_claim_metadata",
          idempotencyKey: "checkout-invalid-claim-metadata",
          metadataJson: { amount: 1n },
        })
      )
    )

    expect(claimError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "claimPendingCheckoutSessionRecord",
    })

    const completedCheckout = await Effect.runPromise(
      repository.markCheckoutSessionCompletedEffect({
        checkoutSessionId: checkout.id,
        completedAt: new Date("2026-01-02T00:00:00.000Z"),
        metadataJson: { optional: undefined, source: "completed" },
        organizationId,
      })
    )

    expect(completedCheckout?.metadataJson).toEqual({ source: "completed" })

    const pendingCheckout = await Effect.runPromise(
      repository.createCheckoutSessionRecordEffect({
        ...checkoutInput,
        id: "billing_checkout_invalid_completion_metadata",
        idempotencyKey: "checkout-invalid-completion-metadata",
      })
    )
    const completionError = await Effect.runPromise(
      Effect.flip(
        repository.markCheckoutSessionCompletedEffect({
          checkoutSessionId: pendingCheckout.id,
          completedAt: new Date("2026-01-02T00:00:00.000Z"),
          metadataJson: { amount: 1n },
          organizationId,
        })
      )
    )

    expect(completionError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "markCheckoutSessionCompleted",
    })
    await expect(
      Effect.runPromise(
        repository.findCheckoutSessionByIdEffect({
          checkoutSessionId: pendingCheckout.id,
          organizationId,
        })
      )
    ).resolves.toMatchObject({ metadataJson: { source: "checkout" }, status: "pending" })

    const subscription = await Effect.runPromise(
      repository.upsertSubscriptionSnapshotEffect({
        id: "billing_subscription_json_metadata",
        metadataJson: { optional: undefined, source: "subscription" },
        organizationId,
        provider: "stripe",
        providerSubscriptionId: "sub_json_metadata",
        status: "active",
      })
    )

    expect(subscription.metadataJson).toEqual({ source: "subscription" })

    const subscriptionError = await Effect.runPromise(
      Effect.flip(
        repository.upsertSubscriptionSnapshotEffect({
          id: subscription.id,
          metadataJson: { amount: 1n },
          organizationId,
          provider: "stripe",
          providerSubscriptionId: subscription.providerSubscriptionId,
          status: "active",
        })
      )
    )

    expect(subscriptionError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "upsertSubscriptionSnapshot",
    })
    await expect(
      Effect.runPromise(
        repository.findBillingSubscriptionByProviderEffect({
          provider: "stripe",
          providerSubscriptionId: subscription.providerSubscriptionId,
        })
      )
    ).resolves.toEqual(subscription)
  })

  it("isolates default fake provider timestamps from caller mutation", async () => {
    const expectedTimestamp = paymentsTestDate.getTime()
    const stripe = createFakeStripeBillingProvider()
    const firstSubscription = await Effect.runPromise(
      stripe.retrieveSubscriptionEffect({ providerSubscriptionId: "sub_clock_first" })
    )
    const firstEvent = await Effect.runPromise(
      stripe.constructWebhookEventEffect({ payload: "{}", signature: "stripe-signature" })
    )

    firstSubscription.currentPeriodStart?.setUTCFullYear(2040)
    firstEvent.eventCreatedAt.setUTCFullYear(2041)

    const secondSubscription = await Effect.runPromise(
      stripe.retrieveSubscriptionEffect({ providerSubscriptionId: "sub_clock_second" })
    )
    const secondEvent = await Effect.runPromise(
      stripe.constructWebhookEventEffect({ payload: "{}", signature: "stripe-signature" })
    )

    expect(paymentsTestDate.getTime()).toBe(expectedTimestamp)
    expect(secondSubscription.currentPeriodStart?.getTime()).toBe(expectedTimestamp)
    expect(secondEvent.eventCreatedAt.getTime()).toBe(expectedTimestamp)
    expect(secondSubscription.currentPeriodStart).not.toBe(firstSubscription.currentPeriodStart)
    expect(secondEvent.eventCreatedAt).not.toBe(firstEvent.eventCreatedAt)
    expect(secondSubscription.currentPeriodStart).not.toBe(paymentsTestDate)
    expect(secondEvent.eventCreatedAt).not.toBe(paymentsTestDate)
  })

  it("matches durable customer uniqueness constraints", async () => {
    const repository = createMemoryPaymentsRepository()

    await Effect.runPromise(
      repository.createBillingCustomerRecordEffect({
        id: "billing_customer_unique",
        organizationId,
        provider: "stripe",
        providerCustomerId: "cus_payments_unique",
      })
    )

    const organizationProviderError = await Effect.runPromise(
      Effect.flip(
        repository.createBillingCustomerRecordEffect({
          id: "billing_customer_duplicate_organization",
          organizationId,
          provider: "stripe",
          providerCustomerId: "cus_payments_other",
        })
      )
    )
    const providerCustomerError = await Effect.runPromise(
      Effect.flip(
        repository.createBillingCustomerRecordEffect({
          id: "billing_customer_duplicate_provider",
          organizationId: "org_payments_other",
          provider: "stripe",
          providerCustomerId: "cus_payments_unique",
        })
      )
    )
    const primaryKeyError = await Effect.runPromise(
      Effect.flip(
        repository.createBillingCustomerRecordEffect({
          id: "billing_customer_unique",
          organizationId: "org_payments_primary_key_other",
          provider: "stripe",
          providerCustomerId: "cus_payments_primary_key_other",
        })
      )
    )

    expect(organizationProviderError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "createBillingCustomerRecord",
    })
    expect(providerCustomerError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "createBillingCustomerRecord",
    })
    expect(primaryKeyError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "createBillingCustomerRecord",
    })
  })

  it("rejects blank customer provider IDs without mutating memory state", async () => {
    const repository = createMemoryPaymentsRepository()

    for (const [suffix, providerCustomerId] of [
      ["empty", ""],
      ["whitespace", "   "],
    ] as const) {
      const billingCustomerId = `billing_customer_${suffix}`
      const error = await Effect.runPromise(
        Effect.flip(
          repository.createBillingCustomerRecordEffect({
            id: billingCustomerId,
            organizationId: `org_payments_${suffix}`,
            provider: "stripe",
            providerCustomerId,
          })
        )
      )

      expect(error).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "createBillingCustomerRecord",
      })
      await expect(
        Effect.runPromise(repository.findBillingCustomerByIdEffect({ billingCustomerId }))
      ).resolves.toBeNull()
    }

    await expect(
      Effect.runPromise(
        repository.createBillingCustomerRecordEffect({
          id: "billing_customer_whitespace",
          organizationId: "org_payments_whitespace",
          provider: "stripe",
          providerCustomerId: "cus_payments_whitespace",
        })
      )
    ).resolves.toMatchObject({
      id: "billing_customer_whitespace",
      providerCustomerId: "cus_payments_whitespace",
    })
  })

  it("rejects blank customer email and name fields without mutating memory state", async () => {
    const repository = createMemoryPaymentsRepository()

    for (const [suffix, email, name] of [
      ["email_empty", "", undefined],
      ["email_whitespace", "   ", undefined],
      ["name_empty", undefined, ""],
      ["name_whitespace", undefined, "   "],
    ] as const) {
      const billingCustomerId = `billing_customer_${suffix}`
      const error = await Effect.runPromise(
        Effect.flip(
          repository.createBillingCustomerRecordEffect({
            email,
            id: billingCustomerId,
            name,
            organizationId: `org_payments_${suffix}`,
            provider: "stripe",
            providerCustomerId: `cus_payments_${suffix}`,
          })
        )
      )

      expect(error).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "createBillingCustomerRecord",
      })
      await expect(
        Effect.runPromise(repository.findBillingCustomerByIdEffect({ billingCustomerId }))
      ).resolves.toBeNull()
    }
  })

  it("selects the newest archived customer by update and creation timestamps", async () => {
    const newestTimestamp = new Date("2026-01-03T00:00:00.000Z")
    const newestArchivedCustomer = buildBillingCustomerRecord({
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
      id: "billing_customer_archived_newest",
      organizationId,
      providerCustomerId: "cus_archived_newest",
      status: "archived",
      updatedAt: newestTimestamp,
    })
    const repository = createMemoryPaymentsRepository({
      customers: [
        buildBillingCustomerRecord({
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          id: "billing_customer_archived_stale",
          organizationId,
          providerCustomerId: "cus_archived_stale",
          status: "archived",
          updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        }),
        buildBillingCustomerRecord({
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          id: "billing_customer_archived_older_tie",
          organizationId,
          providerCustomerId: "cus_archived_older_tie",
          status: "archived",
          updatedAt: newestTimestamp,
        }),
        newestArchivedCustomer,
      ],
    })

    await expect(
      Effect.runPromise(
        repository.findBillingCustomerByOrganizationEffect({
          organizationId,
          provider: "stripe",
          status: "archived",
        })
      )
    ).resolves.toEqual(newestArchivedCustomer)
  })

  it("matches durable checkout-session uniqueness constraints", async () => {
    const repository = createMemoryPaymentsRepository({
      customers: [
        buildBillingCustomerRecord({
          id: "billing_customer_checkout_unique",
          organizationId,
        }),
      ],
    })
    const checkoutSession = {
      billingCustomerId: "billing_customer_checkout_unique",
      cancelUrl: "https://example.test/cancel",
      id: "billing_checkout_unique",
      idempotencyKey: "checkout-idempotency-unique",
      mode: "subscription",
      organizationId,
      provider: "stripe",
      providerCheckoutSessionId: "cs_checkout_unique",
      successUrl: "https://example.test/success",
    } as const

    await Effect.runPromise(repository.createCheckoutSessionRecordEffect(checkoutSession))

    const duplicateInputs = [
      {
        ...checkoutSession,
        idempotencyKey: "checkout-idempotency-other-id",
        providerCheckoutSessionId: "cs_checkout_other_id",
      },
      {
        ...checkoutSession,
        id: "billing_checkout_duplicate_provider_session",
        idempotencyKey: "checkout-idempotency-other-provider-session",
      },
      {
        ...checkoutSession,
        id: "billing_checkout_duplicate_idempotency",
        providerCheckoutSessionId: "cs_checkout_other_idempotency",
      },
    ]

    for (const duplicateInput of duplicateInputs) {
      const error = await Effect.runPromise(
        Effect.flip(repository.createCheckoutSessionRecordEffect(duplicateInput))
      )

      expect(error).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "createCheckoutSessionRecord",
      })
    }
  })

  it("rejects blank checkout-session fields before memory mutation", async () => {
    const customer = buildBillingCustomerRecord({
      id: "billing_customer_checkout_blank",
      organizationId,
    })
    const checkoutSession = {
      billingCustomerId: customer.id,
      cancelUrl: "https://example.test/cancel",
      id: "billing_checkout_blank",
      idempotencyKey: "checkout-idempotency-blank",
      mode: "subscription",
      organizationId,
      provider: "stripe",
      providerCheckoutSessionId: "cs_checkout_blank",
      successUrl: "https://example.test/success",
    } satisfies CreateCheckoutSessionRecordInput
    const invalidFields = [
      ["success_url_empty", "successUrl", ""],
      ["success_url_whitespace", "successUrl", "   "],
      ["cancel_url_empty", "cancelUrl", ""],
      ["cancel_url_whitespace", "cancelUrl", "   "],
      ["idempotency_key_empty", "idempotencyKey", ""],
      ["idempotency_key_whitespace", "idempotencyKey", "   "],
      ["provider_id_empty", "providerCheckoutSessionId", ""],
      ["provider_id_whitespace", "providerCheckoutSessionId", "   "],
    ] as const satisfies ReadonlyArray<
      readonly [
        string,
        keyof Pick<
          CreateCheckoutSessionRecordInput,
          "cancelUrl" | "idempotencyKey" | "providerCheckoutSessionId" | "successUrl"
        >,
        string,
      ]
    >

    for (const [suffix, field, value] of invalidFields) {
      const invalidInput = {
        ...checkoutSession,
        [field]: value,
        id: `billing_checkout_create_${suffix}`,
      }
      const createRepository = createMemoryPaymentsRepository({ customers: [customer] })
      const createError = await Effect.runPromise(
        Effect.flip(createRepository.createCheckoutSessionRecordEffect(invalidInput))
      )

      expect(createError).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "createCheckoutSessionRecord",
      })
      await expect(
        Effect.runPromise(
          createRepository.createCheckoutSessionRecordEffect({
            ...checkoutSession,
            id: invalidInput.id,
          })
        )
      ).resolves.toMatchObject({ id: invalidInput.id })

      const claimInput = {
        ...invalidInput,
        id: `billing_checkout_claim_${suffix}`,
        metadataJson: { checkoutUrlRequested: true },
      } as const
      const claimRepository = createMemoryPaymentsRepository({ customers: [customer] })
      const claimError = await Effect.runPromise(
        Effect.flip(claimRepository.claimPendingCheckoutSessionRecordEffect(claimInput))
      )

      expect(claimError).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "claimPendingCheckoutSessionRecord",
      })
      await expect(
        Effect.runPromise(
          claimRepository.createCheckoutSessionRecordEffect({
            ...checkoutSession,
            id: claimInput.id,
          })
        )
      ).resolves.toMatchObject({ id: claimInput.id })
    }
  })

  it("matches durable checkout-session customer foreign-key constraints", async () => {
    const matchingCustomer = buildBillingCustomerRecord({
      id: "billing_customer_checkout_fk",
      organizationId,
      providerCustomerId: "cus_checkout_fk",
    })
    const otherOrganizationCustomer = buildBillingCustomerRecord({
      id: "billing_customer_checkout_other_organization",
      organizationId: "org_payments_other",
      providerCustomerId: "cus_checkout_other_organization",
    })
    const repository = createMemoryPaymentsRepository({
      customers: [matchingCustomer, otherOrganizationCustomer],
    })
    const checkoutSession = {
      billingCustomerId: matchingCustomer.id,
      cancelUrl: "https://example.test/cancel",
      id: "billing_checkout_fk",
      mode: "subscription",
      organizationId,
      provider: "stripe",
      successUrl: "https://example.test/success",
    } as const

    for (const invalidCustomerId of [
      "billing_customer_checkout_missing",
      otherOrganizationCustomer.id,
    ]) {
      const error = await Effect.runPromise(
        Effect.flip(
          repository.createCheckoutSessionRecordEffect({
            ...checkoutSession,
            billingCustomerId: invalidCustomerId,
          })
        )
      )

      expect(error).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "createCheckoutSessionRecord",
      })
    }

    await expect(
      Effect.runPromise(
        repository.findCheckoutSessionByIdEffect({
          checkoutSessionId: checkoutSession.id,
          organizationId,
        })
      )
    ).resolves.toBeNull()

    const claimError = await Effect.runPromise(
      Effect.flip(
        repository.claimPendingCheckoutSessionRecordEffect({
          ...checkoutSession,
          billingCustomerId: otherOrganizationCustomer.id,
          metadataJson: { checkoutUrlRequested: true },
        })
      )
    )

    expect(claimError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "claimPendingCheckoutSessionRecord",
    })
    await expect(
      Effect.runPromise(repository.createCheckoutSessionRecordEffect(checkoutSession))
    ).resolves.toMatchObject({
      billingCustomerId: matchingCustomer.id,
      organizationId,
    })
  })

  it("rejects direct persistence without Audit before mutation", async () => {
    const repository = createMemoryPaymentsRepository()
    const service = createPaymentsService({
      createCustomerId: () => "billing_customer_missing_audit",
      getRepository: () => repository,
      persistenceMode: "direct",
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createBillingCustomerRecordEffect({
          organizationId,
          providerCustomerId: "cus_missing_audit",
        })
      )
    )

    expect(error).toBeInstanceOf(PaymentsAuditRecordError)
    await expect(
      Effect.runPromise(
        repository.findBillingCustomerByOrganizationEffect({
          organizationId,
          provider: "stripe",
        })
      )
    ).resolves.toBeNull()
  })

  it("matches the durable authoritative hosted-checkout metadata predicate", async () => {
    const metadataRepresentations = [
      [true, "true"],
      ["true", true],
    ] as const

    for (const [index, [existingValue, requestedValue]] of metadataRepresentations.entries()) {
      const customer = buildBillingCustomerRecord({
        id: `billing_customer_authoritative_unique_${index}`,
        organizationId,
      })
      const repository = createMemoryPaymentsRepository({ customers: [customer] })
      const checkoutSession = {
        billingCustomerId: customer.id,
        cancelUrl: "https://example.test/cancel",
        id: `billing_checkout_authoritative_first_${index}`,
        idempotencyKey: `checkout-authoritative-first-${index}`,
        metadataJson: { checkoutUrlRequested: existingValue },
        mode: "subscription",
        organizationId,
        provider: "stripe",
        providerCheckoutSessionId: `cs_authoritative_first_${index}`,
        successUrl: "https://example.test/success",
      } as const
      const conflictingCheckoutSession = {
        ...checkoutSession,
        id: `billing_checkout_authoritative_second_${index}`,
        idempotencyKey: `checkout-authoritative-second-${index}`,
        metadataJson: { checkoutUrlRequested: requestedValue },
        providerCheckoutSessionId: `cs_authoritative_second_${index}`,
      } as const

      const first = await Effect.runPromise(
        repository.createCheckoutSessionRecordEffect(checkoutSession)
      )
      const error = await Effect.runPromise(
        Effect.flip(repository.createCheckoutSessionRecordEffect(conflictingCheckoutSession))
      )

      expect(error).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "createCheckoutSessionRecord",
      })
      await expect(
        Effect.runPromise(
          repository.claimPendingCheckoutSessionRecordEffect(conflictingCheckoutSession)
        )
      ).resolves.toEqual({ checkoutSession: first, created: false })
      await expect(
        Effect.runPromise(
          repository.findPendingCheckoutSessionByOrganizationEffect({
            organizationId,
            provider: "stripe",
          })
        )
      ).resolves.toEqual(first)
    }
  })

  it("rejects checkout-session unique-key conflicts in pending claims", async () => {
    const existing = buildBillingCheckoutSessionRecord({
      id: "billing_checkout_claim_existing",
      idempotencyKey: "checkout-claim-existing",
      organizationId: "org_payments_existing",
      providerCheckoutSessionId: "cs_claim_existing",
    })
    const repository = createMemoryPaymentsRepository({
      checkoutSessions: [existing],
      customers: [
        buildBillingCustomerRecord({
          id: "billing_customer_claim_unique",
          organizationId,
        }),
      ],
    })
    const claim = {
      billingCustomerId: "billing_customer_claim_unique",
      cancelUrl: "https://example.test/cancel",
      id: "billing_checkout_claim_unique",
      idempotencyKey: "checkout-claim-unique",
      metadataJson: { checkoutUrlRequested: true },
      mode: "subscription",
      organizationId,
      provider: "stripe",
      providerCheckoutSessionId: "cs_claim_unique",
      successUrl: "https://example.test/success",
    } as const
    const conflictingClaims = [
      { ...claim, id: existing.id },
      { ...claim, providerCheckoutSessionId: existing.providerCheckoutSessionId },
      { ...claim, idempotencyKey: existing.idempotencyKey },
    ]

    for (const conflictingClaim of conflictingClaims) {
      const error = await Effect.runPromise(
        Effect.flip(repository.claimPendingCheckoutSessionRecordEffect(conflictingClaim))
      )

      expect(error).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "claimPendingCheckoutSessionRecord",
      })
    }

    await expect(
      Effect.runPromise(
        repository.findPendingCheckoutSessionByOrganizationEffect({
          organizationId,
          provider: "stripe",
        })
      )
    ).resolves.toBeNull()
  })

  it("reuses the durable ordered pending row after a claim conflict", async () => {
    const matchingCustomer = buildBillingCustomerRecord({
      id: "billing_customer_claim_preserved",
      organizationId,
    })
    const olderConflictingCheckout = buildBillingCheckoutSessionRecord({
      billingCustomerId: matchingCustomer.id,
      createdAt: paymentsTestDate,
      id: "billing_checkout_claim_preserved_old",
      idempotencyKey: "checkout-claim-preserved-conflict",
      metadataJson: { checkoutUrlRequested: true },
      organizationId,
      pendingHostedClaimAuthoritative: false,
    })
    const newerPendingCheckout = buildBillingCheckoutSessionRecord({
      billingCustomerId: matchingCustomer.id,
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
      id: "billing_checkout_claim_preserved_new",
      idempotencyKey: "checkout-claim-preserved-new",
      metadataJson: { checkoutUrlRequested: true },
      organizationId,
      pendingHostedClaimAuthoritative: false,
    })
    const repository = createMemoryPaymentsRepository({
      checkoutSessions: [olderConflictingCheckout, newerPendingCheckout],
      customers: [matchingCustomer],
    })

    const claim = await Effect.runPromise(
      repository.claimPendingCheckoutSessionRecordEffect({
        billingCustomerId: matchingCustomer.id,
        cancelUrl: "https://example.test/cancel",
        id: "billing_checkout_claim_preserved_requested",
        idempotencyKey: olderConflictingCheckout.idempotencyKey,
        metadataJson: { checkoutUrlRequested: true },
        mode: "subscription",
        organizationId,
        provider: "stripe",
        successUrl: "https://example.test/success",
      })
    )

    expect(claim).toEqual({ checkoutSession: newerPendingCheckout, created: false })
    await expect(
      Effect.runPromise(
        repository.findCheckoutSessionByIdEffect({
          checkoutSessionId: "billing_checkout_claim_preserved_requested",
          organizationId,
        })
      )
    ).resolves.toBeNull()
  })

  it("rejects duplicate provider checkout-session attachments", async () => {
    const firstCheckout = buildBillingCheckoutSessionRecord({
      id: "billing_checkout_attach_first",
      organizationId,
    })
    const secondCheckout = buildBillingCheckoutSessionRecord({
      id: "billing_checkout_attach_second",
      organizationId: "org_payments_other",
    })
    const repository = createMemoryPaymentsRepository({
      checkoutSessions: [firstCheckout, secondCheckout],
    })

    await Effect.runPromise(
      repository.attachCheckoutSessionProviderEffect({
        checkoutSessionId: firstCheckout.id,
        organizationId: firstCheckout.organizationId,
        providerCheckoutSessionId: "cs_attach_unique",
      })
    )

    const error = await Effect.runPromise(
      Effect.flip(
        repository.attachCheckoutSessionProviderEffect({
          checkoutSessionId: secondCheckout.id,
          organizationId: secondCheckout.organizationId,
          providerCheckoutSessionId: "cs_attach_unique",
        })
      )
    )
    const preserved = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: secondCheckout.id,
        organizationId: secondCheckout.organizationId,
      })
    )

    expect(error).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "attachCheckoutSessionProvider",
    })
    expect(preserved).toEqual(secondCheckout)
  })

  it("rejects blank provider checkout-session attachments", async () => {
    const checkout = buildBillingCheckoutSessionRecord({
      id: "billing_checkout_attach_blank",
      organizationId,
    })
    const repository = createMemoryPaymentsRepository({ checkoutSessions: [checkout] })

    for (const providerCheckoutSessionId of ["", "   "]) {
      const error = await Effect.runPromise(
        Effect.flip(
          repository.attachCheckoutSessionProviderEffect({
            checkoutSessionId: checkout.id,
            organizationId,
            providerCheckoutSessionId,
          })
        )
      )

      expect(error).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "attachCheckoutSessionProvider",
      })
    }

    await expect(
      Effect.runPromise(
        repository.findCheckoutSessionByIdEffect({
          checkoutSessionId: checkout.id,
          organizationId,
        })
      )
    ).resolves.toEqual(checkout)
  })

  it("rejects blank provider-attempt error summaries without mutating memory state", async () => {
    const attemptedAt = new Date("2026-01-01T01:00:00.000Z")

    for (const errorSummary of ["", "   "]) {
      const checkout = buildBillingCheckoutSessionRecord({
        id: `billing_checkout_release_blank_${errorSummary.length}`,
        organizationId,
        providerAttemptStartedAt: attemptedAt,
      })
      const repository = createMemoryPaymentsRepository({ checkoutSessions: [checkout] })
      const error = await Effect.runPromise(
        Effect.flip(
          repository.releaseCheckoutSessionProviderAttemptEffect({
            attemptedAt,
            checkoutSessionId: checkout.id,
            errorSummary,
            organizationId,
          })
        )
      )

      expect(error).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "releaseCheckoutSessionProviderAttempt",
      })
      await expect(
        Effect.runPromise(
          repository.findCheckoutSessionByIdEffect({
            checkoutSessionId: checkout.id,
            organizationId,
          })
        )
      ).resolves.toEqual(checkout)
    }
  })

  it("matches durable pending-checkout selection order for preserved rows", async () => {
    const newestCreatedAt = new Date("2026-01-02T00:00:00.000Z")
    const repository = createMemoryPaymentsRepository({
      checkoutSessions: [
        buildBillingCheckoutSessionRecord({
          createdAt: new Date("2026-01-03T00:00:00.000Z"),
          id: "billing_checkout_authoritative",
          organizationId,
          pendingHostedClaimAuthoritative: true,
        }),
        buildBillingCheckoutSessionRecord({
          createdAt: paymentsTestDate,
          id: "billing_checkout_preserved_old",
          organizationId,
          pendingHostedClaimAuthoritative: false,
        }),
        buildBillingCheckoutSessionRecord({
          createdAt: newestCreatedAt,
          id: "billing_checkout_preserved_a",
          organizationId,
          pendingHostedClaimAuthoritative: false,
        }),
        buildBillingCheckoutSessionRecord({
          createdAt: newestCreatedAt,
          id: "billing_checkout_preserved_z",
          organizationId,
          pendingHostedClaimAuthoritative: false,
        }),
      ],
    })

    const pendingCheckout = await Effect.runPromise(
      repository.findPendingCheckoutSessionByOrganizationEffect({
        organizationId,
        provider: "stripe",
      })
    )

    expect(pendingCheckout?.id).toBe("billing_checkout_preserved_z")
  })

  it("matches durable subscription selection order by update and creation timestamps", async () => {
    const updatedFirst = buildBillingSubscriptionRecord({
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      id: "billing_subscription_updated_first",
      organizationId,
      providerSubscriptionId: "sub_updated_first",
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    })
    const createdFirst = buildBillingSubscriptionRecord({
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
      id: "billing_subscription_created_first",
      organizationId,
      providerSubscriptionId: "sub_created_first",
      updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    })
    const repository = createMemoryPaymentsRepository({
      now: () => new Date("2026-01-04T00:00:00.000Z"),
      subscriptions: [updatedFirst, createdFirst],
    })

    const updatedSubscription = await Effect.runPromise(
      repository.upsertSubscriptionSnapshotEffect({
        id: updatedFirst.id,
        organizationId,
        provider: "stripe",
        providerSubscriptionId: updatedFirst.providerSubscriptionId,
        status: "active",
      })
    )
    const latestAfterUpdate = await Effect.runPromise(
      repository.findBillingSubscriptionByOrganizationEffect({
        organizationId,
        provider: "stripe",
      })
    )

    expect(latestAfterUpdate).toEqual(updatedSubscription)

    const equalUpdateRepository = createMemoryPaymentsRepository({
      subscriptions: [
        { ...createdFirst, updatedAt: updatedSubscription.updatedAt },
        { ...updatedFirst, updatedAt: updatedSubscription.updatedAt },
      ],
    })
    const latestAfterCreationTieBreak = await Effect.runPromise(
      equalUpdateRepository.findBillingSubscriptionByOrganizationEffect({
        organizationId,
        provider: "stripe",
      })
    )

    expect(latestAfterCreationTieBreak?.id).toBe("billing_subscription_created_first")
  })

  it("rejects cross-organization subscription upserts", async () => {
    const existing = buildBillingSubscriptionRecord({
      id: "billing_subscription_tenant_owner",
      organizationId,
      providerSubscriptionId: "sub_tenant_owner",
    })
    const repository = createMemoryPaymentsRepository({ subscriptions: [existing] })

    const error = await Effect.runPromise(
      Effect.flip(
        repository.upsertSubscriptionSnapshotEffect({
          id: "billing_subscription_cross_tenant",
          organizationId: "org_payments_other",
          provider: "stripe",
          providerSubscriptionId: existing.providerSubscriptionId,
          status: "active",
        })
      )
    )
    const preserved = await Effect.runPromise(
      repository.findBillingSubscriptionByProviderEffect({
        provider: "stripe",
        providerSubscriptionId: existing.providerSubscriptionId,
      })
    )

    expect(error).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "upsertSubscriptionSnapshot",
    })
    expect(preserved).toEqual(existing)
  })

  it("rejects duplicate subscription primary keys", async () => {
    const existing = buildBillingSubscriptionRecord({
      id: "billing_subscription_primary_key",
      organizationId,
      providerSubscriptionId: "sub_primary_key_existing",
    })
    const repository = createMemoryPaymentsRepository({ subscriptions: [existing] })

    const error = await Effect.runPromise(
      Effect.flip(
        repository.upsertSubscriptionSnapshotEffect({
          id: existing.id,
          organizationId,
          provider: "stripe",
          providerSubscriptionId: "sub_primary_key_conflict",
          status: "active",
        })
      )
    )
    const preserved = await Effect.runPromise(
      repository.findBillingSubscriptionByProviderEffect({
        provider: "stripe",
        providerSubscriptionId: existing.providerSubscriptionId,
      })
    )
    const rejected = await Effect.runPromise(
      repository.findBillingSubscriptionByProviderEffect({
        provider: "stripe",
        providerSubscriptionId: "sub_primary_key_conflict",
      })
    )

    expect(error).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "upsertSubscriptionSnapshot",
    })
    expect(preserved).toEqual(existing)
    expect(rejected).toBeNull()
  })

  it("rejects blank subscription provider identifiers without mutating memory state", async () => {
    const invalidInputs = [
      {
        providerPriceId: "price_subscription_valid",
        providerSubscriptionId: "",
        suffix: "provider_subscription_empty",
      },
      {
        providerPriceId: "price_subscription_valid",
        providerSubscriptionId: "   ",
        suffix: "provider_subscription_whitespace",
      },
      {
        providerPriceId: "",
        providerSubscriptionId: "sub_provider_price_empty",
        suffix: "provider_price_empty",
      },
      {
        providerPriceId: "   ",
        providerSubscriptionId: "sub_provider_price_whitespace",
        suffix: "provider_price_whitespace",
      },
    ] as const

    for (const invalidInput of invalidInputs) {
      const repository = createMemoryPaymentsRepository()
      const id = `billing_subscription_${invalidInput.suffix}`
      const error = await Effect.runPromise(
        Effect.flip(
          repository.upsertSubscriptionSnapshotEffect({
            id,
            organizationId,
            provider: "stripe",
            providerPriceId: invalidInput.providerPriceId,
            providerSubscriptionId: invalidInput.providerSubscriptionId,
            status: "active",
          })
        )
      )
      const validProviderSubscriptionId = `sub_${invalidInput.suffix}_valid`

      expect(error).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "upsertSubscriptionSnapshot",
      })
      await expect(
        Effect.runPromise(
          repository.upsertSubscriptionSnapshotEffect({
            id,
            organizationId,
            provider: "stripe",
            providerPriceId: "price_subscription_valid",
            providerSubscriptionId: validProviderSubscriptionId,
            status: "active",
          })
        )
      ).resolves.toMatchObject({ id, providerSubscriptionId: validProviderSubscriptionId })
    }

    const existing = buildBillingSubscriptionRecord({
      id: "billing_subscription_provider_fields_existing",
      organizationId,
      providerPriceId: "price_subscription_existing",
      providerSubscriptionId: "sub_provider_fields_existing",
    })
    const repository = createMemoryPaymentsRepository({ subscriptions: [existing] })
    const updateError = await Effect.runPromise(
      Effect.flip(
        repository.upsertSubscriptionSnapshotEffect({
          id: existing.id,
          organizationId,
          provider: "stripe",
          providerPriceId: "   ",
          providerSubscriptionId: existing.providerSubscriptionId,
          status: "active",
        })
      )
    )
    const preserved = await Effect.runPromise(
      repository.findBillingSubscriptionByProviderEffect({
        provider: "stripe",
        providerSubscriptionId: existing.providerSubscriptionId,
      })
    )

    expect(updateError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "upsertSubscriptionSnapshot",
    })
    expect(preserved).toEqual(existing)
  })

  it("matches the durable subscription customer foreign key", async () => {
    const customer = buildBillingCustomerRecord({
      id: "billing_customer_subscription_fk",
      organizationId,
    })
    const existing = buildBillingSubscriptionRecord({
      billingCustomerId: customer.id,
      id: "billing_subscription_customer_fk_existing",
      organizationId,
      providerSubscriptionId: "sub_customer_fk_existing",
    })
    const repository = createMemoryPaymentsRepository({
      customers: [customer],
      subscriptions: [existing],
    })

    const createError = await Effect.runPromise(
      Effect.flip(
        repository.upsertSubscriptionSnapshotEffect({
          billingCustomerId: "billing_customer_subscription_fk_missing",
          id: "billing_subscription_customer_fk_new",
          organizationId,
          provider: "stripe",
          providerSubscriptionId: "sub_customer_fk_new",
          status: "active",
        })
      )
    )
    const updateError = await Effect.runPromise(
      Effect.flip(
        repository.upsertSubscriptionSnapshotEffect({
          billingCustomerId: "billing_customer_subscription_fk_missing",
          id: existing.id,
          organizationId,
          provider: "stripe",
          providerSubscriptionId: existing.providerSubscriptionId,
          status: "trialing",
        })
      )
    )
    const rejectedCreate = await Effect.runPromise(
      repository.findBillingSubscriptionByProviderEffect({
        provider: "stripe",
        providerSubscriptionId: "sub_customer_fk_new",
      })
    )
    const preserved = await Effect.runPromise(
      repository.findBillingSubscriptionByProviderEffect({
        provider: "stripe",
        providerSubscriptionId: existing.providerSubscriptionId,
      })
    )

    expect(createError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "upsertSubscriptionSnapshot",
    })
    expect(updateError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "upsertSubscriptionSnapshot",
    })
    expect(rejectedCreate).toBeNull()
    expect(preserved).toEqual(existing)
  })

  it("matches durable subscription period-pair constraints", async () => {
    const periodStart = new Date("2026-01-01T00:00:00.000Z")
    const periodEnd = new Date("2026-02-01T00:00:00.000Z")
    const invalidPeriodPairs = [
      { currentPeriodStart: periodStart },
      { currentPeriodEnd: periodEnd },
      { currentPeriodStart: periodStart, currentPeriodEnd: periodStart },
      { currentPeriodStart: periodEnd, currentPeriodEnd: periodStart },
      { trialStart: periodStart },
      { trialEnd: periodEnd },
      { trialStart: periodStart, trialEnd: periodStart },
      { trialStart: periodEnd, trialEnd: periodStart },
    ]

    for (const [index, periodPair] of invalidPeriodPairs.entries()) {
      const repository = createMemoryPaymentsRepository()
      const error = await Effect.runPromise(
        Effect.flip(
          repository.upsertSubscriptionSnapshotEffect({
            id: `billing_subscription_invalid_period_${index}`,
            organizationId,
            provider: "stripe",
            providerSubscriptionId: `sub_invalid_period_${index}`,
            status: "active",
            ...periodPair,
          })
        )
      )

      expect(error).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "upsertSubscriptionSnapshot",
      })
    }

    const existing = buildBillingSubscriptionRecord({
      currentPeriodEnd: periodEnd,
      currentPeriodStart: periodStart,
      id: "billing_subscription_valid_period",
      organizationId,
      providerSubscriptionId: "sub_valid_period",
    })
    const repository = createMemoryPaymentsRepository({ subscriptions: [existing] })
    const partialUpdateError = await Effect.runPromise(
      Effect.flip(
        repository.upsertSubscriptionSnapshotEffect({
          currentPeriodEnd: null,
          id: existing.id,
          organizationId,
          provider: "stripe",
          providerSubscriptionId: existing.providerSubscriptionId,
          status: "active",
        })
      )
    )
    const preserved = await Effect.runPromise(
      repository.findBillingSubscriptionByProviderEffect({
        provider: "stripe",
        providerSubscriptionId: existing.providerSubscriptionId,
      })
    )

    expect(partialUpdateError).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "upsertSubscriptionSnapshot",
    })
    expect(preserved).toEqual(existing)
  })

  it("matches durable checkout completion fields and write timestamp", async () => {
    const completedAt = new Date("2026-01-02T00:00:00.000Z")
    const staleMetadata = { stale: true }
    const writeAt = new Date("2026-01-03T00:00:00.000Z")
    const repository = createMemoryPaymentsRepository({
      checkoutSessions: [
        buildBillingCheckoutSessionRecord({
          id: "billing_checkout_clear_completion",
          metadataJson: staleMetadata,
          organizationId,
          providerCheckoutSessionId: "cs_stale_clear",
        }),
        buildBillingCheckoutSessionRecord({
          id: "billing_checkout_preserve_completion",
          metadataJson: staleMetadata,
          organizationId,
          providerCheckoutSessionId: "cs_stale_preserve",
        }),
      ],
      now: () => writeAt,
    })

    const cleared = await Effect.runPromise(
      repository.markCheckoutSessionCompletedEffect({
        checkoutSessionId: "billing_checkout_clear_completion",
        completedAt,
        metadataJson: null,
        organizationId,
        providerCheckoutSessionId: null,
      })
    )
    const preserved = await Effect.runPromise(
      repository.markCheckoutSessionCompletedEffect({
        checkoutSessionId: "billing_checkout_preserve_completion",
        completedAt,
        organizationId,
      })
    )

    expect(cleared).toMatchObject({
      completedAt,
      metadataJson: null,
      providerCheckoutSessionId: null,
      status: "completed",
      updatedAt: writeAt,
    })
    expect(preserved).toMatchObject({
      completedAt,
      metadataJson: staleMetadata,
      providerCheckoutSessionId: "cs_stale_preserve",
      status: "completed",
      updatedAt: writeAt,
    })
  })

  it("preserves provider-attempt state when completing a recovered checkout", async () => {
    const completedAt = new Date("2026-01-02T00:00:00.000Z")
    const providerAttemptStartedAt = new Date("2026-01-01T01:00:00.000Z")
    const checkoutSession = buildBillingCheckoutSessionRecord({
      id: "billing_checkout_completion_recovered_attempt",
      organizationId,
      providerAttemptStartedAt,
    })
    const repository = createMemoryPaymentsRepository({ checkoutSessions: [checkoutSession] })

    const completed = await Effect.runPromise(
      repository.markCheckoutSessionCompletedEffect({
        checkoutSessionId: checkoutSession.id,
        completedAt,
        organizationId: checkoutSession.organizationId,
        providerCheckoutSessionId: "cs_completion_recovered_attempt",
      })
    )

    expect(completed).toMatchObject({
      completedAt,
      providerAttemptStartedAt,
      providerCheckoutSessionId: "cs_completion_recovered_attempt",
      status: "completed",
    })
  })

  it("rejects blank provider checkout-session IDs during completion", async () => {
    for (const [suffix, providerCheckoutSessionId] of [
      ["empty", ""],
      ["whitespace", "   "],
    ] as const) {
      const checkoutSession = buildBillingCheckoutSessionRecord({
        id: `billing_checkout_completion_${suffix}`,
        organizationId,
      })
      const repository = createMemoryPaymentsRepository({ checkoutSessions: [checkoutSession] })

      const error = await Effect.runPromise(
        Effect.flip(
          repository.markCheckoutSessionCompletedEffect({
            checkoutSessionId: checkoutSession.id,
            completedAt: new Date("2026-01-02T00:00:00.000Z"),
            organizationId: checkoutSession.organizationId,
            providerCheckoutSessionId,
          })
        )
      )
      const preserved = await Effect.runPromise(
        repository.findCheckoutSessionByIdEffect({
          checkoutSessionId: checkoutSession.id,
          organizationId: checkoutSession.organizationId,
        })
      )

      expect(error).toMatchObject({
        _tag: "PaymentsRepositoryError",
        operation: "markCheckoutSessionCompleted",
      })
      expect(preserved).toEqual(checkoutSession)
    }
  })

  it("rejects duplicate provider checkout-session IDs during completion", async () => {
    const attachedCheckout = buildBillingCheckoutSessionRecord({
      id: "billing_checkout_completed_provider_owner",
      organizationId: "org_payments_provider_owner",
      providerCheckoutSessionId: "cs_completion_unique",
    })
    const completingCheckout = buildBillingCheckoutSessionRecord({
      id: "billing_checkout_completed_provider_conflict",
      organizationId,
    })
    const repository = createMemoryPaymentsRepository({
      checkoutSessions: [attachedCheckout, completingCheckout],
    })

    const error = await Effect.runPromise(
      Effect.flip(
        repository.markCheckoutSessionCompletedEffect({
          checkoutSessionId: completingCheckout.id,
          completedAt: new Date("2026-01-02T00:00:00.000Z"),
          organizationId: completingCheckout.organizationId,
          providerCheckoutSessionId: attachedCheckout.providerCheckoutSessionId,
        })
      )
    )
    const preserved = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: completingCheckout.id,
        organizationId: completingCheckout.organizationId,
      })
    )

    expect(error).toMatchObject({
      _tag: "PaymentsRepositoryError",
      operation: "markCheckoutSessionCompleted",
    })
    expect(preserved).toEqual(completingCheckout)
  })

  it("supports multiple organization lifecycles with one default fake provider", async () => {
    const repository = createMemoryPaymentsRepository({ now: () => paymentsTestDate })
    const { auditService } = createAuditTestHarness({ now: () => paymentsTestDate })
    const stripe = createFakeStripeBillingProvider()
    const lifecycles = [
      {
        checkoutSessionId: "billing_checkout_multi_first",
        customerId: "billing_customer_multi_first",
        organizationId: "org_payments_multi_first",
      },
      {
        checkoutSessionId: "billing_checkout_multi_second",
        customerId: "billing_customer_multi_second",
        organizationId: "org_payments_multi_second",
      },
    ] as const

    for (const lifecycle of lifecycles) {
      const service = createPaymentsService({
        audit: auditService,
        createCheckoutSessionId: () => lifecycle.checkoutSessionId,
        createCustomerId: () => lifecycle.customerId,
        getRepository: () => repository,
        now: () => paymentsTestDate,
        persistenceMode: "direct",
        stripe,
      })
      const result = await Effect.runPromise(
        service.createHostedCheckoutSessionEffect({
          authorization: {
            actor: {
              apiKeyId: `key_${lifecycle.organizationId}`,
              configId: lifecycle.organizationId,
              environment: "test",
              organizationId: lifecycle.organizationId,
              type: "api_key",
            },
            permissionGrants: [{ permissions: ["create"], resource: "billing_checkout_session" }],
          },
          cancelUrl: "https://example.test/cancel",
          organizationId: lifecycle.organizationId,
          successUrl: "https://example.test/success",
        })
      )
      const customer = await Effect.runPromise(
        repository.findBillingCustomerByOrganizationEffect({
          organizationId: lifecycle.organizationId,
          provider: "stripe",
        })
      )

      expect(customer?.providerCustomerId).toBe(`cus_${lifecycle.organizationId}`)
      expect(result.provider).toMatchObject({
        providerCheckoutSessionId: `cs_${lifecycle.checkoutSessionId}`,
        url: `https://checkout.stripe.test/cs_${lifecycle.checkoutSessionId}`,
      })
    }
  })

  it("derives default fake subscription scope from the completed checkout", async () => {
    const scopedOrganizationId = "org_payments_default_subscription_scope"
    const billingCustomerId = "billing_customer_default_subscription_scope"
    const billingCheckoutSessionId = "billing_checkout_default_subscription_scope"
    const providerCheckoutSessionId = "cs_default_subscription_scope"
    const providerSubscriptionId = "sub_default_subscription_scope"
    const completedAt = new Date("2026-01-02T00:00:00.000Z")
    const repository = createMemoryPaymentsRepository({
      checkoutSessions: [
        buildBillingCheckoutSessionRecord({
          billingCustomerId,
          id: billingCheckoutSessionId,
          organizationId: scopedOrganizationId,
          providerCheckoutSessionId,
        }),
      ],
      customers: [
        buildBillingCustomerRecord({
          id: billingCustomerId,
          organizationId: scopedOrganizationId,
          providerCustomerId: `cus_${scopedOrganizationId}`,
        }),
      ],
    })
    const { auditService } = createAuditTestHarness()
    const stripe = createFakeStripeBillingProvider({
      constructWebhookEventEffect: () =>
        Effect.succeed({
          checkoutSession: {
            billingCheckoutSessionId,
            billingCustomerId,
            completedAt,
            metadataJson: null,
            organizationId: scopedOrganizationId,
            providerCheckoutSessionId,
            providerCustomerId: `cus_${scopedOrganizationId}`,
            providerSubscriptionId,
          },
          eventCreatedAt: completedAt,
          eventId: "evt_default_subscription_scope",
          eventType: "checkout.session.completed",
          kind: "checkout_session_completed",
        }),
    })
    const service = createPaymentsService({
      audit: auditService,
      createSubscriptionId: () => "billing_subscription_default_scope",
      getRepository: () => repository,
      persistenceMode: "direct",
      stripe,
    })

    const result = await Effect.runPromise(
      service.syncStripeWebhookEventEffect({
        payload: '{"id":"evt_default_subscription_scope"}',
        signature: "stripe-signature",
      })
    )
    const subscription = await Effect.runPromise(
      repository.findBillingSubscriptionByProviderEffect({
        provider: "stripe",
        providerSubscriptionId,
      })
    )
    const checkout = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: billingCheckoutSessionId,
        organizationId: scopedOrganizationId,
      })
    )

    expect(result.handled).toBe(true)
    expect(subscription).toMatchObject({
      billingCustomerId,
      organizationId: scopedOrganizationId,
      providerSubscriptionId,
    })
    expect(checkout).toMatchObject({
      completedAt,
      status: "completed",
    })
  })

  it("preserves the service-requested expiry with the default fake provider", async () => {
    const requestedAt = new Date("2026-05-22T12:30:00.123Z")
    const expectedExpiresAt = new Date("2026-05-23T11:30:00.000Z")
    const repository = createMemoryPaymentsRepository({ now: () => new Date(requestedAt) })
    const { auditService } = createAuditTestHarness({ now: () => new Date(requestedAt) })
    const service = createPaymentsService({
      audit: auditService,
      createCheckoutSessionId: () => "billing_checkout_requested_expiry",
      createCustomerId: () => "billing_customer_requested_expiry",
      getRepository: () => repository,
      now: () => new Date(requestedAt),
      persistenceMode: "direct",
      stripe: createFakeStripeBillingProvider(),
    })

    const result = await Effect.runPromise(
      service.createHostedCheckoutSessionEffect({
        authorization,
        cancelUrl: "https://example.test/cancel",
        organizationId,
        successUrl: "https://example.test/success",
      })
    )

    expect(result.provider.expiresAt).toEqual(expectedExpiresAt)
    expect(result.checkoutSession.expiresAt).toEqual(expectedExpiresAt)
  })

  it("fails through the provider error channel when hosted checkout omits the provider", async () => {
    const customer = buildBillingCustomerRecord({
      id: "billing_customer_missing_provider",
      organizationId,
      providerCustomerId: "cus_missing_provider",
    })
    const repository = createMemoryPaymentsRepository({ customers: [customer] })
    const { auditService } = createAuditTestHarness({ now: () => paymentsTestDate })
    const service = createPaymentsService({
      audit: auditService,
      createCheckoutSessionId: () => "billing_checkout_missing_provider",
      getRepository: () => repository,
      now: () => paymentsTestDate,
      persistenceMode: "direct",
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createHostedCheckoutSessionEffect({
          authorization,
          cancelUrl: "https://example.test/cancel",
          organizationId,
          successUrl: "https://example.test/success",
        })
      )
    )
    const checkoutSession = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: "billing_checkout_missing_provider",
        organizationId,
      })
    )

    expect(error).toMatchObject({
      _tag: "PaymentsProviderError",
      operation: "stripe.checkout.sessions.create",
    })
    expect(checkoutSession).toBeNull()
  })

  it("releases a failed provider claim and retries the same audited intent idempotently", async () => {
    const repository = createMemoryPaymentsRepository({ now: () => paymentsTestDate })
    const { auditRepository, auditService } = createAuditTestHarness({
      now: () => paymentsTestDate,
    })
    let providerAttempts = 0
    const stripe = createFakeStripeBillingProvider({
      createCheckoutSessionEffect: () => {
        providerAttempts += 1

        if (providerAttempts === 1) {
          return Effect.fail(
            new PaymentsProviderError({
              cause: new Error("provider unavailable"),
              operation: "stripe.checkout.sessions.create",
            })
          )
        }

        return Effect.succeed({
          expiresAt: new Date("2026-01-01T23:00:00.000Z"),
          providerCheckoutSessionId: "cs_payments_retry",
          providerSubscriptionId: null,
          url: "https://checkout.stripe.test/cs_payments_retry",
        })
      },
      createCustomerEffect: () => Effect.succeed({ providerCustomerId: "cus_payments_retry" }),
    })
    const service = createPaymentsService({
      audit: auditService,
      createCheckoutSessionId: () => "billing_checkout_payments_retry",
      createCustomerId: () => "billing_customer_payments_retry",
      getRepository: () => repository,
      now: () => paymentsTestDate,
      persistenceMode: "direct",
      stripe,
    })
    const input = {
      authorization,
      cancelUrl: "https://example.test/cancel",
      organizationId,
      successUrl: "https://example.test/success",
    } as const

    const firstError = await Effect.runPromise(
      Effect.flip(service.createHostedCheckoutSessionEffect(input))
    )
    const released = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: "billing_checkout_payments_retry",
        organizationId,
      })
    )
    const retried = await Effect.runPromise(service.createHostedCheckoutSessionEffect(input))
    const auditEvents = await Effect.runPromise(
      auditRepository.listAuditEventsEffect({ limit: 10, organizationId })
    )

    expect(firstError).toBeInstanceOf(PaymentsProviderError)
    expect(released).toMatchObject({
      errorSummary: "Hosted Checkout provider attempt requires idempotent retry.",
      id: "billing_checkout_payments_retry",
      providerAttemptStartedAt: null,
      providerCheckoutSessionId: null,
      status: "pending",
    })
    expect(retried).toMatchObject({
      checkoutSession: {
        id: "billing_checkout_payments_retry",
        providerCheckoutSessionId: "cs_payments_retry",
      },
      provider: { providerCheckoutSessionId: "cs_payments_retry" },
    })
    expect(providerAttempts).toBe(2)
    expect(auditEvents.map((event) => event.action).sort()).toEqual([
      "billing.checkout.started",
      "billing.customer.created",
    ])
  })

  it("keeps webhook verification inside the configurable fake provider", async () => {
    const repository = createMemoryPaymentsRepository()
    const { auditService } = createAuditTestHarness()
    const service = createPaymentsService({
      audit: auditService,
      getRepository: () => repository,
      persistenceMode: "direct",
      stripe: createFakeStripeBillingProvider({
        constructWebhookEventEffect: () =>
          Effect.fail(
            new PaymentsWebhookVerificationError({
              cause: new Error("invalid fake signature"),
            })
          ),
      }),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.syncStripeWebhookEventEffect({
          payload: "{}",
          signature: "invalid",
        })
      )
    )

    expect(error).toBeInstanceOf(PaymentsWebhookVerificationError)
  })
})
