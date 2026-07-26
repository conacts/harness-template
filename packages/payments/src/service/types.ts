import type { AuditService } from "@repo/audit"
import type { AccessActorInput, AccessPermissionGrant } from "@repo/access"
import type { Effect } from "effect"

import type { BillingMetadata, BillingProvider } from "@repo/db/schema"

import type { PaymentsAuditContext } from "../audit/index.js"
import type { PaymentsServiceError } from "../errors.js"
import type {
  BillingCheckoutSessionRecord,
  BillingCustomerRecord,
  BillingSubscriptionRecord,
  PaymentsRepository,
} from "../repository/index.js"
import type {
  StripeBillingProvider,
  StripeCheckoutSessionResult,
  StripeWebhookEventInput,
} from "../providers/stripe/billing.js"
import type { RunPaymentsLifecycleTransactionEffect } from "./transactions/types.js"

export type { RunPaymentsLifecycleTransactionEffect } from "./transactions/types.js"

export type PaymentsHealth = {
  readonly ok: true
  readonly packageName: string
}

export type PaymentsAccessAuthorizationInput = {
  readonly actor: AccessActorInput
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly AccessPermissionGrant[]
}

export type CreateBillingCustomerRecordInput = {
  readonly email?: string | null
  readonly id?: string
  readonly metadataJson?: BillingMetadata | null
  readonly name?: string | null
  readonly organizationId: string
  readonly provider?: BillingProvider
  readonly providerCustomerId: string
} & PaymentsAuditContext

export type FindBillingCustomerByOrganizationInput = {
  readonly organizationId: string
  readonly provider?: BillingProvider
}

export type CreateCheckoutSessionRecordInput = {
  readonly authorization: PaymentsAccessAuthorizationInput
  readonly billingCustomerId: string
  readonly cancelUrl: string
  readonly expiresAt?: Date | null
  readonly id?: string
  readonly idempotencyKey?: string | null
  readonly metadataJson?: BillingMetadata | null
  readonly mode: BillingCheckoutSessionRecord["mode"]
  readonly organizationId: string
  readonly provider?: BillingProvider
  readonly providerCheckoutSessionId?: string | null
  readonly successUrl: string
} & PaymentsAuditContext

export type MarkCheckoutSessionCompletedInput = {
  readonly checkoutSessionId: string
  readonly completedAt?: Date
  readonly metadataJson?: BillingMetadata | null
  readonly organizationId: string
  readonly providerCheckoutSessionId?: string | null
} & PaymentsAuditContext

export type UpsertSubscriptionSnapshotInput = {
  readonly billingCustomerId?: string | null
  readonly cancelAtPeriodEnd?: boolean
  readonly canceledAt?: Date | null
  readonly currentPeriodEnd?: Date | null
  readonly currentPeriodStart?: Date | null
  readonly id?: string
  readonly metadataJson?: BillingMetadata | null
  readonly organizationId: string
  readonly provider?: BillingProvider
  readonly providerPriceId?: string | null
  readonly providerSubscriptionId: string
  readonly status: BillingSubscriptionRecord["status"]
  readonly trialEnd?: Date | null
  readonly trialStart?: Date | null
} & PaymentsAuditContext

export type GetBillingStatusInput = {
  readonly authorization: PaymentsAccessAuthorizationInput
  readonly organizationId: string
  readonly provider?: BillingProvider
}

export type CreateHostedCheckoutSessionInput = {
  readonly authorization: PaymentsAccessAuthorizationInput
  readonly cancelUrl: string
  readonly customerEmail?: string | null
  readonly customerName?: string | null
  readonly organizationId: string
  readonly successUrl: string
} & PaymentsAuditContext

export type HostedCheckoutSessionResult = {
  readonly checkoutSession: BillingCheckoutSessionRecord
  readonly provider: StripeCheckoutSessionResult
}

export type SyncStripeWebhookEventInput = StripeWebhookEventInput

export type StripeWebhookSyncResult = {
  readonly eventId: string
  readonly eventType: string
  readonly handled: boolean
  readonly received: true
}

export type BillingAccessStatus = {
  readonly active: boolean
  readonly reason: "active_subscription" | "inactive_subscription" | "no_subscription"
}

export type BillingStatus = {
  readonly access: BillingAccessStatus
  readonly customer: BillingCustomerRecord | null
  readonly subscription: BillingSubscriptionRecord | null
}

export type PaymentsServiceEffect<T> = Effect.Effect<T, PaymentsServiceError>

export type PaymentsService = {
  readonly checkHealthEffect: () => Effect.Effect<PaymentsHealth>
  readonly createBillingCustomerRecordEffect: (
    input: CreateBillingCustomerRecordInput
  ) => PaymentsServiceEffect<BillingCustomerRecord>
  readonly createCheckoutSessionRecordEffect: (
    input: CreateCheckoutSessionRecordInput
  ) => PaymentsServiceEffect<BillingCheckoutSessionRecord>
  readonly createHostedCheckoutSessionEffect: (
    input: CreateHostedCheckoutSessionInput
  ) => PaymentsServiceEffect<HostedCheckoutSessionResult>
  readonly findBillingCustomerByOrganizationEffect: (
    input: FindBillingCustomerByOrganizationInput
  ) => PaymentsServiceEffect<BillingCustomerRecord | null>
  readonly getBillingStatusEffect: (
    input: GetBillingStatusInput
  ) => PaymentsServiceEffect<BillingStatus>
  readonly markCheckoutSessionCompletedEffect: (
    input: MarkCheckoutSessionCompletedInput
  ) => PaymentsServiceEffect<BillingCheckoutSessionRecord>
  readonly syncStripeWebhookEventEffect: (
    input: SyncStripeWebhookEventInput
  ) => PaymentsServiceEffect<StripeWebhookSyncResult>
  readonly upsertSubscriptionSnapshotEffect: (
    input: UpsertSubscriptionSnapshotInput
  ) => PaymentsServiceEffect<BillingSubscriptionRecord>
}

export type PaymentsPersistenceMode = "custom-transaction" | "database" | "direct"

export type PaymentsRepositoryResolver = () => PaymentsRepository | Promise<PaymentsRepository>

type CreatePaymentsServiceCommonOptions = {
  readonly createCheckoutSessionId?: () => string
  readonly createCustomerId?: () => string
  readonly createSubscriptionId?: () => string
  readonly now?: () => Date
  readonly packageName?: string
  readonly stripe?: StripeBillingProvider
}

type CreateDatabasePaymentsServiceOptions = {
  readonly audit?: never
  readonly getRepository?: never
  readonly persistenceMode?: "database"
  readonly runLifecycleTransactionEffect?: never
}

type CreateDirectPaymentsServiceOptions = {
  readonly audit?: AuditService
  readonly getRepository?: PaymentsRepositoryResolver
  readonly persistenceMode: "direct"
  readonly runLifecycleTransactionEffect?: never
}

type CreateCustomTransactionPaymentsServiceOptions = {
  readonly audit?: never
  readonly getRepository: PaymentsRepositoryResolver
  readonly persistenceMode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunPaymentsLifecycleTransactionEffect
}

export type CreatePaymentsServiceOptions = CreatePaymentsServiceCommonOptions &
  (
    | CreateCustomTransactionPaymentsServiceOptions
    | CreateDatabasePaymentsServiceOptions
    | CreateDirectPaymentsServiceOptions
  )
