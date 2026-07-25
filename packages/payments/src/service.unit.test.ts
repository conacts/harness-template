import {
  AuditRepositoryError,
  type AuditEventRecord,
  type AuditService,
  type ListAuditEventsInput,
  type RecordAuditEventInput,
} from "@repo/audit"
import { AccessDeniedError, type AccessPermissionGrant } from "@repo/access"
import { Cause, Effect, Exit } from "effect"
import { describe, expect, it, vi } from "vitest"

import {
  PaymentsAuditRecordError,
  PaymentsInputError,
  PaymentsLinkMismatchError,
  PaymentsNotFoundError,
  PaymentsProviderError,
  PaymentsRepositoryError,
  PaymentsStateError,
} from "./errors.js"
import { paymentsAuditActions } from "./audit/index.js"
import type {
  StripeBillingProvider,
  StripeBillingWebhookEvent,
  StripeSubscriptionSnapshot,
} from "./providers/stripe/index.js"
import { createPaymentsService, type PaymentsAccessAuthorizationInput } from "./service.js"
import type {
  BillingCheckoutSessionRecord,
  BillingCustomerRecord,
  BillingSubscriptionRecord,
  PaymentsRepository,
} from "./repository.js"

const hostedCheckoutRequestedAt = new Date("2026-05-21T13:30:00.000Z")
const hostedCheckoutExpiresAt = new Date("2026-05-22T12:30:00.000Z")

