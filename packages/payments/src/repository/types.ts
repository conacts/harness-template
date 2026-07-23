import { Effect } from "effect"

import {
  billingCheckoutSession,
  billingCustomer,
  billingSubscription,
  type BillingCustomerStatus,
  type BillingMetadata,
  type BillingProvider,
} from "@repo/db/schema"
import type { InferSelectModel } from "drizzle-orm"

import type { PaymentsRepositoryError } from "../errors.js"

export type BillingCustomerRecord = InferSelectModel<typeof billingCustomer>
export type BillingCheckoutSessionRecord = InferSelectModel<typeof billingCheckoutSession>
export type BillingSubscriptionRecord = InferSelectModel<typeof billingSubscription>

export type CreateBillingCustomerRecordInput = {
  readonly email?: string | null
  readonly id: string
  readonly metadataJson?: BillingMetadata | null
  readonly name?: string | null
  readonly organizationId: string
  readonly provider: BillingProvider
  readonly providerCustomerId: string
  readonly status?: BillingCustomerStatus
}

export type FindBillingCustomerByOrganizationRecordInput = {
  readonly organizationId: string
  readonly provider: BillingProvider
  readonly status?: BillingCustomerStatus
}

export type FindBillingCustomerByProviderRecordInput = {
  readonly provider: BillingProvider
  readonly providerCustomerId: string
  readonly status?: BillingCustomerStatus
}

export type FindBillingCustomerByIdRecordInput = {
  readonly billingCustomerId: string
}

export type FindBillingCheckoutSessionByIdRecordInput = {
  readonly checkoutSessionId: string
  readonly organizationId: string
}

export type FindPendingCheckoutSessionByOrganizationRecordInput = {
  readonly organizationId: string
  readonly provider: BillingProvider
}

export type FindBillingSubscriptionByOrganizationRecordInput = {
  readonly organizationId: string
  readonly provider: BillingProvider
}

export type FindBillingSubscriptionByProviderRecordInput = {
  readonly provider: BillingProvider
  readonly providerSubscriptionId: string
}

export type CreateCheckoutSessionRecordInput = {
  readonly billingCustomerId: string
  readonly cancelUrl: string
  readonly expiresAt?: Date | null
  readonly id: string
  readonly idempotencyKey?: string | null
  readonly metadataJson?: BillingMetadata | null
  readonly mode: BillingCheckoutSessionRecord["mode"]
  readonly organizationId: string
  readonly provider: BillingProvider
  readonly providerCheckoutSessionId?: string | null
  readonly status?: BillingCheckoutSessionRecord["status"]
  readonly successUrl: string
}

export type ClaimPendingCheckoutSessionRecordResult = {
  readonly checkoutSession: BillingCheckoutSessionRecord
  readonly created: boolean
}

export type ClaimCheckoutSessionProviderAttemptRecordInput = {
  readonly attemptedAt: Date
  readonly checkoutSessionId: string
  readonly organizationId: string
  readonly retryBefore: Date
}

export type ReleaseCheckoutSessionProviderAttemptRecordInput = {
  readonly attemptedAt: Date
  readonly checkoutSessionId: string
  readonly errorSummary: string
  readonly organizationId: string
}

export type MarkCheckoutSessionCompletedRecordInput = {
  readonly checkoutSessionId: string
  readonly completedAt: Date
  readonly metadataJson?: BillingMetadata | null
  readonly organizationId: string
  readonly providerCheckoutSessionId?: string | null
}

export type AttachCheckoutSessionProviderRecordInput = {
  readonly checkoutSessionId: string
  readonly expiresAt?: Date | null
  readonly organizationId: string
  readonly providerCheckoutSessionId: string
}

export type UpsertSubscriptionSnapshotRecordInput = {
  readonly billingCustomerId?: string | null
  readonly cancelAtPeriodEnd?: boolean
  readonly canceledAt?: Date | null
  readonly currentPeriodEnd?: Date | null
  readonly currentPeriodStart?: Date | null
  readonly id: string
  readonly metadataJson?: BillingMetadata | null
  readonly organizationId: string
  readonly provider: BillingProvider
  readonly providerPriceId?: string | null
  readonly providerSubscriptionId: string
  readonly status: BillingSubscriptionRecord["status"]
  readonly trialEnd?: Date | null
  readonly trialStart?: Date | null
}

export type PaymentsRepository = {
  readonly createBillingCustomerRecordEffect: (
    input: CreateBillingCustomerRecordInput
  ) => Effect.Effect<BillingCustomerRecord, PaymentsRepositoryError>
  readonly createCheckoutSessionRecordEffect: (
    input: CreateCheckoutSessionRecordInput
  ) => Effect.Effect<BillingCheckoutSessionRecord, PaymentsRepositoryError>
  readonly claimPendingCheckoutSessionRecordEffect: (
    input: CreateCheckoutSessionRecordInput
  ) => Effect.Effect<ClaimPendingCheckoutSessionRecordResult, PaymentsRepositoryError>
  readonly findBillingCustomerByOrganizationEffect: (
    input: FindBillingCustomerByOrganizationRecordInput
  ) => Effect.Effect<BillingCustomerRecord | null, PaymentsRepositoryError>
  readonly findBillingCustomerByProviderEffect: (
    input: FindBillingCustomerByProviderRecordInput
  ) => Effect.Effect<BillingCustomerRecord | null, PaymentsRepositoryError>
  readonly findBillingCustomerByIdEffect: (
    input: FindBillingCustomerByIdRecordInput
  ) => Effect.Effect<BillingCustomerRecord | null, PaymentsRepositoryError>
  readonly findCheckoutSessionByIdEffect: (
    input: FindBillingCheckoutSessionByIdRecordInput
  ) => Effect.Effect<BillingCheckoutSessionRecord | null, PaymentsRepositoryError>
  readonly findPendingCheckoutSessionByOrganizationEffect: (
    input: FindPendingCheckoutSessionByOrganizationRecordInput
  ) => Effect.Effect<BillingCheckoutSessionRecord | null, PaymentsRepositoryError>
  readonly findBillingSubscriptionByOrganizationEffect: (
    input: FindBillingSubscriptionByOrganizationRecordInput
  ) => Effect.Effect<BillingSubscriptionRecord | null, PaymentsRepositoryError>
  readonly findBillingSubscriptionByProviderEffect: (
    input: FindBillingSubscriptionByProviderRecordInput
  ) => Effect.Effect<BillingSubscriptionRecord | null, PaymentsRepositoryError>
  readonly markCheckoutSessionCompletedEffect: (
    input: MarkCheckoutSessionCompletedRecordInput
  ) => Effect.Effect<BillingCheckoutSessionRecord | null, PaymentsRepositoryError>
  readonly claimCheckoutSessionProviderAttemptEffect: (
    input: ClaimCheckoutSessionProviderAttemptRecordInput
  ) => Effect.Effect<BillingCheckoutSessionRecord | null, PaymentsRepositoryError>
  readonly releaseCheckoutSessionProviderAttemptEffect: (
    input: ReleaseCheckoutSessionProviderAttemptRecordInput
  ) => Effect.Effect<BillingCheckoutSessionRecord | null, PaymentsRepositoryError>
  readonly attachCheckoutSessionProviderEffect: (
    input: AttachCheckoutSessionProviderRecordInput
  ) => Effect.Effect<BillingCheckoutSessionRecord | null, PaymentsRepositoryError>
  readonly upsertSubscriptionSnapshotEffect: (
    input: UpsertSubscriptionSnapshotRecordInput
  ) => Effect.Effect<BillingSubscriptionRecord, PaymentsRepositoryError>
}
