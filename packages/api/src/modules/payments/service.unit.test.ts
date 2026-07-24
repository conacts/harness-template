import type { ApiActorContext, UserActorContext } from "@repo/auth"
import type {
  BillingCheckoutSessionRecord,
  BillingCustomerRecord,
  BillingSubscriptionRecord,
  PaymentsService,
} from "@repo/payments"
import { Cause, Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { PaymentsOrganizationForbiddenError } from "./errors.js"
import { createPaymentsApiService } from "./service.js"

const actor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    billing_checkout_session: ["create"],
    billing_status: ["read"],
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

const sessionActor = {
  actorType: "user",
  membership: { id: "membership_123", role: "member" },
  organizationId: "org_123",
  permissions: { organization: ["read"] },
  userId: "user_123",
} satisfies UserActorContext

describe("PaymentsApiService", () => {
  it("creates checkout-session records with API actor audit context", async () => {
    const payments = createPaymentsServiceStub()
    const service = createPaymentsApiService({ payments })

    const response = await Effect.runPromise(
      service.createCheckoutSessionEffect(actor, {
        cancelUrl: "https://app.example.com/billing/cancel",
        customerEmail: "billing@example.com",
        customerName: "Example Inc.",
        organizationId: "org_123",
        successUrl: "https://app.example.com/billing/success",
      })
    )

    expect(response.id).toBe("billing_checkout_123")
    expect(response.checkoutUrl).toBe("https://checkout.stripe.com/cs_test_123")
    expect(payments.createHostedCheckoutSessionEffect).toHaveBeenCalledWith({
      actor: {
        id: "key_123",
        type: "api_key",
      },
      authorization: {
        actor: {
          apiKeyId: "key_123",
          configId: "org_test",
          environment: "test",
          organizationId: "org_123",
          type: "api_key",
        },
        permissionGrants: [
          {
            permissions: ["create"],
            resource: "billing_checkout_session",
          },
          {
            permissions: ["read"],
            resource: "billing_status",
          },
          {
            permissions: ["read", "write"],
            resource: "organization",
          },
        ],
      },
      cancelUrl: "https://app.example.com/billing/cancel",
      customerEmail: "billing@example.com",
      customerName: "Example Inc.",
      organizationId: "org_123",
      successUrl: "https://app.example.com/billing/success",
    })
  })

  it("gets billing status for the actor organization", async () => {
    const payments = createPaymentsServiceStub()
    const service = createPaymentsApiService({ payments })

    const response = await Effect.runPromise(
      service.getBillingStatusEffect(actor, {
        organizationId: "org_123",
      })
    )

    expect(response.customer?.id).toBe("billing_customer_123")
    expect(response.subscription?.id).toBe("billing_subscription_123")
    expect(payments.getBillingStatusEffect).toHaveBeenCalledWith({
      authorization: {
        actor: {
          apiKeyId: "key_123",
          configId: "org_test",
          environment: "test",
          organizationId: "org_123",
          type: "api_key",
        },
        permissionGrants: [
          {
            permissions: ["create"],
            resource: "billing_checkout_session",
          },
          {
            permissions: ["read"],
            resource: "billing_status",
          },
          {
            permissions: ["read", "write"],
            resource: "organization",
          },
        ],
      },
      organizationId: "org_123",
    })
  })

  it("limits browser-session billing reads to the active organization", async () => {
    const payments = createPaymentsServiceStub()
    const service = createPaymentsApiService({ payments })

    await Effect.runPromise(
      service.getBillingStatusEffect(sessionActor, { organizationId: "org_123" })
    )

    expect(payments.getBillingStatusEffect).toHaveBeenCalledWith({
      authorization: {
        actor: {
          organizationId: "org_123",
          type: "user",
          userId: "user_123",
        },
        permissionGrants: [
          { permissions: ["read"], resource: "organization" },
          { permissions: ["read"], resource: "billing_status" },
        ],
      },
      organizationId: "org_123",
    })
  })

  it("rejects requests for a different organization", async () => {
    const payments = createPaymentsServiceStub()
    const service = createPaymentsApiService({ payments })
    const exit = await Effect.runPromiseExit(
      service.getBillingStatusEffect(actor, {
        organizationId: "org_other",
      })
    )

    expect(exit._tag).toBe("Failure")
    expect(payments.getBillingStatusEffect).not.toHaveBeenCalled()
    const error =
      exit._tag === "Failure" ? exit.cause.reasons.find(Cause.isFailReason)?.error : undefined

    expect(error).toBeInstanceOf(PaymentsOrganizationForbiddenError)
  })

  it("passes limited API-key permissions to the payments service", async () => {
    const payments = createPaymentsServiceStub()
    const service = createPaymentsApiService({ payments })
    await Effect.runPromise(
      service.createCheckoutSessionEffect(
        {
          ...actor,
          permissions: {
            organization: ["read", "write"],
          },
        },
        {
          cancelUrl: "https://app.example.com/billing/cancel",
          organizationId: "org_123",
          successUrl: "https://app.example.com/billing/success",
        }
      )
    )

    expect(payments.createHostedCheckoutSessionEffect).toHaveBeenCalledWith(
      expect.objectContaining({
        authorization: {
          actor: {
            apiKeyId: "key_123",
            configId: "org_test",
            environment: "test",
            organizationId: "org_123",
            type: "api_key",
          },
          permissionGrants: [
            {
              permissions: ["read", "write"],
              resource: "organization",
            },
          ],
        },
      })
    )
  })

  it("syncs Stripe webhooks through the payments service", async () => {
    const payments = createPaymentsServiceStub()
    const service = createPaymentsApiService({ payments })

    const response = await Effect.runPromise(
      service.syncStripeWebhookEffect({
        payload: '{"id":"evt_123"}',
        signature: "stripe-signature",
      })
    )

    expect(response).toEqual({
      eventId: "evt_123",
      eventType: "checkout.session.completed",
      handled: true,
      received: true,
    })
    expect(payments.syncStripeWebhookEventEffect).toHaveBeenCalledWith({
      payload: '{"id":"evt_123"}',
      signature: "stripe-signature",
    })
  })

  it("passes limited billing status permissions to the payments service", async () => {
    const payments = createPaymentsServiceStub()
    const service = createPaymentsApiService({ payments })
    await Effect.runPromise(
      service.getBillingStatusEffect(
        {
          ...actor,
          permissions: {
            organization: ["read", "write"],
          },
        },
        {
          organizationId: "org_123",
        }
      )
    )

    expect(payments.getBillingStatusEffect).toHaveBeenCalledWith({
      authorization: {
        actor: {
          apiKeyId: "key_123",
          configId: "org_test",
          environment: "test",
          organizationId: "org_123",
          type: "api_key",
        },
        permissionGrants: [
          {
            permissions: ["read", "write"],
            resource: "organization",
          },
        ],
      },
      organizationId: "org_123",
    })
  })
})

function createPaymentsServiceStub(): PaymentsService {
  return {
    checkHealthEffect: vi.fn<PaymentsService["checkHealthEffect"]>(() =>
      Effect.succeed({
        ok: true,
        packageName: "@repo/payments",
      })
    ),
    createBillingCustomerRecordEffect: vi.fn<PaymentsService["createBillingCustomerRecordEffect"]>(
      () => Effect.succeed(billingCustomerRecord)
    ),
    createCheckoutSessionRecordEffect: vi.fn<PaymentsService["createCheckoutSessionRecordEffect"]>(
      () => Effect.succeed(billingCheckoutSessionRecord)
    ),
    findBillingCustomerByOrganizationEffect: vi.fn<
      PaymentsService["findBillingCustomerByOrganizationEffect"]
    >(() => Effect.succeed(billingCustomerRecord)),
    getBillingStatusEffect: vi.fn<PaymentsService["getBillingStatusEffect"]>(() =>
      Effect.succeed({
        access: {
          active: true,
          reason: "active_subscription",
        },
        customer: billingCustomerRecord,
        subscription: billingSubscriptionRecord,
      })
    ),
    createHostedCheckoutSessionEffect: vi.fn<PaymentsService["createHostedCheckoutSessionEffect"]>(
      () =>
        Effect.succeed({
          checkoutSession: billingCheckoutSessionRecord,
          provider: {
            expiresAt: null,
            providerCheckoutSessionId: "cs_test_123",
            providerSubscriptionId: null,
            url: "https://checkout.stripe.com/cs_test_123",
          },
        })
    ),
    markCheckoutSessionCompletedEffect: vi.fn<
      PaymentsService["markCheckoutSessionCompletedEffect"]
    >(() => Effect.succeed(billingCheckoutSessionRecord)),
    syncStripeWebhookEventEffect: vi.fn<PaymentsService["syncStripeWebhookEventEffect"]>(() =>
      Effect.succeed({
        eventId: "evt_123",
        eventType: "checkout.session.completed",
        handled: true,
        received: true,
      })
    ),
    upsertSubscriptionSnapshotEffect: vi.fn<PaymentsService["upsertSubscriptionSnapshotEffect"]>(
      () => Effect.succeed(billingSubscriptionRecord)
    ),
  }
}

const recordDate = new Date("2026-05-22T00:00:00.000Z")

const billingCustomerRecord = {
  createdAt: recordDate,
  email: "billing@example.com",
  id: "billing_customer_123",
  metadataJson: null,
  name: "Example Inc.",
  organizationId: "org_123",
  provider: "stripe",
  providerCustomerId: "cus_123",
  status: "active",
  updatedAt: recordDate,
} satisfies BillingCustomerRecord

const billingCheckoutSessionRecord = {
  billingCustomerId: "billing_customer_123",
  cancelUrl: "https://app.example.com/billing/cancel",
  completedAt: null,
  createdAt: recordDate,
  errorSummary: null,
  expiresAt: null,
  id: "billing_checkout_123",
  idempotencyKey: "harness:billing.checkout_session.create:org_123:billing_checkout_123",
  metadataJson: null,
  mode: "subscription",
  organizationId: "org_123",
  pendingHostedClaimAuthoritative: true,
  provider: "stripe",
  providerAttemptStartedAt: null,
  providerCheckoutSessionId: null,
  status: "pending",
  successUrl: "https://app.example.com/billing/success",
  updatedAt: recordDate,
} satisfies BillingCheckoutSessionRecord

const billingSubscriptionRecord = {
  billingCustomerId: "billing_customer_123",
  cancelAtPeriodEnd: false,
  canceledAt: null,
  createdAt: recordDate,
  currentPeriodEnd: new Date("2026-07-01T00:00:00.000Z"),
  currentPeriodStart: new Date("2026-06-01T00:00:00.000Z"),
  id: "billing_subscription_123",
  metadataJson: null,
  organizationId: "org_123",
  provider: "stripe",
  providerPriceId: "price_123",
  providerSubscriptionId: "sub_123",
  status: "active",
  trialEnd: null,
  trialStart: null,
  updatedAt: recordDate,
} satisfies BillingSubscriptionRecord