describe("PaymentsService", () => {
  it("creates and finds active billing customers", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const service = createPaymentsService({
      audit,
      createCustomerId: () => "billing_customer_test",
      getRepository: () => repository,
      persistenceMode: "direct",
    })

    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        email: " billing@example.com ",
        metadataJson: { source: "test" },
        name: " Test Billing ",
        organizationId: " org_123 ",
        providerCustomerId: " cus_123 ",
      })
    )
    const found = await Effect.runPromise(
      service.findBillingCustomerByOrganizationEffect({
        organizationId: "org_123",
      })
    )

    expect(customer).toMatchObject({
      email: "billing@example.com",
      id: "billing_customer_test",
      name: "Test Billing",
      organizationId: "org_123",
      provider: "stripe",
      providerCustomerId: "cus_123",
      status: "active",
    })
    expect(found?.id).toBe(customer.id)
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.customerCreated,
    ])
  })

  it("records checkout completion and subscription snapshots", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const completedAt = new Date("2026-05-22T12:00:00.000Z")
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_test",
      createCustomerId: () => "billing_customer_test",
      createSubscriptionId: () => "billing_subscription_test",
      getRepository: () => repository,
      now: () => completedAt,
      persistenceMode: "direct",
    })

    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        organizationId: "org_123",
        providerCustomerId: "cus_123",
      })
    )
    const checkout = await Effect.runPromise(
      service.createCheckoutSessionRecordEffect({
        authorization: createPaymentsAuthorization(customer.organizationId, [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        mode: "subscription",
        organizationId: customer.organizationId,
        providerCheckoutSessionId: "cs_test_123",
        successUrl: "https://example.com/success",
      })
    )
    const completed = await Effect.runPromise(
      service.markCheckoutSessionCompletedEffect({
        checkoutSessionId: checkout.id,
        organizationId: customer.organizationId,
      })
    )
    const subscription = await Effect.runPromise(
      service.upsertSubscriptionSnapshotEffect({
        billingCustomerId: customer.id,
        currentPeriodEnd: new Date("2026-07-01T00:00:00.000Z"),
        currentPeriodStart: new Date("2026-06-01T00:00:00.000Z"),
        organizationId: customer.organizationId,
        providerPriceId: "price_test_123",
        providerSubscriptionId: "sub_test_123",
        status: "active",
      })
    )
    const updatedSubscription = await Effect.runPromise(
      service.upsertSubscriptionSnapshotEffect({
        billingCustomerId: customer.id,
        cancelAtPeriodEnd: true,
        organizationId: customer.organizationId,
        providerPriceId: "price_test_456",
        providerSubscriptionId: "sub_test_123",
        status: "past_due",
      })
    )

    expect(completed.status).toBe("completed")
    expect(completed.completedAt).toEqual(completedAt)
    expect(checkout.idempotencyKey).toBe(
      "harness:billing.checkout_session.create:org_123:billing_checkout_test"
    )
    expect(completed.providerCheckoutSessionId).toBe("cs_test_123")
    expect(subscription.id).toBe("billing_subscription_test")
    expect(updatedSubscription.id).toBe(subscription.id)
    expect(updatedSubscription.providerPriceId).toBe("price_test_456")
    expect(updatedSubscription.status).toBe("past_due")
    expect(updatedSubscription.cancelAtPeriodEnd).toBe(true)
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.customerCreated,
      paymentsAuditActions.checkoutStarted,
      paymentsAuditActions.checkoutCompleted,
      paymentsAuditActions.subscriptionUpdated,
      paymentsAuditActions.subscriptionUpdated,
    ])
    expect(audit.events[1]).toMatchObject({
      context: {
        idempotencyKey: "harness:billing.checkout_session.create:org_123:billing_checkout_test",
      },
      resource: {
        id: "billing_checkout_test",
        type: "billing_checkout_session",
      },
    })
  })

  it("creates hosted Stripe checkout sessions with durable local records", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const stripe = createStripeBillingProviderStub()
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_hosted",
      createCustomerId: () => "billing_customer_hosted",
      getRepository: () => repository,
      now: () => hostedCheckoutRequestedAt,
      stripe,
      persistenceMode: "direct",
    })

    const result = await Effect.runPromise(
      service.createHostedCheckoutSessionEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        cancelUrl: "https://example.com/cancel",
        customerEmail: " billing@example.com ",
        customerName: " Example Inc. ",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )
    const status = await Effect.runPromise(
      service.getBillingStatusEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["read"], resource: "billing_status" },
        ]),
        organizationId: "org_123",
      })
    )

    expect(result.provider.url).toBe("https://checkout.stripe.com/cs_test_123")
    expect(result.checkoutSession).toMatchObject({
      billingCustomerId: "billing_customer_hosted",
      expiresAt: new Date("2026-05-22T12:30:00.000Z"),
      id: "billing_checkout_hosted",
      idempotencyKey: "harness:billing.checkout_session.create:org_123:billing_checkout_hosted",
      providerCheckoutSessionId: "cs_test_123",
      status: "pending",
    })
    expect(status.customer).toMatchObject({
      email: "billing@example.com",
      name: "Example Inc.",
      organizationId: "org_123",
      providerCustomerId: "cus_test_123",
    })
    expect(stripe.createCustomerEffect).toHaveBeenCalledWith({
      email: "billing@example.com",
      idempotencyKey: "harness:billing.customer.create:org_123",
      name: "Example Inc.",
      organizationId: "org_123",
    })
    expect(stripe.createCheckoutSessionEffect).toHaveBeenCalledWith({
      billingCheckoutSessionId: "billing_checkout_hosted",
      billingCustomerId: "billing_customer_hosted",
      cancelUrl: "https://example.com/cancel",
      expiresAt: hostedCheckoutExpiresAt,
      idempotencyKey: "harness:billing.checkout_session.create:org_123:billing_checkout_hosted",
      organizationId: "org_123",
      priceId: "price_test_fixed_monthly",
      providerCustomerId: "cus_test_123",
      successUrl: "https://example.com/success",
    })
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.customerCreated,
      paymentsAuditActions.checkoutStarted,
    ])
  })

  it.each(["active", "trialing"] as const)(
    "blocks hosted checkout when a subscription is already %s",
    async (status) => {
      const repository = createMemoryPaymentsRepository()
      const audit = createMemoryAuditService()
      const stripe = createStripeBillingProviderStub()
      const claimCheckoutRecord = vi.spyOn(repository, "claimPendingCheckoutSessionRecordEffect")
      const service = createPaymentsService({
        audit,
        createCheckoutSessionId: () => `billing_checkout_blocked_${status}`,
        createSubscriptionId: () => `billing_subscription_${status}`,
        getRepository: () => repository,
        stripe,
        persistenceMode: "direct",
      })
      const subscription = await Effect.runPromise(
        service.upsertSubscriptionSnapshotEffect({
          organizationId: "org_123",
          providerSubscriptionId: `sub_${status}`,
          status,
        })
      )

      audit.events.length = 0

      const exit = await Effect.runPromiseExit(
        service.createHostedCheckoutSessionEffect({
          authorization: createPaymentsAuthorization("org_123", [
            { permissions: ["create"], resource: "billing_checkout_session" },
          ]),
          cancelUrl: "https://example.com/cancel",
          organizationId: "org_123",
          successUrl: "https://example.com/success",
        })
      )

      expect(findFailedError(exit)).toBeInstanceOf(PaymentsStateError)
      expect(findFailedError(exit)).toMatchObject({
        action: "create hosted checkout session",
        resourceId: subscription.id,
        resourceType: "subscription",
        status,
      })
      expect(stripe.createCustomerEffect).not.toHaveBeenCalled()
      expect(stripe.createCheckoutSessionEffect).not.toHaveBeenCalled()
      expect(claimCheckoutRecord).not.toHaveBeenCalled()
      expect(audit.events).toEqual([])
    }
  )

  it("blocks a second hosted checkout while one is pending", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const stripe = createStripeBillingProviderStub()
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_pending",
      createCustomerId: () => "billing_customer_pending",
      getRepository: () => repository,
      stripe,
      persistenceMode: "direct",
    })
    const input = {
      authorization: createPaymentsAuthorization("org_123", [
        { permissions: ["create"], resource: "billing_checkout_session" },
      ]),
      cancelUrl: "https://example.com/cancel",
      organizationId: "org_123",
      successUrl: "https://example.com/success",
    } as const

    await Effect.runPromise(service.createHostedCheckoutSessionEffect(input))
    const exit = await Effect.runPromiseExit(service.createHostedCheckoutSessionEffect(input))

    expect(findFailedError(exit)).toMatchObject({
      action: "create hosted checkout session",
      resourceId: "billing_checkout_pending",
      resourceType: "checkout_session",
      status: "pending",
    })
    expect(stripe.createCheckoutSessionEffect).toHaveBeenCalledTimes(1)
  })

  it("allows only one concurrent hosted checkout request to reach Stripe", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    await Effect.runPromise(
      repository.createBillingCustomerRecordEffect({
        id: "billing_customer_concurrent",
        organizationId: "org_123",
        provider: "stripe",
        providerCustomerId: "cus_concurrent",
      })
    )
    let releaseProvider!: () => void
    let reportProviderStarted!: () => void
    const providerRelease = new Promise<void>((resolve) => {
      releaseProvider = resolve
    })
    const providerStarted = new Promise<void>((resolve) => {
      reportProviderStarted = resolve
    })
    const createCheckoutSessionEffect = vi.fn<StripeBillingProvider["createCheckoutSessionEffect"]>(
      () =>
        Effect.promise(async () => {
          reportProviderStarted()
          await providerRelease

          return {
            expiresAt: hostedCheckoutExpiresAt,
            providerCheckoutSessionId: "cs_concurrent",
            providerSubscriptionId: null,
            url: "https://checkout.stripe.com/cs_concurrent",
          }
        })
    )
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_concurrent",
      getRepository: () => repository,
      now: () => hostedCheckoutRequestedAt,
      stripe: createStripeBillingProviderStub({ createCheckoutSessionEffect }),
      persistenceMode: "direct",
    })
    const input = {
      authorization: createPaymentsAuthorization("org_123", [
        { permissions: ["create"], resource: "billing_checkout_session" },
      ]),
      cancelUrl: "https://example.com/cancel",
      organizationId: "org_123",
      successUrl: "https://example.com/success",
    } as const

    const winnerPromise = Effect.runPromise(service.createHostedCheckoutSessionEffect(input))
    await providerStarted
    const loserExit = await Effect.runPromiseExit(service.createHostedCheckoutSessionEffect(input))
    releaseProvider()
    const winner = await winnerPromise

    expect(findFailedError(loserExit)).toMatchObject({
      action: "create hosted checkout session",
      resourceId: "billing_checkout_concurrent",
      resourceType: "checkout_session",
      status: "pending",
    })
    expect(winner.checkoutSession.id).toBe("billing_checkout_concurrent")
    expect(createCheckoutSessionEffect).toHaveBeenCalledTimes(1)
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.checkoutStarted,
    ])
  })

  it("starts the provider-attempt lease from a fresh pre-provider timestamp", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const stripe = createStripeBillingProviderStub()
    const providerAttemptedAt = new Date(hostedCheckoutRequestedAt.getTime() + 16 * 60 * 1_000)
    const now = vi
      .fn<() => Date>()
      .mockReturnValueOnce(hostedCheckoutRequestedAt)
      .mockReturnValueOnce(providerAttemptedAt)
    const claimProviderAttempt = vi.spyOn(repository, "claimCheckoutSessionProviderAttemptEffect")
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_delayed_provider",
      createCustomerId: () => "billing_customer_delayed_provider",
      getRepository: () => repository,
      now,
      stripe,
      persistenceMode: "direct",
    })

    const result = await Effect.runPromise(
      service.createHostedCheckoutSessionEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        cancelUrl: "https://example.com/cancel",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )

    expect(now).toHaveBeenCalledTimes(2)
    expect(claimProviderAttempt).toHaveBeenCalledWith({
      attemptedAt: providerAttemptedAt,
      checkoutSessionId: "billing_checkout_delayed_provider",
      organizationId: "org_123",
      retryBefore: new Date(providerAttemptedAt.getTime() - 15 * 60 * 1_000),
    })
    expect(result.checkoutSession.expiresAt).toEqual(hostedCheckoutExpiresAt)
    expect(claimProviderAttempt.mock.invocationCallOrder[0] ?? 0).toBeLessThan(
      vi.mocked(stripe.createCheckoutSessionEffect).mock.invocationCallOrder[0] ?? 0
    )
  })

  it("records the hosted checkout intent before creating and attaching the Stripe session", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const stripe = createStripeBillingProviderStub()
    const claimCheckoutRecord = vi.spyOn(repository, "claimPendingCheckoutSessionRecordEffect")
    const attachCheckoutProvider = vi.spyOn(repository, "attachCheckoutSessionProviderEffect")
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_ordered",
      createCustomerId: () => "billing_customer_ordered",
      getRepository: () => repository,
      stripe,
      persistenceMode: "direct",
    })

    await Effect.runPromise(
      service.createHostedCheckoutSessionEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        cancelUrl: "https://example.com/cancel",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )

    expect(stripe.createCheckoutSessionEffect).toHaveBeenCalledTimes(1)
    expect(claimCheckoutRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "billing_checkout_ordered",
        idempotencyKey: "harness:billing.checkout_session.create:org_123:billing_checkout_ordered",
        providerCheckoutSessionId: null,
      })
    )
    expect(attachCheckoutProvider).toHaveBeenCalledWith({
      checkoutSessionId: "billing_checkout_ordered",
      expiresAt: new Date("2026-05-22T12:30:00.000Z"),
      organizationId: "org_123",
      providerCheckoutSessionId: "cs_test_123",
    })
    expect(claimCheckoutRecord.mock.invocationCallOrder[0] ?? 0).toBeLessThan(
      vi.mocked(stripe.createCheckoutSessionEffect).mock.invocationCallOrder[0] ?? 0
    )
    expect(
      vi.mocked(stripe.createCheckoutSessionEffect).mock.invocationCallOrder[0] ?? 0
    ).toBeLessThan(attachCheckoutProvider.mock.invocationCallOrder[0] ?? 0)
  })

  it("reuses the active customer row after a concurrent Stripe customer insert", async () => {
    const memoryRepository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const stripe = createStripeBillingProviderStub()
    const existingCustomer = await Effect.runPromise(
      memoryRepository.createBillingCustomerRecordEffect({
        id: "billing_customer_existing",
        organizationId: "org_123",
        provider: "stripe",
        providerCustomerId: "cus_test_123",
      })
    )
    let organizationLookupCount = 0
    const repository = {
      ...memoryRepository,
      createBillingCustomerRecordEffect: vi.fn<
        PaymentsRepository["createBillingCustomerRecordEffect"]
      >(() =>
        Effect.fail(
          new PaymentsRepositoryError({
            cause: new Error("duplicate billing_customer"),
            operation: "createBillingCustomerRecord",
          })
        )
      ),
      findBillingCustomerByOrganizationEffect: vi.fn<
        PaymentsRepository["findBillingCustomerByOrganizationEffect"]
      >((input) => {
        organizationLookupCount += 1

        if (organizationLookupCount === 1) {
          return Effect.succeed(null)
        }

        return memoryRepository.findBillingCustomerByOrganizationEffect(input)
      }),
    } satisfies PaymentsRepository
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_after_customer_race",
      createCustomerId: () => "billing_customer_losing_race",
      getRepository: () => repository,
      now: () => hostedCheckoutRequestedAt,
      stripe,
      persistenceMode: "direct",
    })

    const result = await Effect.runPromise(
      service.createHostedCheckoutSessionEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        cancelUrl: "https://example.com/cancel",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )

    expect(result.checkoutSession.billingCustomerId).toBe(existingCustomer.id)
    expect(stripe.createCheckoutSessionEffect).toHaveBeenCalledWith({
      billingCheckoutSessionId: "billing_checkout_after_customer_race",
      billingCustomerId: existingCustomer.id,
      cancelUrl: "https://example.com/cancel",
      expiresAt: hostedCheckoutExpiresAt,
      idempotencyKey:
        "harness:billing.checkout_session.create:org_123:billing_checkout_after_customer_race",
      organizationId: "org_123",
      priceId: "price_test_fixed_monthly",
      providerCustomerId: existingCustomer.providerCustomerId,
      successUrl: "https://example.com/success",
    })
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.checkoutStarted,
    ])
  })

  it("keeps the audited checkout intent recoverable when Stripe session creation fails", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const claimCheckoutRecord = vi.spyOn(repository, "claimPendingCheckoutSessionRecordEffect")
    const providerFailureSecret = "sk_test_har148_durable_summary_must_not_log"
    const stripe = createStripeBillingProviderStub({
      createCheckoutSessionEffect: vi.fn<StripeBillingProvider["createCheckoutSessionEffect"]>(() =>
        Effect.fail(
          new PaymentsProviderError({
            cause: new Error(providerFailureSecret),
            operation: "stripe.checkout.sessions.create",
          })
        )
      ),
    })
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_provider_failed",
      createCustomerId: () => "billing_customer_provider_failed",
      getRepository: () => repository,
      now: () => hostedCheckoutRequestedAt,
      stripe,
      persistenceMode: "direct",
    })

    const exit = await Effect.runPromiseExit(
      service.createHostedCheckoutSessionEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        cancelUrl: "https://example.com/cancel",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )
    const persistedCheckout = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: "billing_checkout_provider_failed",
        organizationId: "org_123",
      })
    )

    expect(findFailedError(exit)).toBeInstanceOf(PaymentsProviderError)
    expect(claimCheckoutRecord).toHaveBeenCalledTimes(1)
    expect(persistedCheckout).toMatchObject({
      errorSummary: "Hosted Checkout provider attempt requires idempotent retry.",
      id: "billing_checkout_provider_failed",
      expiresAt: hostedCheckoutExpiresAt,
      providerCheckoutSessionId: null,
      status: "pending",
    })
    expect(JSON.stringify(persistedCheckout)).not.toContain(providerFailureSecret)
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.customerCreated,
      paymentsAuditActions.checkoutStarted,
    ])
  })

  it("keeps an ambiguous intent authoritative after its local Checkout expiry", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const currentTime = { value: hostedCheckoutRequestedAt }
    const createCheckoutSessionId = vi.fn<() => string>(() => "billing_checkout_ambiguous")
    const createCheckoutSessionEffect = vi.fn<StripeBillingProvider["createCheckoutSessionEffect"]>(
      () =>
        Effect.fail(
          new PaymentsProviderError({
            cause: new Error("provider outcome unavailable"),
            operation: "stripe.checkout.sessions.create",
          })
        )
    )
    const stripe = createStripeBillingProviderStub({ createCheckoutSessionEffect })
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId,
      createCustomerId: () => "billing_customer_ambiguous",
      getRepository: () => repository,
      now: () => currentTime.value,
      stripe,
      persistenceMode: "direct",
    })
    const authorization = createPaymentsAuthorization("org_123", [
      { permissions: ["create"], resource: "billing_checkout_session" },
    ])

    const firstExit = await Effect.runPromiseExit(
      service.createHostedCheckoutSessionEffect({
        authorization,
        cancelUrl: "https://example.com/cancel",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )
    currentTime.value = new Date("2026-05-21T14:30:00.000Z")
    const changedBeforeExpiryExit = await Effect.runPromiseExit(
      service.createHostedCheckoutSessionEffect({
        authorization,
        cancelUrl: "https://example.com/corrected-cancel",
        organizationId: "org_123",
        successUrl: "https://example.com/corrected-success",
      })
    )
    currentTime.value = new Date("2026-05-22T11:59:59.000Z")
    const retryBeforeMinimumHorizonExit = await Effect.runPromiseExit(
      service.createHostedCheckoutSessionEffect({
        authorization,
        cancelUrl: "https://example.com/cancel",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )
    currentTime.value = new Date("2026-05-22T12:00:00.000Z")
    const retryAtMinimumHorizonExit = await Effect.runPromiseExit(
      service.createHostedCheckoutSessionEffect({
        authorization,
        cancelUrl: "https://example.com/corrected-cancel",
        organizationId: "org_123",
        successUrl: "https://example.com/corrected-success",
      })
    )
    currentTime.value = hostedCheckoutExpiresAt
    const retryAfterExpiryExit = await Effect.runPromiseExit(
      service.createHostedCheckoutSessionEffect({
        authorization,
        cancelUrl: "https://example.com/corrected-cancel",
        organizationId: "org_123",
        successUrl: "https://example.com/corrected-success",
      })
    )
    const ambiguousIntent = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: "billing_checkout_ambiguous",
        organizationId: "org_123",
      })
    )
    const providerCalls = createCheckoutSessionEffect.mock.calls

    expect(findFailedError(firstExit)).toBeInstanceOf(PaymentsProviderError)
    expect(findFailedError(changedBeforeExpiryExit)).toMatchObject({
      action: "create hosted checkout session",
      resourceId: "billing_checkout_ambiguous",
      status: "pending",
    })
    expect(findFailedError(retryBeforeMinimumHorizonExit)).toBeInstanceOf(PaymentsProviderError)
    expect(findFailedError(retryAtMinimumHorizonExit)).toMatchObject({
      action: "create hosted checkout session",
      resourceId: "billing_checkout_ambiguous",
      status: "pending",
    })
    expect(findFailedError(retryAfterExpiryExit)).toMatchObject({
      action: "create hosted checkout session",
      resourceId: "billing_checkout_ambiguous",
      status: "pending",
    })
    expect(createCheckoutSessionId).toHaveBeenCalledTimes(1)
    expect(providerCalls).toHaveLength(2)
    expect(providerCalls[0]?.[0]).toMatchObject({
      billingCheckoutSessionId: "billing_checkout_ambiguous",
      expiresAt: hostedCheckoutExpiresAt,
      idempotencyKey: "harness:billing.checkout_session.create:org_123:billing_checkout_ambiguous",
    })
    expect(providerCalls[1]?.[0]).toEqual(providerCalls[0]?.[0])
    expect(ambiguousIntent).toMatchObject({
      expiresAt: hostedCheckoutExpiresAt,
      providerCheckoutSessionId: null,
      status: "pending",
    })
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.customerCreated,
      paymentsAuditActions.checkoutStarted,
    ])
  })

  it("reuses a providerless checkout intent after Stripe succeeds but local attachment fails", async () => {
    const memoryRepository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    let fixedPriceId: "price_original" | "price_reconfigured" = "price_original"
    const getFixedMonthlyPriceId = vi.fn<() => typeof fixedPriceId>(() => fixedPriceId)
    const stripe = createStripeBillingProviderStub({ getFixedMonthlyPriceId })
    const createCheckoutSessionId = vi
      .fn<() => string>()
      .mockReturnValueOnce("billing_checkout_recovery")
      .mockReturnValueOnce("billing_checkout_duplicate")
    let attachAttempt = 0
    const repository = {
      ...memoryRepository,
      attachCheckoutSessionProviderEffect: vi.fn<
        PaymentsRepository["attachCheckoutSessionProviderEffect"]
      >((input) => {
        attachAttempt += 1

        if (attachAttempt === 1) {
          return Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("local attachment unavailable"),
              operation: "attachCheckoutSessionProvider",
            })
          )
        }

        return memoryRepository.attachCheckoutSessionProviderEffect(input)
      }),
    } satisfies PaymentsRepository
    const claimCheckoutRecord = vi.spyOn(repository, "claimPendingCheckoutSessionRecordEffect")
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId,
      createCustomerId: () => "billing_customer_recovery",
      getRepository: () => repository,
      now: () => hostedCheckoutRequestedAt,
      stripe,
      persistenceMode: "direct",
    })
    const input = {
      authorization: createPaymentsAuthorization("org_123", [
        { permissions: ["create"], resource: "billing_checkout_session" },
      ]),
      cancelUrl: "https://example.com/cancel",
      organizationId: "org_123",
      successUrl: "https://example.com/success",
    } as const

    const firstExit = await Effect.runPromiseExit(service.createHostedCheckoutSessionEffect(input))
    const durableIntent = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: "billing_checkout_recovery",
        organizationId: "org_123",
      })
    )
    fixedPriceId = "price_reconfigured"
    const recovered = await Effect.runPromise(service.createHostedCheckoutSessionEffect(input))
    const providerCalls = vi.mocked(stripe.createCheckoutSessionEffect).mock.calls

    expect(findFailedError(firstExit)).toBeInstanceOf(PaymentsRepositoryError)
    expect(createCheckoutSessionId).toHaveBeenCalledTimes(1)
    expect(claimCheckoutRecord).toHaveBeenCalledTimes(1)
    expect(getFixedMonthlyPriceId).toHaveBeenCalledTimes(1)
    expect(providerCalls).toHaveLength(2)
    expect(providerCalls[1]?.[0]).toEqual(providerCalls[0]?.[0])
    expect(providerCalls[0]?.[0]).toMatchObject({
      billingCheckoutSessionId: "billing_checkout_recovery",
      expiresAt: hostedCheckoutExpiresAt,
      idempotencyKey: "harness:billing.checkout_session.create:org_123:billing_checkout_recovery",
      priceId: "price_original",
    })
    expect(durableIntent?.metadataJson).toMatchObject({
      providerPriceId: "price_original",
    })
    expect(recovered.checkoutSession).toMatchObject({
      id: "billing_checkout_recovery",
      providerCheckoutSessionId: "cs_test_123",
      status: "pending",
    })
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.customerCreated,
      paymentsAuditActions.checkoutStarted,
    ])
  })

  it("blocks an expired ambiguous intent until its delayed completion webhook reconciles", async () => {
    const memoryRepository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const currentTime = { value: hostedCheckoutRequestedAt }
    const completedAt = new Date(hostedCheckoutExpiresAt.getTime() - 1)
    const createCheckoutSessionId = vi.fn<() => string>(() => "billing_checkout_webhook_recovery")
    const repository = {
      ...memoryRepository,
      attachCheckoutSessionProviderEffect: vi.fn<
        PaymentsRepository["attachCheckoutSessionProviderEffect"]
      >(() =>
        Effect.fail(
          new PaymentsRepositoryError({
            cause: new Error("local attachment unavailable"),
            operation: "attachCheckoutSessionProvider",
          })
        )
      ),
    } satisfies PaymentsRepository
    const stripe = createStripeBillingProviderStub({
      constructWebhookEventEffect: vi.fn<StripeBillingProvider["constructWebhookEventEffect"]>(() =>
        Effect.succeed({
          checkoutSession: {
            billingCheckoutSessionId: "billing_checkout_webhook_recovery",
            billingCustomerId: "billing_customer_webhook_recovery",
            completedAt,
            metadataJson: { source: "stripe_webhook" },
            organizationId: "org_123",
            providerCheckoutSessionId: "cs_test_123",
            providerCustomerId: "cus_test_123",
            providerSubscriptionId: "sub_test_webhook_recovery",
          },
          eventCreatedAt: completedAt,
          eventId: "evt_test_webhook_recovery",
          eventType: "checkout.session.completed",
          kind: "checkout_session_completed",
        })
      ),
    })
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId,
      createCustomerId: () => "billing_customer_webhook_recovery",
      getRepository: () => repository,
      now: () => currentTime.value,
      stripe,
      persistenceMode: "direct",
    })
    const input = {
      authorization: createPaymentsAuthorization("org_123", [
        { permissions: ["create"], resource: "billing_checkout_session" },
      ]),
      cancelUrl: "https://example.com/cancel",
      organizationId: "org_123",
      successUrl: "https://example.com/success",
    } as const

    const createExit = await Effect.runPromiseExit(service.createHostedCheckoutSessionEffect(input))
    currentTime.value = hostedCheckoutExpiresAt
    const retryBeforeWebhookExit = await Effect.runPromiseExit(
      service.createHostedCheckoutSessionEffect(input)
    )
    const sync = await Effect.runPromise(
      service.syncStripeWebhookEventEffect({
        payload: '{"id":"evt_test_webhook_recovery"}',
        signature: "stripe-signature",
      })
    )
    const completed = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: "billing_checkout_webhook_recovery",
        organizationId: "org_123",
      })
    )

    expect(findFailedError(createExit)).toBeInstanceOf(PaymentsRepositoryError)
    expect(findFailedError(retryBeforeWebhookExit)).toMatchObject({
      action: "create hosted checkout session",
      resourceId: "billing_checkout_webhook_recovery",
      status: "pending",
    })
    expect(createCheckoutSessionId).toHaveBeenCalledTimes(1)
    expect(stripe.createCheckoutSessionEffect).toHaveBeenCalledTimes(1)
    expect(sync.handled).toBe(true)
    expect(completed).toMatchObject({
      providerCheckoutSessionId: "cs_test_123",
      status: "completed",
    })
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.customerCreated,
      paymentsAuditActions.checkoutStarted,
      paymentsAuditActions.subscriptionUpdated,
      paymentsAuditActions.checkoutCompleted,
    ])
  })

  it("keeps checkout pending through subscription reconciliation failures and webhook retry", async () => {
    const memoryRepository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const completedAt = new Date("2026-05-22T12:00:00.000Z")
    let subscriptionUpsertAttempt = 0
    const repository = {
      ...memoryRepository,
      upsertSubscriptionSnapshotEffect: vi.fn<
        PaymentsRepository["upsertSubscriptionSnapshotEffect"]
      >((input) => {
        subscriptionUpsertAttempt += 1

        if (subscriptionUpsertAttempt === 1) {
          return Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("subscription persistence unavailable"),
              operation: "upsertSubscriptionSnapshot",
            })
          )
        }

        return memoryRepository.upsertSubscriptionSnapshotEffect(input)
      }),
    } satisfies PaymentsRepository
    let subscriptionRetrieveAttempt = 0
    const retrieveSubscriptionEffect = vi.fn<StripeBillingProvider["retrieveSubscriptionEffect"]>(
      (input) => {
        subscriptionRetrieveAttempt += 1

        if (subscriptionRetrieveAttempt === 1) {
          return Effect.fail(
            new PaymentsProviderError({
              cause: new Error("subscription retrieval unavailable"),
              operation: "stripe.subscriptions.retrieve",
            })
          )
        }

        return Effect.succeed(
          createStripeSubscriptionSnapshot({
            billingCustomerId: "billing_customer_reconciliation",
            providerSubscriptionId: input.providerSubscriptionId,
          })
        )
      }
    )
    const stripe = createStripeBillingProviderStub({
      constructWebhookEventEffect: vi.fn<StripeBillingProvider["constructWebhookEventEffect"]>(() =>
        Effect.succeed({
          checkoutSession: {
            billingCheckoutSessionId: "billing_checkout_reconciliation",
            billingCustomerId: "billing_customer_reconciliation",
            completedAt,
            metadataJson: { source: "stripe_webhook" },
            organizationId: "org_123",
            providerCheckoutSessionId: "cs_reconciliation",
            providerCustomerId: "cus_reconciliation",
            providerSubscriptionId: "sub_reconciliation",
          },
          eventCreatedAt: completedAt,
          eventId: "evt_reconciliation",
          eventType: "checkout.session.completed",
          kind: "checkout_session_completed",
        })
      ),
      retrieveSubscriptionEffect,
    })
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_duplicate",
      createSubscriptionId: () => "billing_subscription_reconciliation",
      getRepository: () => repository,
      stripe,
      persistenceMode: "direct",
    })
    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        id: "billing_customer_reconciliation",
        organizationId: "org_123",
        providerCustomerId: "cus_reconciliation",
      })
    )
    await Effect.runPromise(
      service.createCheckoutSessionRecordEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        id: "billing_checkout_reconciliation",
        mode: "subscription",
        organizationId: "org_123",
        providerCheckoutSessionId: "cs_reconciliation",
        successUrl: "https://example.com/success",
      })
    )
    const hostedCheckoutInput = {
      authorization: createPaymentsAuthorization("org_123", [
        { permissions: ["create"], resource: "billing_checkout_session" },
      ]),
      cancelUrl: "https://example.com/cancel",
      organizationId: "org_123",
      successUrl: "https://example.com/success",
    } as const
    const webhookInput = {
      payload: '{"id":"evt_reconciliation"}',
      signature: "stripe-signature",
    } as const

    const retrieveFailure = await Effect.runPromiseExit(
      service.syncStripeWebhookEventEffect(webhookInput)
    )
    const createAfterRetrieveFailure = await Effect.runPromiseExit(
      service.createHostedCheckoutSessionEffect(hostedCheckoutInput)
    )
    const upsertFailure = await Effect.runPromiseExit(
      service.syncStripeWebhookEventEffect(webhookInput)
    )
    const createAfterUpsertFailure = await Effect.runPromiseExit(
      service.createHostedCheckoutSessionEffect(hostedCheckoutInput)
    )
    const reconciled = await Effect.runPromise(service.syncStripeWebhookEventEffect(webhookInput))
    const checkout = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: "billing_checkout_reconciliation",
        organizationId: "org_123",
      })
    )
    const status = await Effect.runPromise(
      service.getBillingStatusEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["read"], resource: "billing_status" },
        ]),
        organizationId: "org_123",
      })
    )

    expect(findFailedError(retrieveFailure)).toBeInstanceOf(PaymentsProviderError)
    expect(findFailedError(upsertFailure)).toBeInstanceOf(PaymentsRepositoryError)
    expect(findFailedError(createAfterRetrieveFailure)).toMatchObject({
      resourceId: "billing_checkout_reconciliation",
      status: "pending",
    })
    expect(findFailedError(createAfterUpsertFailure)).toMatchObject({
      resourceId: "billing_checkout_reconciliation",
      status: "pending",
    })
    expect(stripe.createCheckoutSessionEffect).not.toHaveBeenCalled()
    expect(retrieveSubscriptionEffect).toHaveBeenCalledTimes(3)
    expect(repository.upsertSubscriptionSnapshotEffect).toHaveBeenCalledTimes(2)
    expect(reconciled.handled).toBe(true)
    expect(checkout).toMatchObject({
      providerCheckoutSessionId: "cs_reconciliation",
      status: "completed",
    })
    expect(status.subscription).toMatchObject({
      id: "billing_subscription_reconciliation",
      providerSubscriptionId: "sub_reconciliation",
      status: "active",
    })
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.customerCreated,
      paymentsAuditActions.checkoutStarted,
      paymentsAuditActions.subscriptionUpdated,
      paymentsAuditActions.checkoutCompleted,
    ])
  })

  it("syncs completed Stripe checkout webhooks into local checkout and subscription state", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const completedAt = new Date("2026-05-22T12:00:00.000Z")
    const stripe = createStripeBillingProviderStub({
      constructWebhookEventEffect: vi.fn<StripeBillingProvider["constructWebhookEventEffect"]>(() =>
        Effect.succeed({
          checkoutSession: {
            billingCheckoutSessionId: "billing_checkout_webhook",
            billingCustomerId: "billing_customer_webhook",
            completedAt,
            metadataJson: { source: "stripe_webhook" },
            organizationId: "org_123",
            providerCheckoutSessionId: "cs_test_webhook",
            providerCustomerId: "cus_test_webhook",
            providerSubscriptionId: "sub_test_webhook",
          },
          eventCreatedAt: completedAt,
          eventId: "evt_test_webhook",
          eventType: "checkout.session.completed",
          kind: "checkout_session_completed",
        })
      ),
      retrieveSubscriptionEffect: vi.fn<StripeBillingProvider["retrieveSubscriptionEffect"]>(() =>
        Effect.succeed({
          ...createStripeSubscriptionSnapshot({
            providerSubscriptionId: "sub_test_webhook",
          }),
          organizationId: null,
        })
      ),
    })
    const service = createPaymentsService({
      audit,
      createSubscriptionId: () => "billing_subscription_webhook",
      getRepository: () => repository,
      stripe,
      persistenceMode: "direct",
    })
    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        id: "billing_customer_webhook",
        organizationId: "org_123",
        providerCustomerId: "cus_test_webhook",
      })
    )
    const checkout = await Effect.runPromise(
      service.createCheckoutSessionRecordEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        id: "billing_checkout_webhook",
        mode: "subscription",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )

    const sync = await Effect.runPromise(
      service.syncStripeWebhookEventEffect({
        payload: '{"id":"evt_test_webhook"}',
        signature: "stripe-signature",
      })
    )
    const status = await Effect.runPromise(
      service.getBillingStatusEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["read"], resource: "billing_status" },
        ]),
        organizationId: "org_123",
      })
    )
    const completedCheckout = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: checkout.id,
        organizationId: "org_123",
      })
    )

    expect(sync).toEqual({
      eventId: "evt_test_webhook",
      eventType: "checkout.session.completed",
      handled: true,
      received: true,
    })
    expect(completedCheckout?.status).toBe("completed")
    expect(completedCheckout?.providerCheckoutSessionId).toBe("cs_test_webhook")
    expect(status.access).toEqual({
      active: true,
      reason: "active_subscription",
    })
    expect(status.subscription).toMatchObject({
      billingCustomerId: customer.id,
      id: "billing_subscription_webhook",
      organizationId: "org_123",
      providerPriceId: "price_test_123",
      providerSubscriptionId: "sub_test_webhook",
      status: "active",
    })
    expect(stripe.retrieveSubscriptionEffect).toHaveBeenCalledWith({
      providerSubscriptionId: "sub_test_webhook",
    })
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.customerCreated,
      paymentsAuditActions.checkoutStarted,
      paymentsAuditActions.subscriptionUpdated,
      paymentsAuditActions.checkoutCompleted,
    ])
    expect(
      audit.events.find((event) => event.action === paymentsAuditActions.subscriptionUpdated)
        ?.context
    ).toEqual({
      idempotencyKey: "evt_test_webhook",
      requestId: "evt_test_webhook",
    })
  })

  it("treats replayed Stripe subscription webhooks as audit-idempotent", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const upsertSubscription = vi.spyOn(repository, "upsertSubscriptionSnapshotEffect")
    const stripe = createStripeBillingProviderStub({
      constructWebhookEventEffect: vi.fn<StripeBillingProvider["constructWebhookEventEffect"]>(() =>
        Effect.succeed({
          eventCreatedAt: new Date("2026-05-22T12:00:00.000Z"),
          eventId: "evt_subscription_replay",
          eventType: "customer.subscription.updated",
          kind: "subscription_updated",
          subscription: createStripeSubscriptionSnapshot({
            providerSubscriptionId: "sub_replayed",
          }),
        })
      ),
    })
    const service = createPaymentsService({
      audit,
      createSubscriptionId: () => "billing_subscription_replayed",
      getRepository: () => repository,
      stripe,
      persistenceMode: "direct",
    })

    const firstSync = await Effect.runPromise(
      service.syncStripeWebhookEventEffect({
        payload: '{"id":"evt_subscription_replay"}',
        signature: "stripe-signature",
      })
    )
    const replayedSync = await Effect.runPromise(
      service.syncStripeWebhookEventEffect({
        payload: '{"id":"evt_subscription_replay"}',
        signature: "stripe-signature",
      })
    )

    expect(firstSync).toEqual({
      eventId: "evt_subscription_replay",
      eventType: "customer.subscription.updated",
      handled: true,
      received: true,
    })
    expect(replayedSync).toEqual(firstSync)
    expect(upsertSubscription).toHaveBeenCalledTimes(1)
    expect(
      audit.events.filter((event) => event.action === paymentsAuditActions.subscriptionUpdated)
    ).toHaveLength(1)
    expect(audit.events.at(-1)?.context).toEqual({
      idempotencyKey: "evt_subscription_replay",
      requestId: "evt_subscription_replay",
    })
  })

  it("ignores older Stripe subscription webhook snapshots", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const upsertSubscription = vi.spyOn(repository, "upsertSubscriptionSnapshotEffect")
    const newerEvent = {
      eventCreatedAt: new Date("2026-05-22T12:05:00.000Z"),
      eventId: "evt_subscription_newer",
      eventType: "customer.subscription.paused",
      kind: "subscription_updated",
      subscription: {
        ...createStripeSubscriptionSnapshot({
          providerSubscriptionId: "sub_ordered",
        }),
        status: "paused",
      },
    } satisfies StripeBillingWebhookEvent
    const olderEvent = {
      eventCreatedAt: new Date("2026-05-22T12:00:00.000Z"),
      eventId: "evt_subscription_older",
      eventType: "customer.subscription.updated",
      kind: "subscription_updated",
      subscription: createStripeSubscriptionSnapshot({
        providerSubscriptionId: "sub_ordered",
      }),
    } satisfies StripeBillingWebhookEvent
    const stripe = createStripeBillingProviderStub({
      constructWebhookEventEffect: vi.fn<StripeBillingProvider["constructWebhookEventEffect"]>(
        (input) => Effect.succeed(input.payload.includes("older") ? olderEvent : newerEvent)
      ),
    })
    const service = createPaymentsService({
      audit,
      createSubscriptionId: () => "billing_subscription_ordered",
      getRepository: () => repository,
      stripe,
      persistenceMode: "direct",
    })

    const firstSync = await Effect.runPromise(
      service.syncStripeWebhookEventEffect({
        payload: '{"id":"evt_subscription_newer"}',
        signature: "stripe-signature",
      })
    )
    const olderSync = await Effect.runPromise(
      service.syncStripeWebhookEventEffect({
        payload: '{"id":"evt_subscription_older"}',
        signature: "stripe-signature",
      })
    )
    const status = await Effect.runPromise(
      service.getBillingStatusEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["read"], resource: "billing_status" },
        ]),
        organizationId: "org_123",
      })
    )

    expect(firstSync).toEqual({
      eventId: "evt_subscription_newer",
      eventType: "customer.subscription.paused",
      handled: true,
      received: true,
    })
    expect(olderSync).toEqual({
      eventId: "evt_subscription_older",
      eventType: "customer.subscription.updated",
      handled: true,
      received: true,
    })
    expect(upsertSubscription).toHaveBeenCalledTimes(1)
    expect(status.access).toEqual({
      active: false,
      reason: "inactive_subscription",
    })
    expect(status.subscription).toMatchObject({
      id: "billing_subscription_ordered",
      metadataJson: {
        stripeWebhookEventCreatedAt: "2026-05-22T12:05:00.000Z",
        stripeWebhookEventId: "evt_subscription_newer",
        stripeWebhookEventType: "customer.subscription.paused",
      },
      providerSubscriptionId: "sub_ordered",
      status: "paused",
    })
    expect(
      audit.events.filter((event) => event.action === paymentsAuditActions.subscriptionUpdated)
    ).toHaveLength(1)
  })

  it("preserves subscription event ordering metadata after delayed checkout webhooks", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const upsertSubscription = vi.spyOn(repository, "upsertSubscriptionSnapshotEffect")
    const checkoutCompletedAt = new Date("2026-05-22T12:00:00.000Z")
    const newerSubscriptionEvent = {
      eventCreatedAt: new Date("2026-05-22T12:10:00.000Z"),
      eventId: "evt_subscription_paused",
      eventType: "customer.subscription.paused",
      kind: "subscription_updated",
      subscription: createStripeSubscriptionSnapshot({
        providerSubscriptionId: "sub_checkout_ordered",
        status: "paused",
      }),
    } satisfies StripeBillingWebhookEvent
    const delayedCheckoutEvent = {
      checkoutSession: {
        billingCheckoutSessionId: "billing_checkout_ordering",
        billingCustomerId: "billing_customer_ordering",
        completedAt: checkoutCompletedAt,
        metadataJson: { source: "delayed_checkout" },
        organizationId: "org_123",
        providerCheckoutSessionId: "cs_checkout_ordering",
        providerCustomerId: "cus_checkout_ordering",
        providerSubscriptionId: "sub_checkout_ordered",
      },
      eventCreatedAt: checkoutCompletedAt,
      eventId: "evt_checkout_delayed",
      eventType: "checkout.session.completed",
      kind: "checkout_session_completed",
    } satisfies StripeBillingWebhookEvent
    const olderSubscriptionEvent = {
      eventCreatedAt: new Date("2026-05-22T12:05:00.000Z"),
      eventId: "evt_subscription_active",
      eventType: "customer.subscription.updated",
      kind: "subscription_updated",
      subscription: createStripeSubscriptionSnapshot({
        providerSubscriptionId: "sub_checkout_ordered",
      }),
    } satisfies StripeBillingWebhookEvent
    const stripe = createStripeBillingProviderStub({
      constructWebhookEventEffect: vi.fn<StripeBillingProvider["constructWebhookEventEffect"]>(
        (input) => {
          if (input.payload.includes("checkout")) {
            return Effect.succeed(delayedCheckoutEvent)
          }

          if (input.payload.includes("older")) {
            return Effect.succeed(olderSubscriptionEvent)
          }

          return Effect.succeed(newerSubscriptionEvent)
        }
      ),
      retrieveSubscriptionEffect: vi.fn<StripeBillingProvider["retrieveSubscriptionEffect"]>(() =>
        Effect.succeed(
          createStripeSubscriptionSnapshot({
            providerSubscriptionId: "sub_checkout_ordered",
            status: "paused",
          })
        )
      ),
    })
    const service = createPaymentsService({
      audit,
      createSubscriptionId: () => "billing_subscription_checkout_ordered",
      getRepository: () => repository,
      stripe,
      persistenceMode: "direct",
    })
    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        id: "billing_customer_ordering",
        organizationId: "org_123",
        providerCustomerId: "cus_checkout_ordering",
      })
    )
    await Effect.runPromise(
      service.createCheckoutSessionRecordEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        id: "billing_checkout_ordering",
        mode: "subscription",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )

    await Effect.runPromise(
      service.syncStripeWebhookEventEffect({
        payload: '{"id":"evt_subscription_paused"}',
        signature: "stripe-signature",
      })
    )
    await Effect.runPromise(
      service.syncStripeWebhookEventEffect({
        payload: '{"id":"evt_checkout_delayed"}',
        signature: "stripe-signature",
      })
    )
    const olderSync = await Effect.runPromise(
      service.syncStripeWebhookEventEffect({
        payload: '{"id":"evt_subscription_active_older"}',
        signature: "stripe-signature",
      })
    )
    const status = await Effect.runPromise(
      service.getBillingStatusEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["read"], resource: "billing_status" },
        ]),
        organizationId: "org_123",
      })
    )

    expect(olderSync).toEqual({
      eventId: "evt_subscription_active",
      eventType: "customer.subscription.updated",
      handled: true,
      received: true,
    })
    expect(upsertSubscription).toHaveBeenCalledTimes(2)
    expect(status.access).toEqual({
      active: false,
      reason: "inactive_subscription",
    })
    expect(status.subscription).toMatchObject({
      metadataJson: {
        stripeWebhookEventCreatedAt: "2026-05-22T12:10:00.000Z",
        stripeWebhookEventId: "evt_subscription_paused",
        stripeWebhookEventType: "customer.subscription.paused",
      },
      providerSubscriptionId: "sub_checkout_ordered",
      status: "paused",
    })
    expect(
      audit.events.filter((event) => event.action === paymentsAuditActions.subscriptionUpdated)
    ).toHaveLength(2)
  })

  it("rejects checkout sessions linked to another organization's customer", async () => {
    const repository = createMemoryPaymentsRepository()
    const service = createPaymentsService({
      audit: createMemoryAuditService(),
      getRepository: () => repository,
      persistenceMode: "direct",
    })
    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        organizationId: "org_a",
        providerCustomerId: "cus_org_a",
      })
    )

    const exit = await Effect.runPromiseExit(
      service.createCheckoutSessionRecordEffect({
        authorization: createPaymentsAuthorization("org_b", [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        mode: "subscription",
        organizationId: "org_b",
        successUrl: "https://example.com/success",
      })
    )

    expect(findFailedError(exit)).toBeInstanceOf(PaymentsLinkMismatchError)
  })

  it("rejects checkout session creation without package action permission before writes", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_denied",
      getRepository: () => repository,
      persistenceMode: "direct",
    })
    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        organizationId: "org_123",
        providerCustomerId: "cus_123",
      })
    )

    audit.events.length = 0

    const exit = await Effect.runPromiseExit(
      service.createCheckoutSessionRecordEffect({
        authorization: createPaymentsAuthorization("org_123", []),
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        mode: "subscription",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )
    const persistedCheckout = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: "billing_checkout_denied",
        organizationId: "org_123",
      })
    )

    expect(findFailedError(exit)).toBeInstanceOf(AccessDeniedError)
    expect(findFailedError(exit)).toMatchObject({
      actionId: "payments.checkout_session.create",
      reasonCode: "api_key_scope_denied",
    })
    expect(persistedCheckout).toBeNull()
    expect(audit.events).toEqual([])
  })

  it("rejects billing status reads without package action permission before repository reads", async () => {
    const repository = createMemoryPaymentsRepository()
    const findCustomer = vi.spyOn(repository, "findBillingCustomerByOrganizationEffect")
    const findSubscription = vi.spyOn(repository, "findBillingSubscriptionByOrganizationEffect")
    const service = createPaymentsService({
      audit: createMemoryAuditService(),
      getRepository: () => repository,
      persistenceMode: "direct",
    })

    const exit = await Effect.runPromiseExit(
      service.getBillingStatusEffect({
        authorization: createPaymentsAuthorization("org_123", []),
        organizationId: "org_123",
      })
    )

    expect(findFailedError(exit)).toBeInstanceOf(AccessDeniedError)
    expect(findFailedError(exit)).toMatchObject({
      actionId: "payments.status.get",
      reasonCode: "api_key_scope_denied",
    })
    expect(findCustomer).not.toHaveBeenCalled()
    expect(findSubscription).not.toHaveBeenCalled()
  })

  it("preserves subscription tenant and omitted cancellation snapshots", async () => {
    const repository = createMemoryPaymentsRepository()
    const service = createPaymentsService({
      audit: createMemoryAuditService(),
      createCustomerId: () => "billing_customer_org_a",
      createSubscriptionId: () => "billing_subscription_org_a",
      getRepository: () => repository,
      persistenceMode: "direct",
    })
    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        organizationId: "org_a",
        providerCustomerId: "cus_org_a",
      })
    )
    const subscription = await Effect.runPromise(
      service.upsertSubscriptionSnapshotEffect({
        billingCustomerId: customer.id,
        cancelAtPeriodEnd: true,
        organizationId: "org_a",
        providerSubscriptionId: "sub_shared",
        status: "active",
      })
    )

    const partialUpdate = await Effect.runPromise(
      service.upsertSubscriptionSnapshotEffect({
        organizationId: "org_a",
        providerSubscriptionId: "sub_shared",
        status: "past_due",
      })
    )
    const crossOrgExit = await Effect.runPromiseExit(
      service.upsertSubscriptionSnapshotEffect({
        organizationId: "org_b",
        providerSubscriptionId: "sub_shared",
        status: "active",
      })
    )

    expect(partialUpdate.id).toBe(subscription.id)
    expect(partialUpdate.cancelAtPeriodEnd).toBe(true)
    expect(partialUpdate.billingCustomerId).toBe(customer.id)
    expect(findFailedError(crossOrgExit)).toBeInstanceOf(PaymentsLinkMismatchError)
  })

  it("does not duplicate audit events for replayed checkout completion", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const service = createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_test",
      createCustomerId: () => "billing_customer_test",
      getRepository: () => repository,
      persistenceMode: "direct",
    })
    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        organizationId: "org_123",
        providerCustomerId: "cus_123",
      })
    )
    const checkout = await Effect.runPromise(
      service.createCheckoutSessionRecordEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        mode: "subscription",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )

    await Effect.runPromise(
      service.markCheckoutSessionCompletedEffect({
        checkoutSessionId: checkout.id,
        organizationId: "org_123",
      })
    )
    const replay = await Effect.runPromise(
      service.markCheckoutSessionCompletedEffect({
        checkoutSessionId: checkout.id,
        organizationId: "org_123",
      })
    )

    expect(replay.status).toBe("completed")
    expect(audit.events.map((event) => event.action)).toEqual([
      paymentsAuditActions.customerCreated,
      paymentsAuditActions.checkoutStarted,
      paymentsAuditActions.checkoutCompleted,
    ])
  })

  it("rejects completing non-pending checkout sessions", async () => {
    const repository = createMemoryPaymentsRepository()
    const service = createPaymentsService({
      audit: createMemoryAuditService(),
      createCheckoutSessionId: () => "billing_checkout_test",
      createCustomerId: () => "billing_customer_test",
      getRepository: () => repository,
      persistenceMode: "direct",
    })
    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        organizationId: "org_123",
        providerCustomerId: "cus_123",
      })
    )
    const checkout = await Effect.runPromise(
      repository.createCheckoutSessionRecordEffect({
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        id: "billing_checkout_failed",
        mode: "subscription",
        organizationId: "org_123",
        provider: "stripe",
        status: "failed",
        successUrl: "https://example.com/success",
      })
    )

    const exit = await Effect.runPromiseExit(
      service.markCheckoutSessionCompletedEffect({
        checkoutSessionId: checkout.id,
        organizationId: "org_123",
      })
    )

    expect(findFailedError(exit)).toBeInstanceOf(PaymentsStateError)
  })

  it("reads billing status without recording audit events", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const service = createPaymentsService({
      audit,
      createCustomerId: () => "billing_customer_test",
      createSubscriptionId: () => "billing_subscription_test",
      getRepository: () => repository,
      persistenceMode: "direct",
    })

    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        organizationId: "org_123",
        providerCustomerId: "cus_123",
      })
    )
    const subscription = await Effect.runPromise(
      service.upsertSubscriptionSnapshotEffect({
        billingCustomerId: customer.id,
        organizationId: "org_123",
        providerSubscriptionId: "sub_123",
        status: "active",
      })
    )

    audit.events.length = 0

    const status = await Effect.runPromise(
      service.getBillingStatusEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["read"], resource: "billing_status" },
        ]),
        organizationId: "org_123",
      })
    )

    expect(status.customer?.id).toBe(customer.id)
    expect(status.subscription?.id).toBe(subscription.id)
    expect(status.access).toEqual({
      active: true,
      reason: "active_subscription",
    })
    expect(audit.events).toEqual([])
  })

  it("fails loudly when required audit writes fail", async () => {
    const repository = createMemoryPaymentsRepository()
    const service = createPaymentsService({
      audit: createFailingAuditService(),
      createCustomerId: () => "billing_customer_test",
      getRepository: () => repository,
      persistenceMode: "direct",
    })

    const exit = await Effect.runPromiseExit(
      service.createBillingCustomerRecordEffect({
        organizationId: "org_123",
        providerCustomerId: "cus_123",
      })
    )

    expect(findFailedError(exit)).toBeInstanceOf(PaymentsAuditRecordError)
  })

  it("fails with typed errors for invalid input and missing checkout sessions", async () => {
    const repository = createMemoryPaymentsRepository()
    const service = createPaymentsService({
      getRepository: () => repository,
      persistenceMode: "direct",
    })
    const invalidUrlExit = await Effect.runPromiseExit(
      service.createCheckoutSessionRecordEffect({
        authorization: createPaymentsAuthorization("org_123", [
          { permissions: ["create"], resource: "billing_checkout_session" },
        ]),
        billingCustomerId: "billing_customer_1",
        cancelUrl: "not-a-url",
        mode: "subscription",
        organizationId: "org_123",
        successUrl: "https://example.com/success",
      })
    )
    const missingCheckoutExit = await Effect.runPromiseExit(
      service.markCheckoutSessionCompletedEffect({
        checkoutSessionId: "billing_checkout_missing",
        organizationId: "org_123",
      })
    )

    expect(findFailedError(invalidUrlExit)).toBeInstanceOf(PaymentsInputError)
    expect(findFailedError(missingCheckoutExit)).toBeInstanceOf(PaymentsNotFoundError)
  })
})

