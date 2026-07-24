import { defineAction, type ActionDefinition } from "@repo/actions"

import { paymentsAuditActions } from "./audit/actions.js"

export const paymentsActionManifest = [
  defineAction({
    auditExpectations: [
      {
        action: paymentsAuditActions.checkoutStarted,
        outcomes: ["success"],
        proof: {
          auditRecorderPaths: ["packages/payments/src/audit/recorders.ts"],
          servicePaths: ["packages/payments/src/service/factory.ts"],
          tests: [
            { kind: "rollback", path: "packages/payments/src/service.int.test.ts" },
            { kind: "unit", path: "packages/payments/src/service.unit.test.ts" },
          ],
        },
      },
    ],
    id: "payments.checkout_session.create",
    kind: "mutation",
    owner: "@repo/payments",
    requiredPermissions: [{ permissions: ["create"], resource: "billing_checkout_session" }],
    surfaces: [{ operationId: "createBillingCheckoutSession", type: "api" }],
  }),
  defineAction({
    id: "payments.status.get",
    kind: "query",
    owner: "@repo/payments",
    requiredPermissions: [{ permissions: ["read"], resource: "billing_status" }],
    surfaces: [{ operationId: "getBillingStatus", type: "api" }],
  }),
  defineAction({
    auditOptOutReason:
      "Stripe webhook ingress records product-visible lifecycle audit events through checkout and subscription transitions; unhandled provider events are acknowledged without product audit.",
    id: "payments.webhook.stripe.sync",
    kind: "system",
    owner: "@repo/payments",
    surfaces: [{ operationId: "syncStripeWebhook", type: "api" }],
    trustedActorTypes: ["system"],
  }),
] satisfies readonly ActionDefinition[]
