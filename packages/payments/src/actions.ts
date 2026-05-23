import { defineAction, type ActionDefinition } from "@repo/actions"

import { paymentsAuditActions } from "./audit/actions.js"

export const paymentsActionManifest = [
  defineAction({
    auditExpectations: [{ action: paymentsAuditActions.checkoutStarted, outcomes: ["success"] }],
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
] satisfies readonly ActionDefinition[]