function createMemoryPaymentsRepository(): PaymentsRepository {
  const customers: BillingCustomerRecord[] = []
  const checkoutSessions: BillingCheckoutSessionRecord[] = []
  const subscriptions: BillingSubscriptionRecord[] = []

  return {
    createBillingCustomerRecordEffect: (input) => {
      const now = new Date()
      const record = {
        createdAt: now,
        email: input.email ?? null,
        id: input.id,
        metadataJson: input.metadataJson ?? null,
        name: input.name ?? null,
        organizationId: input.organizationId,
        provider: input.provider,
        providerCustomerId: input.providerCustomerId,
        status: input.status ?? "active",
        updatedAt: now,
      } satisfies BillingCustomerRecord

      customers.push(record)

      return Effect.succeed(record)
    },
    createCheckoutSessionRecordEffect: (input) => {
      const now = new Date()
      const record = {
        billingCustomerId: input.billingCustomerId,
        cancelUrl: input.cancelUrl,
        completedAt: null,
        createdAt: now,
        errorSummary: null,
        expiresAt: input.expiresAt ?? null,
        id: input.id,
        idempotencyKey: input.idempotencyKey ?? null,
        metadataJson: input.metadataJson ?? null,
        mode: input.mode,
        organizationId: input.organizationId,
        pendingHostedClaimAuthoritative: true,
        provider: input.provider,
        providerAttemptStartedAt: null,
        providerCheckoutSessionId: input.providerCheckoutSessionId ?? null,
        status: input.status ?? "pending",
        successUrl: input.successUrl,
        updatedAt: now,
      } satisfies BillingCheckoutSessionRecord

      checkoutSessions.push(record)

      return Effect.succeed(record)
    },
    claimPendingCheckoutSessionRecordEffect: (input) => {
      const existing = checkoutSessions.find(
        (checkoutSession) =>
          checkoutSession.organizationId === input.organizationId &&
          checkoutSession.provider === input.provider &&
          checkoutSession.status === "pending" &&
          checkoutSession.pendingHostedClaimAuthoritative &&
          checkoutSession.metadataJson?.checkoutUrlRequested === true
      )

      if (existing) {
        return Effect.succeed({
          checkoutSession: existing,
          created: false,
        })
      }

      const now = new Date()
      const checkoutSession = {
        billingCustomerId: input.billingCustomerId,
        cancelUrl: input.cancelUrl,
        completedAt: null,
        createdAt: now,
        errorSummary: null,
        expiresAt: input.expiresAt ?? null,
        id: input.id,
        idempotencyKey: input.idempotencyKey ?? null,
        metadataJson: input.metadataJson ?? null,
        mode: input.mode,
        organizationId: input.organizationId,
        pendingHostedClaimAuthoritative: true,
        provider: input.provider,
        providerAttemptStartedAt: null,
        providerCheckoutSessionId: input.providerCheckoutSessionId ?? null,
        status: input.status ?? "pending",
        successUrl: input.successUrl,
        updatedAt: now,
      } satisfies BillingCheckoutSessionRecord

      checkoutSessions.push(checkoutSession)

      return Effect.succeed({
        checkoutSession,
        created: true,
      })
    },
    claimCheckoutSessionProviderAttemptEffect: (input) => {
      const index = checkoutSessions.findIndex(
        (checkoutSession) =>
          checkoutSession.id === input.checkoutSessionId &&
          checkoutSession.organizationId === input.organizationId &&
          checkoutSession.status === "pending" &&
          !checkoutSession.providerCheckoutSessionId &&
          (!checkoutSession.providerAttemptStartedAt ||
            checkoutSession.providerAttemptStartedAt < input.retryBefore)
      )
      const existing = checkoutSessions[index]

      if (!existing) {
        return Effect.succeed(null)
      }

      const updated = {
        ...existing,
        errorSummary: null,
        providerAttemptStartedAt: input.attemptedAt,
        updatedAt: new Date(),
      } satisfies BillingCheckoutSessionRecord

      checkoutSessions[index] = updated

      return Effect.succeed(updated)
    },
    attachCheckoutSessionProviderEffect: (input) => {
      const index = checkoutSessions.findIndex(
        (checkoutSession) =>
          checkoutSession.id === input.checkoutSessionId &&
          checkoutSession.organizationId === input.organizationId &&
          checkoutSession.status === "pending"
      )
      const existing = checkoutSessions[index]

      if (!existing) {
        return Effect.succeed(null)
      }

      const updated = {
        ...existing,
        errorSummary: null,
        expiresAt: input.expiresAt !== undefined ? input.expiresAt : existing.expiresAt,
        providerAttemptStartedAt: null,
        providerCheckoutSessionId: input.providerCheckoutSessionId,
        updatedAt: new Date(),
      } satisfies BillingCheckoutSessionRecord

      checkoutSessions[index] = updated

      return Effect.succeed(updated)
    },
    findBillingCustomerByIdEffect: (input) =>
      Effect.succeed(customers.find((customer) => customer.id === input.billingCustomerId) ?? null),
    findBillingCustomerByOrganizationEffect: (input) =>
      Effect.succeed(
        customers.find(
          (customer) =>
            customer.organizationId === input.organizationId &&
            customer.provider === input.provider &&
            customer.status === (input.status ?? "active")
        ) ?? null
      ),
    findBillingCustomerByProviderEffect: (input) =>
      Effect.succeed(
        customers.find(
          (customer) =>
            customer.provider === input.provider &&
            customer.providerCustomerId === input.providerCustomerId &&
            customer.status === (input.status ?? "active")
        ) ?? null
      ),
    findBillingSubscriptionByOrganizationEffect: (input) =>
      Effect.succeed(
        subscriptions
          .filter(
            (subscription) =>
              subscription.organizationId === input.organizationId &&
              subscription.provider === input.provider
          )
          .at(-1) ?? null
      ),
    findBillingSubscriptionByProviderEffect: (input) =>
      Effect.succeed(
        subscriptions.find(
          (subscription) =>
            subscription.provider === input.provider &&
            subscription.providerSubscriptionId === input.providerSubscriptionId
        ) ?? null
      ),
    findCheckoutSessionByIdEffect: (input) =>
      Effect.succeed(
        checkoutSessions.find(
          (checkoutSession) =>
            checkoutSession.id === input.checkoutSessionId &&
            checkoutSession.organizationId === input.organizationId
        ) ?? null
      ),
    findPendingCheckoutSessionByOrganizationEffect: (input) =>
      Effect.succeed(
        checkoutSessions
          .filter(
            (checkoutSession) =>
              checkoutSession.organizationId === input.organizationId &&
              checkoutSession.provider === input.provider &&
              checkoutSession.status === "pending"
          )
          .at(-1) ?? null
      ),
    markCheckoutSessionCompletedEffect: (input) => {
      const index = checkoutSessions.findIndex(
        (checkoutSession) =>
          checkoutSession.id === input.checkoutSessionId &&
          checkoutSession.organizationId === input.organizationId &&
          checkoutSession.status === "pending"
      )
      const existing = checkoutSessions[index]

      if (!existing) {
        return Effect.succeed(null)
      }

      const updated = {
        ...existing,
        completedAt: input.completedAt,
        errorSummary: null,
        metadataJson: input.metadataJson ?? existing.metadataJson,
        providerAttemptStartedAt: null,
        providerCheckoutSessionId:
          input.providerCheckoutSessionId ?? existing.providerCheckoutSessionId,
        status: "completed",
        updatedAt: input.completedAt,
      } satisfies BillingCheckoutSessionRecord

      checkoutSessions[index] = updated

      return Effect.succeed(updated)
    },
    releaseCheckoutSessionProviderAttemptEffect: (input) => {
      const index = checkoutSessions.findIndex(
        (checkoutSession) =>
          checkoutSession.id === input.checkoutSessionId &&
          checkoutSession.organizationId === input.organizationId &&
          checkoutSession.status === "pending" &&
          checkoutSession.providerAttemptStartedAt?.getTime() === input.attemptedAt.getTime() &&
          !checkoutSession.providerCheckoutSessionId
      )
      const existing = checkoutSessions[index]

      if (!existing) {
        return Effect.succeed(null)
      }

      const updated = {
        ...existing,
        errorSummary: input.errorSummary,
        providerAttemptStartedAt: null,
        updatedAt: new Date(),
      } satisfies BillingCheckoutSessionRecord

      checkoutSessions[index] = updated

      return Effect.succeed(updated)
    },
    upsertSubscriptionSnapshotEffect: (input) => {
      const now = new Date()
      const index = subscriptions.findIndex(
        (subscription) =>
          subscription.provider === input.provider &&
          subscription.providerSubscriptionId === input.providerSubscriptionId
      )
      const existing = subscriptions[index]
      const record = {
        billingCustomerId:
          input.billingCustomerId !== undefined
            ? input.billingCustomerId
            : (existing?.billingCustomerId ?? null),
        cancelAtPeriodEnd:
          input.cancelAtPeriodEnd !== undefined
            ? input.cancelAtPeriodEnd
            : (existing?.cancelAtPeriodEnd ?? false),
        canceledAt:
          input.canceledAt !== undefined ? input.canceledAt : (existing?.canceledAt ?? null),
        createdAt: existing?.createdAt ?? now,
        currentPeriodEnd:
          input.currentPeriodEnd !== undefined
            ? input.currentPeriodEnd
            : (existing?.currentPeriodEnd ?? null),
        currentPeriodStart:
          input.currentPeriodStart !== undefined
            ? input.currentPeriodStart
            : (existing?.currentPeriodStart ?? null),
        id: existing?.id ?? input.id,
        metadataJson:
          input.metadataJson !== undefined ? input.metadataJson : (existing?.metadataJson ?? null),
        organizationId: existing?.organizationId ?? input.organizationId,
        provider: input.provider,
        providerPriceId:
          input.providerPriceId !== undefined
            ? input.providerPriceId
            : (existing?.providerPriceId ?? null),
        providerSubscriptionId: input.providerSubscriptionId,
        status: input.status,
        trialEnd: input.trialEnd !== undefined ? input.trialEnd : (existing?.trialEnd ?? null),
        trialStart:
          input.trialStart !== undefined ? input.trialStart : (existing?.trialStart ?? null),
        updatedAt: now,
      } satisfies BillingSubscriptionRecord

      if (existing) {
        subscriptions[index] = record
      } else {
        subscriptions.push(record)
      }

      return Effect.succeed(record)
    },
  }
}

