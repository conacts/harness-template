import { AuditRepositoryError, type AuditService, type RecordAuditEventInput } from "@repo/audit"
import { AccessDeniedError, type AccessPermissionGrant } from "@repo/access"
import { Cause, Effect, Exit } from "effect"
import { describe, expect, it, vi } from "vitest"

import {
  PaymentsAuditRecordError,
  PaymentsInputError,
  PaymentsLinkMismatchError,
  PaymentsNotFoundError,
  PaymentsStateError,
} from "./errors.js"
import { paymentsAuditActions } from "./audit/index.js"
import { createPaymentsService, type PaymentsAccessAuthorizationInput } from "./service.js"
import type {
  BillingCheckoutSessionRecord,
  BillingCustomerRecord,
  BillingSubscriptionRecord,
  PaymentsRepository,
} from "./repository.js"

describe("PaymentsService", () => {
  it("creates and finds active billing customers", async () => {
    const repository = createMemoryPaymentsRepository()
    const audit = createMemoryAuditService()
    const service = createPaymentsService({
      audit,
      createCustomerId: () => "billing_customer_test",
      getRepository: () => repository,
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

  it("rejects checkout sessions linked to another organization's customer", async () => {
    const repository = createMemoryPaymentsRepository()
    const service = createPaymentsService({
      audit: createMemoryAuditService(),
      getRepository: () => repository,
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
    expect(audit.events).toEqual([])
  })

  it("fails loudly when required audit writes fail", async () => {
    const repository = createMemoryPaymentsRepository()
    const service = createPaymentsService({
      audit: createFailingAuditService(),
      createCustomerId: () => "billing_customer_test",
      getRepository: () => repository,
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
        provider: input.provider,
        providerCheckoutSessionId: input.providerCheckoutSessionId ?? null,
        status: input.status ?? "pending",
        successUrl: input.successUrl,
        updatedAt: now,
      } satisfies BillingCheckoutSessionRecord

      checkoutSessions.push(record)

      return Effect.succeed(record)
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
        providerCheckoutSessionId:
          input.providerCheckoutSessionId ?? existing.providerCheckoutSessionId,
        status: "completed",
        updatedAt: input.completedAt,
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

  return {
    events,
    checkHealthEffect: () =>
      Effect.succeed({
        ok: true,
        packageName: "@repo/audit",
      }),
    getResourceTimelineEffect: () => Effect.succeed([]),
    listAuditEventsEffect: () => Effect.succeed([]),
    recordAuditEventEffect: (input) => {
      events.push(input)

      return Effect.succeed({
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
        updatedAt: new Date("2026-05-22T00:00:00.000Z"),
        workflowRunId: input.context?.workflowRunId ?? null,
      })
    },
  }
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
