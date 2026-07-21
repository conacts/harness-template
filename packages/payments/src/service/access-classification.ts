import type { ServiceMethodAccessClassifications } from "@repo/access"

import type { PaymentsActionId } from "./access.js"
import type { PaymentsService } from "./types.js"

type PaymentsServiceActionId = PaymentsActionId | "payments.webhook.stripe.sync"

export const paymentsServiceAccessClassifications = {
  checkHealthEffect: {
    allowedCallers: ["system readiness adapters", "package tests"],
    boundary: "diagnostic",
    constraint: "Diagnostic health only; it must not expose organization billing state.",
    kind: "internal-port",
  },
  createBillingCustomerRecordEffect: {
    allowedCallers: ["hosted checkout provider workflow"],
    boundary: "provider",
    constraint:
      "Only payment-owned provider orchestration may persist the customer after Stripe idempotency handling.",
    kind: "internal-port",
  },
  createCheckoutSessionRecordEffect: {
    actionIds: ["payments.checkout_session.create"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  createHostedCheckoutSessionEffect: {
    actionIds: ["payments.checkout_session.create"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  findBillingCustomerByOrganizationEffect: {
    allowedCallers: ["payment-owned provider orchestration", "package tests"],
    constraint:
      "The caller must be inside an authorized payment workflow and preserve organization ownership.",
    kind: "resource-reader",
  },
  getBillingStatusEffect: {
    actionIds: ["payments.status.get"],
    enforcement: "required-authorization",
    kind: "public-action",
  },
  markCheckoutSessionCompletedEffect: {
    allowedCallers: ["verified Stripe webhook workflow"],
    boundary: "callback",
    constraint:
      "Only Stripe-signature-verified webhook orchestration may apply provider checkout completion.",
    kind: "internal-port",
  },
  syncStripeWebhookEventEffect: {
    actionIds: ["payments.webhook.stripe.sync"],
    enforcement: "provider-verification",
    kind: "public-action",
  },
  upsertSubscriptionSnapshotEffect: {
    allowedCallers: ["verified Stripe webhook workflow"],
    boundary: "callback",
    constraint:
      "Only Stripe-signature-verified webhook orchestration may apply provider subscription state.",
    kind: "internal-port",
  },
} satisfies ServiceMethodAccessClassifications<PaymentsService, PaymentsServiceActionId>