function createMemoryAuditService(): AuditService & {
  readonly events: RecordAuditEventInput[]
} {
  const events: RecordAuditEventInput[] = []
  const records: AuditEventRecord[] = []

  return {
    events,
    checkHealthEffect: () =>
      Effect.succeed({
        ok: true,
        packageName: "@repo/audit",
      }),
    getResourceTimelineEffect: (input) =>
      Effect.succeed(
        records
          .filter((record) =>
            matchesAuditEventListInput(record, {
              limit: input.limit,
              organizationId: input.organizationId,
              resource: input.resource,
            })
          )
          .sort(sortAuditEventsDescending)
          .slice(0, input.limit ?? 100)
      ),
    listAuditEventsEffect: (input) =>
      Effect.succeed(
        records
          .filter((record) => matchesAuditEventListInput(record, input))
          .sort(sortAuditEventsDescending)
          .slice(0, input.limit ?? 100)
      ),
    recordAuditEventEffect: (input) => {
      events.push(input)
      const record = {
        action: input.action,
        actorId: input.actor.id ?? null,
        actorType: input.actor.type,
        correlationId: input.context?.correlationId ?? null,
        createdAt: new Date("2026-05-22T00:00:00.000Z"),
        id: `audit_${events.length}`,
        idempotencyKey: input.context?.idempotencyKey ?? null,
        message: input.message ?? null,
        metadataJson: input.metadata ?? null,
        occurredAt: input.occurredAt ?? new Date("2026-05-22T00:00:00.000Z"),
        organizationId: input.organizationId,
        outcome: input.outcome,
        requestId: input.context?.requestId ?? null,
        resourceId: input.resource.id,
        resourceType: input.resource.type,
        targetId: input.target?.id ?? null,
        targetType: input.target?.type ?? null,
        workflowRunId: input.context?.workflowRunId ?? null,
      } satisfies AuditEventRecord

      records.push(record)

      return Effect.succeed(record)
    },
  }
}

