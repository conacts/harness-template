import { z } from "@hono/zod-openapi"
import {
  billingCheckoutSessionModeValues,
  billingCheckoutSessionStatusValues,
  billingCustomerStatusValues,
  billingProviderValues,
  billingSubscriptionStatusValues,
} from "@repo/db/schema"

const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

const billingCustomerResponseSchema = z
  .object({
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-22T00:00:00.000Z",
    }),
    email: z.string().nullable().openapi({
      example: "billing@example.com",
    }),
    id: z.string().openapi({
      example: "billing_customer_123",
    }),
    name: z.string().nullable().openapi({
      example: "Example Inc.",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    provider: z.enum(billingProviderValues).openapi({
      example: "stripe",
    }),
    providerCustomerId: z.string().openapi({
      example: "cus_123",
    }),
    status: z.enum(billingCustomerStatusValues).openapi({
      example: "active",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-22T00:00:00.000Z",
    }),
  })
  .openapi("BillingCustomer")

export const billingCheckoutSessionResponseSchema = z
  .object({
    billingCustomerId: z.string().openapi({
      example: "billing_customer_123",
    }),
    cancelUrl: z.url().openapi({
      example: "https://app.example.com/billing/cancel",
    }),
    completedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-22T00:00:00.000Z",
    }),
    expiresAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    id: z.string().openapi({
      example: "billing_checkout_123",
    }),
    idempotencyKey: z.string().nullable().openapi({
      example: "harness:billing.checkout_session.create:org_123:billing_checkout_123",
    }),
    mode: z.enum(billingCheckoutSessionModeValues).openapi({
      example: "subscription",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    provider: z.enum(billingProviderValues).openapi({
      example: "stripe",
    }),
    providerCheckoutSessionId: z.string().nullable().openapi({
      example: "cs_test_123",
    }),
    status: z.enum(billingCheckoutSessionStatusValues).openapi({
      example: "pending",
    }),
    successUrl: z.url().openapi({
      example: "https://app.example.com/billing/success",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-22T00:00:00.000Z",
    }),
  })
  .openapi("BillingCheckoutSession")

const billingSubscriptionResponseSchema = z
  .object({
    billingCustomerId: z.string().nullable().openapi({
      example: "billing_customer_123",
    }),
    cancelAtPeriodEnd: z.boolean().openapi({
      example: false,
    }),
    canceledAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-22T00:00:00.000Z",
    }),
    currentPeriodEnd: z.iso.datetime().nullable().openapi({
      example: "2026-07-01T00:00:00.000Z",
    }),
    currentPeriodStart: z.iso.datetime().nullable().openapi({
      example: "2026-06-01T00:00:00.000Z",
    }),
    id: z.string().openapi({
      example: "billing_subscription_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    provider: z.enum(billingProviderValues).openapi({
      example: "stripe",
    }),
    providerPriceId: z.string().nullable().openapi({
      example: "price_123",
    }),
    providerSubscriptionId: z.string().openapi({
      example: "sub_123",
    }),
    status: z.enum(billingSubscriptionStatusValues).openapi({
      example: "active",
    }),
    trialEnd: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    trialStart: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-22T00:00:00.000Z",
    }),
  })
  .openapi("BillingSubscription")

export const createBillingCheckoutSessionRequestSchema = z
  .object({
    billingCustomerId: nonBlankStringSchema.openapi({
      example: "billing_customer_123",
    }),
    cancelUrl: z.url().openapi({
      example: "https://app.example.com/billing/cancel",
    }),
    idempotencyKey: nonBlankStringSchema.nullable().optional().openapi({
      example: "checkout:org_123:price_123",
    }),
    mode: z.enum(billingCheckoutSessionModeValues).default("subscription").openapi({
      example: "subscription",
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    successUrl: z.url().openapi({
      example: "https://app.example.com/billing/success",
    }),
  })
  .openapi("CreateBillingCheckoutSessionRequest")

export const billingStatusQuerySchema = z.object({
  organizationId: nonBlankStringSchema.openapi({
    example: "org_123",
    param: {
      in: "query",
      name: "organizationId",
    },
  }),
})

export const billingStatusResponseSchema = z
  .object({
    customer: billingCustomerResponseSchema.nullable(),
    subscription: billingSubscriptionResponseSchema.nullable(),
  })
  .openapi("BillingStatus")

export type BillingCheckoutSessionResponse = z.infer<typeof billingCheckoutSessionResponseSchema>
export type BillingCustomerResponse = z.infer<typeof billingCustomerResponseSchema>
export type BillingStatusQuery = z.infer<typeof billingStatusQuerySchema>
export type BillingStatusResponse = z.infer<typeof billingStatusResponseSchema>
export type BillingSubscriptionResponse = z.infer<typeof billingSubscriptionResponseSchema>
export type CreateBillingCheckoutSessionRequest = z.infer<
  typeof createBillingCheckoutSessionRequestSchema
>
