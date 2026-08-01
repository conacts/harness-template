import { Effect } from "effect"

import type {
  BillingCheckoutSessionRecord,
  BillingCustomerRecord,
  BillingSubscriptionRecord,
} from "../schema.js"
import type {
  CreateBillingCustomerRecordInput,
  CreateCheckoutSessionRecordInput,
  PaymentsRepository,
  UpsertSubscriptionSnapshotRecordInput,
} from "../repository/types.js"
import { paymentsTestDate } from "./types.js"

export type CreateMemoryPaymentsRepositoryOptions = {
  readonly checkoutSessions?: readonly BillingCheckoutSessionRecord[]
  readonly customers?: readonly BillingCustomerRecord[]
  readonly now?: () => Date
  readonly subscriptions?: readonly BillingSubscriptionRecord[]
}

export function createMemoryPaymentsRepository(
  options: CreateMemoryPaymentsRepositoryOptions = {}
): PaymentsRepository {
  const now = options.now ?? (() => paymentsTestDate)
  const customers = [...(options.customers ?? [])]
  const checkoutSessions = [...(options.checkoutSessions ?? [])]
  const subscriptions = [...(options.subscriptions ?? [])]

  return {
    createBillingCustomerRecordEffect: (input) => {
      const record = createBillingCustomerRecord(input, now())

      customers.push(record)

      return Effect.succeed(record)
    },
    createCheckoutSessionRecordEffect: (input) => {
      const record = createCheckoutSessionRecord(input, now())

      checkoutSessions.push(record)

      return Effect.succeed(record)
    },
    claimPendingCheckoutSessionRecordEffect: (input) => {
      const existing = checkoutSessions.find(
        (checkoutSession) =>
          checkoutSession.organizationId === input.organizationId &&
          checkoutSession.provider === input.provider &&
          checkoutSession.status === "pending" &&
          checkoutSession.pendingHostedClaimAuthoritative &&
          checkoutSession.metadataJson?.checkoutUrlRequested === true
      )

      if (existing) {
        return Effect.succeed({ checkoutSession: existing, created: false })
      }

      const checkoutSession = createCheckoutSessionRecord(input, now())

      checkoutSessions.push(checkoutSession)

      return Effect.succeed({ checkoutSession, created: true })
    },
    claimCheckoutSessionProviderAttemptEffect: (input) => {
      const index = checkoutSessions.findIndex(
        (checkoutSession) =>
          checkoutSession.id === input.checkoutSessionId &&
          checkoutSession.organizationId === input.organizationId &&
          checkoutSession.status === "pending" &&
          checkoutSession.providerCheckoutSessionId === null &&
          (checkoutSession.providerAttemptStartedAt === null ||
            checkoutSession.providerAttemptStartedAt < input.retryBefore)
      )
      const existing = checkoutSessions[index]

      if (!existing) {
        return Effect.succeed(null)
      }

      const updated = {
        ...existing,
        errorSummary: null,
        providerAttemptStartedAt: input.attemptedAt,
        updatedAt: now(),
      } satisfies BillingCheckoutSessionRecord

      checkoutSessions[index] = updated

      return Effect.succeed(updated)
    },
    attachCheckoutSessionProviderEffect: (input) => {
      const index = checkoutSessions.findIndex(
        (checkoutSession) =>
          checkoutSession.id === input.checkoutSessionId &&
          checkoutSession.organizationId === input.organizationId &&
          checkoutSession.status === "pending"
      )
      const existing = checkoutSessions[index]

      if (!existing) {
        return Effect.succeed(null)
      }

      const updated = {
        ...existing,
        errorSummary: null,
        expiresAt: input.expiresAt === undefined ? existing.expiresAt : input.expiresAt,
        providerAttemptStartedAt: null,
        providerCheckoutSessionId: input.providerCheckoutSessionId,
        updatedAt: now(),
      } satisfies BillingCheckoutSessionRecord

      checkoutSessions[index] = updated

      return Effect.succeed(updated)
    },
    findBillingCustomerByIdEffect: (input) =>
      Effect.succeed(customers.find((record) => record.id === input.billingCustomerId) ?? null),
    findBillingCustomerByOrganizationEffect: (input) =>
      Effect.succeed(
        customers.find(
          (record) =>
            record.organizationId === input.organizationId &&
            record.provider === input.provider &&
            record.status === (input.status ?? "active")
        ) ?? null
      ),
    findBillingCustomerByProviderEffect: (input) =>
      Effect.succeed(
        customers.find(
          (record) =>
            record.provider === input.provider &&
            record.providerCustomerId === input.providerCustomerId &&
            record.status === (input.status ?? "active")
        ) ?? null
      ),
    findBillingSubscriptionByOrganizationEffect: (input) =>
      Effect.succeed(
        subscriptions
          .filter(
            (record) =>
              record.organizationId === input.organizationId && record.provider === input.provider
          )
          .at(-1) ?? null
      ),
    findBillingSubscriptionByProviderEffect: (input) =>
      Effect.succeed(
        subscriptions.find(
          (record) =>
            record.provider === input.provider &&
            record.providerSubscriptionId === input.providerSubscriptionId
        ) ?? null
      ),
    findCheckoutSessionByIdEffect: (input) =>
      Effect.succeed(
        checkoutSessions.find(
          (record) =>
            record.id === input.checkoutSessionId && record.organizationId === input.organizationId
        ) ?? null
      ),
    findPendingCheckoutSessionByOrganizationEffect: (input) =>
      Effect.succeed(
        checkoutSessions
          .filter(
            (record) =>
              record.organizationId === input.organizationId &&
              record.provider === input.provider &&
              record.status === "pending"
          )
          .at(-1) ?? null
      ),
    markCheckoutSessionCompletedEffect: (input) => {
      const index = checkoutSessions.findIndex(
        (record) =>
          record.id === input.checkoutSessionId &&
          record.organizationId === input.organizationId &&
          record.status === "pending"
      )
      const existing = checkoutSessions[index]

      if (!existing) {
        return Effect.succeed(null)
      }

      const updated = {
        ...existing,
        completedAt: input.completedAt,
        errorSummary: null,
        metadataJson: input.metadataJson ?? existing.metadataJson,
        providerAttemptStartedAt: null,
        providerCheckoutSessionId:
          input.providerCheckoutSessionId ?? existing.providerCheckoutSessionId,
        status: "completed",
        updatedAt: input.completedAt,
      } satisfies BillingCheckoutSessionRecord

      checkoutSessions[index] = updated

      return Effect.succeed(updated)
    },
    releaseCheckoutSessionProviderAttemptEffect: (input) => {
      const index = checkoutSessions.findIndex(
        (record) =>
          record.id === input.checkoutSessionId &&
          record.organizationId === input.organizationId &&
          record.status === "pending" &&
          record.providerAttemptStartedAt?.getTime() === input.attemptedAt.getTime() &&
          record.providerCheckoutSessionId === null
      )
      const existing = checkoutSessions[index]

      if (!existing) {
        return Effect.succeed(null)
      }

      const updated = {
        ...existing,
        errorSummary: input.errorSummary,
        providerAttemptStartedAt: null,
        updatedAt: now(),
      } satisfies BillingCheckoutSessionRecord

      checkoutSessions[index] = updated

      return Effect.succeed(updated)
    },
    upsertSubscriptionSnapshotEffect: (input) => {
      const index = subscriptions.findIndex(
        (record) => record.providerSubscriptionId === input.providerSubscriptionId
      )
      const existing = subscriptions[index]
      const record = createBillingSubscriptionRecord(input, existing, now())

      if (existing) {
        subscriptions[index] = record
      } else {
        subscriptions.push(record)
      }

      return Effect.succeed(record)
    },
  }
}

