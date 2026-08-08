import { Effect } from "effect"

import { PaymentsRepositoryError } from "../errors.js"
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
  const now = options.now ?? (() => new Date(paymentsTestDate.getTime()))
  const customers = [...(options.customers ?? [])]
  const checkoutSessions = [...(options.checkoutSessions ?? [])]
  const subscriptions = [...(options.subscriptions ?? [])]

  return {
    createBillingCustomerRecordEffect: (input) =>
      Effect.gen(function* () {
        if (input.providerCustomerId.trim().length === 0) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Invalid billing customer provider ID."),
              operation: "createBillingCustomerRecord",
            })
          )
        }

        const conflictingCustomer = customers.find(
          (customer) =>
            customer.id === input.id ||
            customer.providerCustomerId === input.providerCustomerId ||
            ((input.status ?? "active") === "active" &&
              customer.status === "active" &&
              customer.organizationId === input.organizationId)
        )

        if (conflictingCustomer) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Conflicting billing customer record."),
              operation: "createBillingCustomerRecord",
            })
          )
        }

        const record = createBillingCustomerRecord(input, now())

        customers.push(record)

        return record
      }),
    createCheckoutSessionRecordEffect: (input) =>
      Effect.gen(function* () {
        if (!hasValidCheckoutSessionTextFields(input)) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Invalid billing checkout session fields."),
              operation: "createCheckoutSessionRecord",
            })
          )
        }

        if (!hasMatchingBillingCustomer(customers, input)) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Invalid billing checkout session customer."),
              operation: "createCheckoutSessionRecord",
            })
          )
        }

        const conflictingCheckoutSession = checkoutSessions.find(
          (checkoutSession) =>
            checkoutSession.id === input.id ||
            (input.providerCheckoutSessionId !== null &&
              input.providerCheckoutSessionId !== undefined &&
              checkoutSession.providerCheckoutSessionId === input.providerCheckoutSessionId) ||
            (input.idempotencyKey !== null &&
              input.idempotencyKey !== undefined &&
              checkoutSession.idempotencyKey === input.idempotencyKey) ||
            ((input.status ?? "pending") === "pending" &&
              input.metadataJson?.checkoutUrlRequested === true &&
              checkoutSession.organizationId === input.organizationId &&
              checkoutSession.status === "pending" &&
              checkoutSession.pendingHostedClaimAuthoritative &&
              checkoutSession.metadataJson?.checkoutUrlRequested === true)
        )

        if (conflictingCheckoutSession) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Conflicting billing checkout session record."),
              operation: "createCheckoutSessionRecord",
            })
          )
        }

        const record = createCheckoutSessionRecord(input, now())

        checkoutSessions.push(record)

        return record
      }),
    claimPendingCheckoutSessionRecordEffect: (input) =>
      Effect.gen(function* () {
        if (!hasValidCheckoutSessionTextFields(input)) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Invalid billing checkout session fields."),
              operation: "claimPendingCheckoutSessionRecord",
            })
          )
        }

        if (!hasMatchingBillingCustomer(customers, input)) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Invalid billing checkout session customer."),
              operation: "claimPendingCheckoutSessionRecord",
            })
          )
        }

        const conflictingCheckoutSession = checkoutSessions.find(
          (checkoutSession) =>
            checkoutSession.id === input.id ||
            (input.providerCheckoutSessionId !== null &&
              input.providerCheckoutSessionId !== undefined &&
              checkoutSession.providerCheckoutSessionId === input.providerCheckoutSessionId) ||
            (input.idempotencyKey !== null &&
              input.idempotencyKey !== undefined &&
              checkoutSession.idempotencyKey === input.idempotencyKey) ||
            ((input.status ?? "pending") === "pending" &&
              input.metadataJson?.checkoutUrlRequested === true &&
              checkoutSession.organizationId === input.organizationId &&
              checkoutSession.status === "pending" &&
              checkoutSession.pendingHostedClaimAuthoritative &&
              checkoutSession.metadataJson?.checkoutUrlRequested === true)
        )

        if (conflictingCheckoutSession) {
          const pendingCheckoutSession = findPendingCheckoutSessionForOrganization(
            checkoutSessions,
            input
          )

          if (pendingCheckoutSession) {
            return { checkoutSession: pendingCheckoutSession, created: false }
          }

          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Conflicting billing checkout session claim."),
              operation: "claimPendingCheckoutSessionRecord",
            })
          )
        }

        const checkoutSession = createCheckoutSessionRecord(input, now())

        checkoutSessions.push(checkoutSession)

        return { checkoutSession, created: true }
      }),
    claimCheckoutSessionProviderAttemptEffect: (input) =>
      Effect.sync(() => {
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
          return null
        }

        const updated = {
          ...existing,
          errorSummary: null,
          providerAttemptStartedAt: input.attemptedAt,
          updatedAt: now(),
        } satisfies BillingCheckoutSessionRecord

        checkoutSessions[index] = updated

        return updated
      }),
    attachCheckoutSessionProviderEffect: (input) =>
      Effect.gen(function* () {
        const index = checkoutSessions.findIndex(
          (checkoutSession) =>
            checkoutSession.id === input.checkoutSessionId &&
            checkoutSession.organizationId === input.organizationId &&
            checkoutSession.status === "pending"
        )
        const existing = checkoutSessions[index]

        if (!existing) {
          return null
        }

        if (input.providerCheckoutSessionId.trim().length === 0) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Invalid billing checkout session provider attachment."),
              operation: "attachCheckoutSessionProvider",
            })
          )
        }

        const conflictingCheckoutSession = checkoutSessions.find(
          (checkoutSession) =>
            checkoutSession.id !== existing.id &&
            checkoutSession.providerCheckoutSessionId === input.providerCheckoutSessionId
        )

        if (conflictingCheckoutSession) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Conflicting billing checkout session provider attachment."),
              operation: "attachCheckoutSessionProvider",
            })
          )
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

        return updated
      }),
    findBillingCustomerByIdEffect: (input) =>
      Effect.sync(() => customers.find((record) => record.id === input.billingCustomerId) ?? null),
    findBillingCustomerByOrganizationEffect: (input) =>
      Effect.sync(
        () =>
          customers
            .filter(
              (record) =>
                record.organizationId === input.organizationId &&
                record.status === (input.status ?? "active")
            )
            .sort(compareBillingCustomers)[0] ?? null
      ),
    findBillingCustomerByProviderEffect: (input) =>
      Effect.sync(
        () =>
          customers.find(
            (record) =>
              record.providerCustomerId === input.providerCustomerId &&
              record.status === (input.status ?? "active")
          ) ?? null
      ),
    findBillingSubscriptionByOrganizationEffect: (input) =>
      Effect.sync(
        () =>
          subscriptions
            .filter((record) => record.organizationId === input.organizationId)
            .sort(compareBillingSubscriptions)[0] ?? null
      ),
    findBillingSubscriptionByProviderEffect: (input) =>
      Effect.sync(
        () =>
          subscriptions.find(
            (record) => record.providerSubscriptionId === input.providerSubscriptionId
          ) ?? null
      ),
    findCheckoutSessionByIdEffect: (input) =>
      Effect.sync(
        () =>
          checkoutSessions.find(
            (record) =>
              record.id === input.checkoutSessionId &&
              record.organizationId === input.organizationId
          ) ?? null
      ),
    findPendingCheckoutSessionByOrganizationEffect: (input) =>
      Effect.sync(() => findPendingCheckoutSessionForOrganization(checkoutSessions, input) ?? null),
    markCheckoutSessionCompletedEffect: (input) =>
      Effect.gen(function* () {
        const index = checkoutSessions.findIndex(
          (record) =>
            record.id === input.checkoutSessionId &&
            record.organizationId === input.organizationId &&
            record.status === "pending"
        )
        const existing = checkoutSessions[index]

        if (!existing) {
          return null
        }

        const conflictingCheckoutSession = checkoutSessions.find(
          (checkoutSession) =>
            checkoutSession.id !== existing.id &&
            input.providerCheckoutSessionId !== null &&
            input.providerCheckoutSessionId !== undefined &&
            checkoutSession.providerCheckoutSessionId === input.providerCheckoutSessionId
        )

        if (conflictingCheckoutSession) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Conflicting billing checkout session provider completion."),
              operation: "markCheckoutSessionCompleted",
            })
          )
        }

        const updated = {
          ...existing,
          completedAt: input.completedAt,
          errorSummary: null,
          metadataJson:
            input.metadataJson === undefined ? existing.metadataJson : input.metadataJson,
          providerAttemptStartedAt: null,
          providerCheckoutSessionId:
            input.providerCheckoutSessionId === undefined
              ? existing.providerCheckoutSessionId
              : input.providerCheckoutSessionId,
          status: "completed",
          updatedAt: now(),
        } satisfies BillingCheckoutSessionRecord

        checkoutSessions[index] = updated

        return updated
      }),
    releaseCheckoutSessionProviderAttemptEffect: (input) =>
      Effect.sync(() => {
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
          return null
        }

        const updated = {
          ...existing,
          errorSummary: input.errorSummary,
          providerAttemptStartedAt: null,
          updatedAt: now(),
        } satisfies BillingCheckoutSessionRecord

        checkoutSessions[index] = updated

        return updated
      }),
    upsertSubscriptionSnapshotEffect: (input) =>
      Effect.gen(function* () {
        if (!hasValidBillingSubscriptionProviderIdentifiers(input)) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Invalid billing subscription provider identifiers."),
              operation: "upsertSubscriptionSnapshot",
            })
          )
        }

        const index = subscriptions.findIndex(
          (record) => record.providerSubscriptionId === input.providerSubscriptionId
        )
        const existing = subscriptions[index]
        const conflictingSubscriptionId = subscriptions.find(
          (record) =>
            record.id === input.id && record.providerSubscriptionId !== input.providerSubscriptionId
        )

        if (
          conflictingSubscriptionId ||
          (existing && existing.organizationId !== input.organizationId)
        ) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Conflicting billing subscription organization."),
              operation: "upsertSubscriptionSnapshot",
            })
          )
        }

        if (
          input.billingCustomerId !== undefined &&
          input.billingCustomerId !== null &&
          !hasBillingCustomer(customers, input.billingCustomerId)
        ) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Billing subscription customer does not exist."),
              operation: "upsertSubscriptionSnapshot",
            })
          )
        }

        const record = createBillingSubscriptionRecord(input, existing, now())

        if (!hasValidBillingSubscriptionPeriods(record)) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Invalid billing subscription period."),
              operation: "upsertSubscriptionSnapshot",
            })
          )
        }

        if (existing) {
          subscriptions[index] = record
        } else {
          subscriptions.push(record)
        }

        return record
      }),
  }
}

