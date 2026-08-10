export const billingProviderValues = ["stripe"] as const
export const billingCustomerStatusValues = ["active", "archived"] as const
export const billingCheckoutSessionModeValues = ["payment", "subscription", "setup"] as const
export const billingCheckoutSessionStatusValues = [
  "pending",
  "completed",
  "expired",
  "canceled",
  "failed",
] as const
export const billingSubscriptionStatusValues = [
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
] as const

export type BillingProvider = (typeof billingProviderValues)[number]
export type BillingCustomerStatus = (typeof billingCustomerStatusValues)[number]
export type BillingCheckoutSessionMode = (typeof billingCheckoutSessionModeValues)[number]
export type BillingCheckoutSessionStatus = (typeof billingCheckoutSessionStatusValues)[number]
export type BillingSubscriptionStatus = (typeof billingSubscriptionStatusValues)[number]
export type BillingMetadata = Readonly<Record<string, unknown>>

export type BillingCustomerRecord = {
  readonly createdAt: Date
  readonly email: string | null
  readonly id: string
  readonly metadataJson: BillingMetadata | null
  readonly name: string | null
  readonly organizationId: string
  readonly provider: BillingProvider
  readonly providerCustomerId: string
  readonly status: BillingCustomerStatus
  readonly updatedAt: Date
}

export type BillingCheckoutSessionRecord = {
  readonly billingCustomerId: string
  readonly cancelUrl: string
  readonly completedAt: Date | null
  readonly createdAt: Date
  readonly errorSummary: string | null
  readonly expiresAt: Date | null
  readonly id: string
  readonly idempotencyKey: string | null
  readonly metadataJson: BillingMetadata | null
  readonly mode: BillingCheckoutSessionMode
  readonly organizationId: string
  readonly pendingHostedClaimAuthoritative: boolean
  readonly provider: BillingProvider
  readonly providerAttemptStartedAt: Date | null
  readonly providerCheckoutSessionId: string | null
  readonly status: BillingCheckoutSessionStatus
  readonly successUrl: string
  readonly updatedAt: Date
}

export type BillingSubscriptionRecord = {
  readonly billingCustomerId: string | null
  readonly cancelAtPeriodEnd: boolean
  readonly canceledAt: Date | null
  readonly createdAt: Date
  readonly currentPeriodEnd: Date | null
  readonly currentPeriodStart: Date | null
  readonly id: string
  readonly metadataJson: BillingMetadata | null
  readonly organizationId: string
  readonly provider: BillingProvider
  readonly providerPriceId: string | null
  readonly providerSubscriptionId: string
  readonly status: BillingSubscriptionStatus
  readonly trialEnd: Date | null
  readonly trialStart: Date | null
  readonly updatedAt: Date
}
