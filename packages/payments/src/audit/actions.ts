export const paymentsAuditActions = {
  checkoutCompleted: "billing.checkout.completed",
  checkoutStarted: "billing.checkout.started",
  customerCreated: "billing.customer.created",
  subscriptionUpdated: "billing.subscription.updated",
} as const

export type PaymentsAuditAction = (typeof paymentsAuditActions)[keyof typeof paymentsAuditActions]