function hasValidCheckoutSessionTextFields(input: CreateCheckoutSessionRecordInput): boolean {
  return (
    input.successUrl.trim().length > 0 &&
    input.cancelUrl.trim().length > 0 &&
    (input.idempotencyKey === null ||
      input.idempotencyKey === undefined ||
      input.idempotencyKey.trim().length > 0) &&
    (input.providerCheckoutSessionId === null ||
      input.providerCheckoutSessionId === undefined ||
      input.providerCheckoutSessionId.trim().length > 0)
  )
}

function hasMatchingBillingCustomer(
  customers: readonly BillingCustomerRecord[],
  input: CreateCheckoutSessionRecordInput
): boolean {
  return customers.some(
    (customer) =>
      customer.id === input.billingCustomerId && customer.organizationId === input.organizationId
  )
}

function hasBillingCustomer(
  customers: readonly BillingCustomerRecord[],
  billingCustomerId: string
): boolean {
  return customers.some((customer) => customer.id === billingCustomerId)
}

function hasValidBillingSubscriptionProviderIdentifiers(
  input: UpsertSubscriptionSnapshotRecordInput
): boolean {
  return (
    input.providerSubscriptionId.trim().length > 0 &&
    (input.providerPriceId === null ||
      input.providerPriceId === undefined ||
      input.providerPriceId.trim().length > 0)
  )
}