function matchesAuditEventListInput(
  record: AuditEventRecord,
  input: ListAuditEventsInput
): boolean {
  if (record.organizationId !== input.organizationId) {
    return false
  }

  if (input.action && record.action !== input.action) {
    return false
  }

  if (input.idempotencyKey && record.idempotencyKey !== input.idempotencyKey) {
    return false
  }

  if (input.resource) {
    return record.resourceType === input.resource.type && record.resourceId === input.resource.id
  }

  return true
}

function sortAuditEventsDescending(left: AuditEventRecord, right: AuditEventRecord): number {
  const occurredAtDifference = right.occurredAt.getTime() - left.occurredAt.getTime()

  if (occurredAtDifference !== 0) {
    return occurredAtDifference
  }

  return right.createdAt.getTime() - left.createdAt.getTime()
}

function createFailingAuditService(): AuditService {
  return {
    checkHealthEffect: () =>
      Effect.succeed({
        ok: true,
        packageName: "@repo/audit",
      }),
    getResourceTimelineEffect: () => Effect.succeed([]),
    listAuditEventsEffect: () => Effect.succeed([]),
    recordAuditEventEffect: () =>
      Effect.fail(
        new AuditRepositoryError({
          cause: new Error("audit unavailable"),
          operation: "recordAuditEvent",
        })
      ),
  }
}