function createBillingCustomerRecord(
  input: CreateBillingCustomerRecordInput,
  createdAt: Date
): BillingCustomerRecord {
  return {
    createdAt,
    email: input.email ?? null,
    id: input.id,
    metadataJson: input.metadataJson ?? null,
    name: input.name ?? null,
    organizationId: input.organizationId,
    provider: input.provider,
    providerCustomerId: input.providerCustomerId,
    status: input.status ?? "active",
    updatedAt: createdAt,
  }
}

function createCheckoutSessionRecord(
  input: CreateCheckoutSessionRecordInput,
  createdAt: Date
): BillingCheckoutSessionRecord {
  return {
    billingCustomerId: input.billingCustomerId,
    cancelUrl: input.cancelUrl,
    completedAt: null,
    createdAt,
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
    updatedAt: createdAt,
  }
}

function createBillingSubscriptionRecord(
  input: UpsertSubscriptionSnapshotRecordInput,
  existing: BillingSubscriptionRecord | undefined,
  updatedAt: Date
): BillingSubscriptionRecord {
  return {
    billingCustomerId:
      input.billingCustomerId === undefined
        ? (existing?.billingCustomerId ?? null)
        : input.billingCustomerId,
    cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? existing?.cancelAtPeriodEnd ?? false,
    canceledAt: input.canceledAt === undefined ? (existing?.canceledAt ?? null) : input.canceledAt,
    createdAt: existing?.createdAt ?? updatedAt,
    currentPeriodEnd:
      input.currentPeriodEnd === undefined
        ? (existing?.currentPeriodEnd ?? null)
        : input.currentPeriodEnd,
    currentPeriodStart:
      input.currentPeriodStart === undefined
        ? (existing?.currentPeriodStart ?? null)
        : input.currentPeriodStart,
    id: existing?.id ?? input.id,
    metadataJson:
      input.metadataJson === undefined ? (existing?.metadataJson ?? null) : input.metadataJson,
    organizationId: existing?.organizationId ?? input.organizationId,
    provider: input.provider,
    providerPriceId:
      input.providerPriceId === undefined
        ? (existing?.providerPriceId ?? null)
        : input.providerPriceId,
    providerSubscriptionId: input.providerSubscriptionId,
    status: input.status,
    trialEnd: input.trialEnd === undefined ? (existing?.trialEnd ?? null) : input.trialEnd,
    trialStart: input.trialStart === undefined ? (existing?.trialStart ?? null) : input.trialStart,
    updatedAt,
  }
}