function hasValidBillingSubscriptionPeriods(record: BillingSubscriptionRecord): boolean {
  return (
    hasValidPeriodPair(record.currentPeriodStart, record.currentPeriodEnd) &&
    hasValidPeriodPair(record.trialStart, record.trialEnd)
  )
}

function hasValidPeriodPair(start: Date | null, end: Date | null): boolean {
  if (start === null || end === null) {
    return start === end
  }

  return end.getTime() > start.getTime()
}

function compareBillingCustomers(
  left: BillingCustomerRecord,
  right: BillingCustomerRecord
): number {
  const updatedAtOrder = right.updatedAt.getTime() - left.updatedAt.getTime()

  return updatedAtOrder !== 0
    ? updatedAtOrder
    : right.createdAt.getTime() - left.createdAt.getTime()
}

function compareBillingSubscriptions(
  left: BillingSubscriptionRecord,
  right: BillingSubscriptionRecord
): number {
  const updatedAtOrder = right.updatedAt.getTime() - left.updatedAt.getTime()

  return updatedAtOrder !== 0
    ? updatedAtOrder
    : right.createdAt.getTime() - left.createdAt.getTime()
}

function comparePendingCheckoutSessions(
  left: BillingCheckoutSessionRecord,
  right: BillingCheckoutSessionRecord
): number {
  const authorityOrder =
    Number(left.pendingHostedClaimAuthoritative) - Number(right.pendingHostedClaimAuthoritative)

  if (authorityOrder !== 0) {
    return authorityOrder
  }

  const createdAtOrder = right.createdAt.getTime() - left.createdAt.getTime()

  return createdAtOrder !== 0 ? createdAtOrder : right.id.localeCompare(left.id)
}

function findPendingCheckoutSessionForOrganization(
  checkoutSessions: readonly BillingCheckoutSessionRecord[],
  input: Pick<CreateCheckoutSessionRecordInput, "organizationId" | "provider">
): BillingCheckoutSessionRecord | undefined {
  return checkoutSessions
    .filter(
      (record) => record.organizationId === input.organizationId && record.status === "pending"
    )
    .sort(comparePendingCheckoutSessions)[0]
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