function findFailedError(exit: Exit.Exit<unknown, unknown>): unknown {
  if (Exit.isSuccess(exit)) {
    return undefined
  }

  return exit.cause.reasons.find(Cause.isFailReason)?.error
}

function createPaymentsAuthorization(
  organizationId: string,
  permissionGrants: readonly AccessPermissionGrant[]
): PaymentsAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: "key_payments_test",
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants,
  }
}

function createStripeBillingProviderStub(
  overrides: Partial<StripeBillingProvider> = {}
): StripeBillingProvider {
  return {
    constructWebhookEventEffect:
      overrides.constructWebhookEventEffect ??
      vi.fn<StripeBillingProvider["constructWebhookEventEffect"]>(() =>
        Effect.succeed({
          eventCreatedAt: new Date("2026-05-22T12:00:00.000Z"),
          eventId: "evt_test_unhandled",
          eventType: "invoice.created",
          kind: "unhandled",
        } satisfies StripeBillingWebhookEvent)
      ),
    createCheckoutSessionEffect:
      overrides.createCheckoutSessionEffect ??
      vi.fn<StripeBillingProvider["createCheckoutSessionEffect"]>(() =>
        Effect.succeed({
          expiresAt: new Date("2026-05-22T12:30:00.000Z"),
          providerCheckoutSessionId: "cs_test_123",
          providerSubscriptionId: null,
          url: "https://checkout.stripe.com/cs_test_123",
        })
      ),
    createCustomerEffect:
      overrides.createCustomerEffect ??
      vi.fn<StripeBillingProvider["createCustomerEffect"]>(() =>
        Effect.succeed({
          providerCustomerId: "cus_test_123",
        })
      ),
    getFixedMonthlyPriceId:
      overrides.getFixedMonthlyPriceId ??
      vi.fn<StripeBillingProvider["getFixedMonthlyPriceId"]>(() => "price_test_fixed_monthly"),
    retrieveSubscriptionEffect:
      overrides.retrieveSubscriptionEffect ??
      vi.fn<StripeBillingProvider["retrieveSubscriptionEffect"]>((input) =>
        Effect.succeed(
          createStripeSubscriptionSnapshot({
            providerSubscriptionId: input.providerSubscriptionId,
          })
        )
      ),
  }
}

