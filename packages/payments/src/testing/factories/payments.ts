import type {
  BillingCheckoutSessionRecord,
  BillingCustomerRecord,
  BillingSubscriptionRecord,
  CreateBillingCustomerRecordInput,
  CreateCheckoutSessionRecordInput,
  UpsertSubscriptionSnapshotRecordInput,
} from "../../repository/types.js"
import { paymentsTestDate } from "../types.js"

export function buildCreateBillingCustomerRecordInput(
  overrides: Partial<CreateBillingCustomerRecordInput> = {}
): CreateBillingCustomerRecordInput {
  return {
    id: "billing_customer_test",
    metadataJson: null,
    organizationId: "org_payments_test",
    provider: "stripe",
    providerCustomerId: "cus_payments_test",
    ...overrides,
  }
}

export function buildBillingCustomerRecord(
  overrides: Partial<BillingCustomerRecord> = {}
): BillingCustomerRecord {
  const input = buildCreateBillingCustomerRecordInput(overrides)

  return {
    createdAt: paymentsTestDate,
    email: input.email ?? null,
    id: input.id,
    metadataJson: input.metadataJson ?? null,
    name: input.name ?? null,
    organizationId: input.organizationId,
    provider: input.provider,
    providerCustomerId: input.providerCustomerId,
    status: input.status ?? "active",
    updatedAt: paymentsTestDate,
    ...overrides,
  }
}

export function buildCreateCheckoutSessionRecordInput(
  overrides: Partial<CreateCheckoutSessionRecordInput> = {}
): CreateCheckoutSessionRecordInput {
  return {
    billingCustomerId: "billing_customer_test",
    cancelUrl: "https://example.test/billing/cancel",
    id: "billing_checkout_test",
    metadataJson: null,
    mode: "subscription",
    organizationId: "org_payments_test",
    provider: "stripe",
    successUrl: "https://example.test/billing/success",
    ...overrides,
  }
}

export function buildBillingCheckoutSessionRecord(
  overrides: Partial<BillingCheckoutSessionRecord> = {}
): BillingCheckoutSessionRecord {
  const input = buildCreateCheckoutSessionRecordInput(overrides)

  return {
    billingCustomerId: input.billingCustomerId,
    cancelUrl: input.cancelUrl,
    completedAt: null,
    createdAt: paymentsTestDate,
    errorSummary: null,
    expiresAt: input.expiresAt ?? null,
    id: input.id,
    idempotencyKey: input.idempotencyKey ?? null,
    metadataJson: input.metadataJson ?? null,
    mode: input.mode,
    organizationId: input.organizationId,
    pendingHostedClaimAuthoritative: true,
    provider: input.provider,
    providerAttemptStartedAt: null,
    providerCheckoutSessionId: input.providerCheckoutSessionId ?? null,
    status: input.status ?? "pending",
    successUrl: input.successUrl,
    updatedAt: paymentsTestDate,
    ...overrides,
  }
}

export function buildUpsertSubscriptionSnapshotRecordInput(
  overrides: Partial<UpsertSubscriptionSnapshotRecordInput> = {}
): UpsertSubscriptionSnapshotRecordInput {
  return {
    billingCustomerId: "billing_customer_test",
    id: "billing_subscription_test",
    metadataJson: null,
    organizationId: "org_payments_test",
    provider: "stripe",
    providerSubscriptionId: "sub_payments_test",
    status: "active",
    ...overrides,
  }
}

export function buildBillingSubscriptionRecord(
  overrides: Partial<BillingSubscriptionRecord> = {}
): BillingSubscriptionRecord {
  const input = buildUpsertSubscriptionSnapshotRecordInput(overrides)

  return {
    billingCustomerId: input.billingCustomerId ?? null,
    cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? false,
    canceledAt: input.canceledAt ?? null,
    createdAt: paymentsTestDate,
    currentPeriodEnd: input.currentPeriodEnd ?? null,
    currentPeriodStart: input.currentPeriodStart ?? null,
    id: input.id,
    metadataJson: input.metadataJson ?? null,
    organizationId: input.organizationId,
    provider: input.provider,
    providerPriceId: input.providerPriceId ?? null,
    providerSubscriptionId: input.providerSubscriptionId,
    status: input.status,
    trialEnd: input.trialEnd ?? null,
    trialStart: input.trialStart ?? null,
    updatedAt: paymentsTestDate,
    ...overrides,
  }
}
