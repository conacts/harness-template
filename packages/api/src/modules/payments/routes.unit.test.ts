import { OpenAPIHono } from "@hono/zod-openapi"
import { AccessDeniedError } from "@repo/access"
import type { ApiActorContext, UserActorContext } from "@repo/auth"
import {
  PaymentsProviderError,
  PaymentsStateError,
  PaymentsWebhookVerificationError,
} from "@repo/payments"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"
import { ApiError } from "../../errors.js"

import { PaymentsOrganizationForbiddenError } from "./errors.js"
import { createPaymentRoutes, createPaymentWebhookRoutes } from "./routes.js"
import type {
  BillingCheckoutSessionResponse,
  BillingStatusResponse,
  CreateBillingCheckoutSessionRequest,
} from "./schemas.js"
import type { PaymentsApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

const validSessionActor = {
  actorType: "user",
  membership: { id: "membership_123", role: "member" },
  organizationId: "org_123",
  permissions: { organization: ["read"] },
  userId: "user_123",
} satisfies UserActorContext

describe("payments routes", () => {
  it("creates billing checkout-session records through the service", async () => {
    const service = createPaymentsServiceStub()
    const app = createTestPaymentsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const request = {
      cancelUrl: "https://app.example.com/billing/cancel",
      customerEmail: "billing@example.com",
      customerName: "Example Inc.",
      organizationId: "org_123",
      successUrl: "https://app.example.com/billing/success",
    } satisfies CreateBillingCheckoutSessionRequest
    const response = await app.request("/checkout-sessions", {
      body: JSON.stringify(request),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(checkoutSessionResponse)
    expect(response.status).toBe(201)
    expect(service.createCheckoutSessionEffect).toHaveBeenCalledWith(validActor, request)
  })

  it("gets billing status through the service", async () => {
    const service = createPaymentsServiceStub()
    const app = createTestPaymentsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/status?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual(billingStatusResponse)
    expect(response.status).toBe(200)
    expect(service.getBillingStatusEffect).toHaveBeenCalledWith(validActor, {
      organizationId: "org_123",
    })
  })

  it("gets active-organization billing status through a browser session", async () => {
    const service = createPaymentsServiceStub()
    const resolveSessionActor = vi.fn<
      Parameters<typeof createPaymentRoutes>[0]["resolveSessionActor"]
    >(async () => validSessionActor)
    const app = createTestPaymentsApp({
      resolveSessionActor,
      service,
      verifyApiKey: async () => validActor,
    })

    const response = await app.request("/status?organizationId=org_123", {
      headers: { cookie: "better-auth.session_token=redacted" },
    })

    expect(response.status).toBe(200)
    expect(service.getBillingStatusEffect).toHaveBeenCalledWith(validSessionActor, {
      organizationId: "org_123",
    })
    expect(resolveSessionActor).toHaveBeenCalledWith({
      cookie: "better-auth.session_token=redacted",
      organizationId: "org_123",
      permissions: { organization: ["read"] },
    })
  })

  it("rejects a browser-session request for another organization before calling payments", async () => {
    const service = createPaymentsServiceStub()
    const resolveSessionActor = vi.fn<
      Parameters<typeof createPaymentRoutes>[0]["resolveSessionActor"]
    >(async ({ organizationId }) => {
      if (organizationId !== validSessionActor.organizationId) {
        throw new ApiError(403, "SESSION_ORGANIZATION_MISMATCH", "Organization mismatch.")
      }

      return validSessionActor
    })
    const app = createTestPaymentsApp({
      resolveSessionActor,
      service,
      verifyApiKey: async () => validActor,
    })

    const response = await app.request("/status?organizationId=org_other", {
      headers: { cookie: "better-auth.session_token=redacted" },
    })

    expect(response.status).toBe(403)
    expect(resolveSessionActor).toHaveBeenCalledWith({
      cookie: "better-auth.session_token=redacted",
      organizationId: "org_other",
      permissions: { organization: ["read"] },
    })
    expect(service.getBillingStatusEffect).not.toHaveBeenCalled()
  })

  it("rejects checkout creation without write permissions", async () => {
    const service = createPaymentsServiceStub()
    const app = createTestPaymentsApp({
      service,
      verifyApiKey: async () => ({
        ...validActor,
        permissions: {
          organization: ["read"],
        },
      }),
    })
    const response = await app.request("/checkout-sessions", {
      body: JSON.stringify({
        cancelUrl: "https://app.example.com/billing/cancel",
        organizationId: "org_123",
        successUrl: "https://app.example.com/billing/success",
      }),
      headers: {
        [apiKeyHeaderName]: "read-only-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_FORBIDDEN",
      error: "API key is missing required permissions.",
    })
    expect(response.status).toBe(403)
    expect(service.createCheckoutSessionEffect).not.toHaveBeenCalled()
  })

  it("maps payments service errors to JSON responses", async () => {
    const service = createPaymentsServiceStub({
      getBillingStatusEffect: vi.fn<PaymentsApiService["getBillingStatusEffect"]>(() =>
        Effect.fail(
          new PaymentsOrganizationForbiddenError({
            actorOrganizationId: "org_other",
            organizationId: "org_123",
          })
        )
      ),
    })
    const app = createTestPaymentsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/status?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "PAYMENTS_ORGANIZATION_FORBIDDEN",
      error:
        "Payments routes require an organization-scoped API key for the requested organization.",
    })
    expect(response.status).toBe(403)
  })

  it("maps payment lifecycle conflicts to JSON responses", async () => {
    const service = createPaymentsServiceStub({
      createCheckoutSessionEffect: vi.fn<PaymentsApiService["createCheckoutSessionEffect"]>(() =>
        Effect.fail(
          new PaymentsStateError({
            action: "completed",
            resourceId: "billing_checkout_123",
            resourceType: "checkout_session",
            status: "failed",
          })
        )
      ),
    })
    const app = createTestPaymentsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/checkout-sessions", {
      body: JSON.stringify({
        cancelUrl: "https://app.example.com/billing/cancel",
        organizationId: "org_123",
        successUrl: "https://app.example.com/billing/success",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "PAYMENTS_INVALID_STATE",
      error:
        "Billing checkout_session billing_checkout_123 cannot be completed from status failed.",
    })
    expect(response.status).toBe(409)
  })

  it("maps provider failures without exposing their foreign cause", async () => {
    const providerSecret = "sk_test_har148_api_response_must_not_log"
    const service = createPaymentsServiceStub({
      createCheckoutSessionEffect: vi.fn<PaymentsApiService["createCheckoutSessionEffect"]>(() =>
        Effect.fail(
          new PaymentsProviderError({
            cause: new Error(providerSecret),
            operation: "stripe.checkout.sessions.create",
          })
        )
      ),
    })
    const app = createTestPaymentsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/checkout-sessions", {
      body: JSON.stringify({
        cancelUrl: "https://app.example.com/billing/cancel",
        organizationId: "org_123",
        successUrl: "https://app.example.com/billing/success",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const body: unknown = await response.json()

    expect(body).toEqual({
      code: "PAYMENTS_PROVIDER_FAILED",
      error: "Payments provider operation failed: stripe.checkout.sessions.create.",
    })
    expect(response.status).toBe(500)
    expect(JSON.stringify(body)).not.toContain(providerSecret)
  })

  it("maps payments action access denials to JSON responses", async () => {
    const service = createPaymentsServiceStub({
      createCheckoutSessionEffect: vi.fn<PaymentsApiService["createCheckoutSessionEffect"]>(() =>
        Effect.fail(
          new AccessDeniedError({
            actionId: "payments.checkout_session.create",
            actorType: "api_key",
            organizationId: "org_123",
            reasonCode: "api_key_scope_denied",
            safeSummary: "API key is missing required permission billing_checkout_session:create.",
          })
        )
      ),
    })
    const app = createTestPaymentsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/checkout-sessions", {
      body: JSON.stringify({
        cancelUrl: "https://app.example.com/billing/cancel",
        organizationId: "org_123",
        successUrl: "https://app.example.com/billing/success",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "PAYMENTS_ACCESS_DENIED",
      error: "API key is missing required permission billing_checkout_session:create.",
    })
    expect(response.status).toBe(403)
  })

  it("maps billing status action access denials to JSON responses", async () => {
    const service = createPaymentsServiceStub({
      getBillingStatusEffect: vi.fn<PaymentsApiService["getBillingStatusEffect"]>(() =>
        Effect.fail(
          new AccessDeniedError({
            actionId: "payments.status.get",
            actorType: "api_key",
            organizationId: "org_123",
            reasonCode: "api_key_scope_denied",
            safeSummary: "API key is missing required permission billing_status:read.",
          })
        )
      ),
    })
    const app = createTestPaymentsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/status?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "PAYMENTS_ACCESS_DENIED",
      error: "API key is missing required permission billing_status:read.",
    })
    expect(response.status).toBe(403)
  })

  it("syncs Stripe webhooks with the raw payload and signature", async () => {
    const service = createPaymentsServiceStub()
    const app = createTestPaymentWebhookApp({ service })
    const payload = '{\n  "id": "evt_123",\n  "type": "checkout.session.completed"\n}'
    const response = await app.request("/stripe", {
      body: payload,
      headers: {
        "content-type": "application/json",
        "stripe-signature": "test-signature",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      eventId: "evt_123",
      eventType: "checkout.session.completed",
      handled: true,
      received: true,
    })
    expect(response.status).toBe(200)
    expect(service.syncStripeWebhookEffect).toHaveBeenCalledWith({
      payload,
      signature: "test-signature",
    })
  })

  it("does not parse Stripe webhook JSON before signature verification", async () => {
    const service = createPaymentsServiceStub()
    const app = createTestPaymentWebhookApp({ service })
    const payload = '{\n  "id": "evt_123",\n'
    const response = await app.request("/stripe", {
      body: payload,
      headers: {
        "content-type": "application/json",
        "stripe-signature": "test-signature",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      eventId: "evt_123",
      eventType: "checkout.session.completed",
      handled: true,
      received: true,
    })
    expect(response.status).toBe(200)
    expect(service.syncStripeWebhookEffect).toHaveBeenCalledWith({
      payload,
      signature: "test-signature",
    })
  })

  it("maps webhook verification failures without exposing provider inputs", async () => {
    const webhookSecret = "whsec_har148_api_response_must_not_log"
    const payload = '{"secret":"har148_api_webhook_body_must_not_log"}'
    const signature = "Bearer har148_api_signature_must_not_log"
    const service = createPaymentsServiceStub({
      syncStripeWebhookEffect: vi.fn<PaymentsApiService["syncStripeWebhookEffect"]>(() =>
        Effect.fail(
          new PaymentsWebhookVerificationError({
            cause: Object.assign(new Error(webhookSecret), {
              payload,
              signature,
            }),
          })
        )
      ),
    })
    const app = createTestPaymentWebhookApp({ service })
    const response = await app.request("/stripe", {
      body: payload,
      headers: {
        "content-type": "application/json",
        "stripe-signature": signature,
      },
      method: "POST",
    })
    const body: unknown = await response.json()
    const serializedBody = JSON.stringify(body)

    expect(body).toEqual({
      code: "PAYMENTS_WEBHOOK_INVALID",
      error: "Stripe webhook verification failed.",
    })
    expect(response.status).toBe(400)
    expect(serializedBody).not.toContain(webhookSecret)
    expect(serializedBody).not.toContain(payload)
    expect(serializedBody).not.toContain(signature)
  })
})

function createTestPaymentsApp(
  options: Omit<Parameters<typeof createPaymentRoutes>[0], "resolveSessionActor"> &
    Partial<Pick<Parameters<typeof createPaymentRoutes>[0], "resolveSessionActor">>
) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route(
    "/",
    createPaymentRoutes({
      ...options,
      resolveSessionActor:
        options.resolveSessionActor ??
        (async () => {
          throw new Error("Unexpected browser-session resolution.")
        }),
    })
  )

  return app
}

function createTestPaymentWebhookApp(options: Parameters<typeof createPaymentWebhookRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createPaymentWebhookRoutes(options))

  return app
}

function createPaymentsServiceStub(
  overrides: Partial<PaymentsApiService> = {}
): PaymentsApiService {
  return {
    createCheckoutSessionEffect:
      overrides.createCheckoutSessionEffect ??
      vi.fn<PaymentsApiService["createCheckoutSessionEffect"]>(() =>
        Effect.succeed(checkoutSessionResponse)
      ),
    getBillingStatusEffect:
      overrides.getBillingStatusEffect ??
      vi.fn<PaymentsApiService["getBillingStatusEffect"]>(() =>
        Effect.succeed(billingStatusResponse)
      ),
    syncStripeWebhookEffect:
      overrides.syncStripeWebhookEffect ??
      vi.fn<PaymentsApiService["syncStripeWebhookEffect"]>(() =>
        Effect.succeed({
          eventId: "evt_123",
          eventType: "checkout.session.completed",
          handled: true,
          received: true,
        })
      ),
  }
}

const checkoutSessionResponse = {
  billingCustomerId: "billing_customer_123",
  cancelUrl: "https://app.example.com/billing/cancel",
  completedAt: null,
  createdAt: "2026-05-22T00:00:00.000Z",
  expiresAt: null,
  checkoutUrl: "https://checkout.stripe.com/cs_test_123",
  id: "billing_checkout_123",
  idempotencyKey: "harness:billing.checkout_session.create:org_123:billing_checkout_123",
  mode: "subscription",
  organizationId: "org_123",
  provider: "stripe",
  providerCheckoutSessionId: null,
  status: "pending",
  successUrl: "https://app.example.com/billing/success",
  updatedAt: "2026-05-22T00:00:00.000Z",
} satisfies BillingCheckoutSessionResponse

const billingStatusResponse = {
  access: {
    active: true,
    reason: "active_subscription",
  },
  customer: {
    createdAt: "2026-05-22T00:00:00.000Z",
    email: "billing@example.com",
    id: "billing_customer_123",
    name: "Example Inc.",
    organizationId: "org_123",
    provider: "stripe",
    providerCustomerId: "cus_123",
    status: "active",
    updatedAt: "2026-05-22T00:00:00.000Z",
  },
  subscription: {
    billingCustomerId: "billing_customer_123",
    cancelAtPeriodEnd: false,
    canceledAt: null,
    createdAt: "2026-05-22T00:00:00.000Z",
    currentPeriodEnd: "2026-07-01T00:00:00.000Z",
    currentPeriodStart: "2026-06-01T00:00:00.000Z",
    id: "billing_subscription_123",
    organizationId: "org_123",
    provider: "stripe",
    providerPriceId: "price_123",
    providerSubscriptionId: "sub_123",
    status: "active",
    trialEnd: null,
    trialStart: null,
    updatedAt: "2026-05-22T00:00:00.000Z",
  },
} satisfies BillingStatusResponse