function createStripeSubscriptionSnapshot(input: {
  readonly providerSubscriptionId: string
  readonly billingCustomerId?: StripeSubscriptionSnapshot["billingCustomerId"]
  readonly cancelAtPeriodEnd?: StripeSubscriptionSnapshot["cancelAtPeriodEnd"]
  readonly canceledAt?: StripeSubscriptionSnapshot["canceledAt"]
  readonly currentPeriodEnd?: StripeSubscriptionSnapshot["currentPeriodEnd"]
  readonly currentPeriodStart?: StripeSubscriptionSnapshot["currentPeriodStart"]
  readonly metadataJson?: StripeSubscriptionSnapshot["metadataJson"]
  readonly organizationId?: StripeSubscriptionSnapshot["organizationId"]
  readonly providerCustomerId?: StripeSubscriptionSnapshot["providerCustomerId"]
  readonly providerPriceId?: StripeSubscriptionSnapshot["providerPriceId"]
  readonly status?: StripeSubscriptionSnapshot["status"]
  readonly trialEnd?: StripeSubscriptionSnapshot["trialEnd"]
  readonly trialStart?: StripeSubscriptionSnapshot["trialStart"]
}): StripeSubscriptionSnapshot {
  return {
    billingCustomerId: input.billingCustomerId ?? null,
    cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? false,
    canceledAt: input.canceledAt ?? null,
    currentPeriodEnd: input.currentPeriodEnd ?? new Date("2026-07-01T00:00:00.000Z"),
    currentPeriodStart: input.currentPeriodStart ?? new Date("2026-06-01T00:00:00.000Z"),
    metadataJson: input.metadataJson ?? null,
    organizationId: input.organizationId ?? "org_123",
    providerCustomerId: input.providerCustomerId ?? null,
    providerPriceId: input.providerPriceId ?? "price_test_123",
    providerSubscriptionId: input.providerSubscriptionId,
    status: input.status ?? "active",
    trialEnd: input.trialEnd ?? null,
    trialStart: input.trialStart ?? null,
  }
}
