import { Effect } from "effect"

import { PaymentsRepositoryError } from "../errors.js"
import type {
  BillingCheckoutSessionRecord,
  BillingCustomerRecord,
  BillingMetadata,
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
  const customers = (options.customers ?? []).map(cloneBillingCustomerRecord)
  const checkoutSessions = (options.checkoutSessions ?? []).map(cloneBillingCheckoutSessionRecord)
  const subscriptions = (options.subscriptions ?? []).map(cloneBillingSubscriptionRecord)

  return {
    createBillingCustomerRecordEffect: (input) =>
      Effect.gen(function* () {
        if (!hasValidBillingCustomerTextFields(input)) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Invalid billing customer fields."),
              operation: "createBillingCustomerRecord",
            })
          )
        }

        const metadataJson = yield* normalizeBillingMetadataEffect(
          input.metadataJson,
          "createBillingCustomerRecord"
        )
        const normalizedInput = { ...input, metadataJson }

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

        const record = cloneBillingCustomerRecord(
          createBillingCustomerRecord(normalizedInput, now())
        )

        customers.push(record)

        return cloneBillingCustomerRecord(record)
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

        const metadataJson = yield* normalizeBillingMetadataEffect(
          input.metadataJson,
          "createCheckoutSessionRecord"
        )
        const normalizedInput = { ...input, metadataJson }

        if (!hasMatchingBillingCustomer(customers, normalizedInput)) {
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
              isHostedCheckoutUrlRequested(normalizedInput.metadataJson) &&
              checkoutSession.organizationId === normalizedInput.organizationId &&
              checkoutSession.status === "pending" &&
              checkoutSession.pendingHostedClaimAuthoritative &&
              isHostedCheckoutUrlRequested(checkoutSession.metadataJson))
        )

        if (conflictingCheckoutSession) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Conflicting billing checkout session record."),
              operation: "createCheckoutSessionRecord",
            })
          )
        }

        const record = cloneBillingCheckoutSessionRecord(
          createCheckoutSessionRecord(normalizedInput, now())
        )

        checkoutSessions.push(record)

        return cloneBillingCheckoutSessionRecord(record)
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

        const metadataJson = yield* normalizeBillingMetadataEffect(
          input.metadataJson,
          "claimPendingCheckoutSessionRecord"
        )
        const normalizedInput = { ...input, metadataJson }

        if (!hasMatchingBillingCustomer(customers, normalizedInput)) {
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
              isHostedCheckoutUrlRequested(normalizedInput.metadataJson) &&
              checkoutSession.organizationId === normalizedInput.organizationId &&
              checkoutSession.status === "pending" &&
              checkoutSession.pendingHostedClaimAuthoritative &&
              isHostedCheckoutUrlRequested(checkoutSession.metadataJson))
        )

        if (conflictingCheckoutSession) {
          const pendingCheckoutSession = findPendingCheckoutSessionForOrganization(
            checkoutSessions,
            normalizedInput
          )

          if (pendingCheckoutSession) {
            return {
              checkoutSession: cloneBillingCheckoutSessionRecord(pendingCheckoutSession),
              created: false,
            }
          }

          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Conflicting billing checkout session claim."),
              operation: "claimPendingCheckoutSessionRecord",
            })
          )
        }

        const checkoutSession = cloneBillingCheckoutSessionRecord(
          createCheckoutSessionRecord(normalizedInput, now())
        )

        checkoutSessions.push(checkoutSession)

        return {
          checkoutSession: cloneBillingCheckoutSessionRecord(checkoutSession),
          created: true,
        }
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

        const updated = cloneBillingCheckoutSessionRecord({
          ...existing,
          errorSummary: null,
          providerAttemptStartedAt: input.attemptedAt,
          updatedAt: now(),
        } satisfies BillingCheckoutSessionRecord)

        checkoutSessions[index] = updated

        return cloneBillingCheckoutSessionRecord(updated)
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

        const updated = cloneBillingCheckoutSessionRecord({
          ...existing,
          errorSummary: null,
          expiresAt: input.expiresAt === undefined ? existing.expiresAt : input.expiresAt,
          providerAttemptStartedAt: null,
          providerCheckoutSessionId: input.providerCheckoutSessionId,
          updatedAt: now(),
        } satisfies BillingCheckoutSessionRecord)

        checkoutSessions[index] = updated

        return cloneBillingCheckoutSessionRecord(updated)
      }),
    findBillingCustomerByIdEffect: (input) =>
      Effect.sync(() => {
        const record = customers.find((candidate) => candidate.id === input.billingCustomerId)

        return record ? cloneBillingCustomerRecord(record) : null
      }),
    findBillingCustomerByOrganizationEffect: (input) =>
      Effect.sync(() => {
        const record = customers
          .filter(
            (candidate) =>
              candidate.organizationId === input.organizationId &&
              candidate.status === (input.status ?? "active")
          )
          .sort(compareBillingCustomers)[0]

        return record ? cloneBillingCustomerRecord(record) : null
      }),
    findBillingCustomerByProviderEffect: (input) =>
      Effect.sync(() => {
        const record = customers.find(
          (candidate) =>
            candidate.providerCustomerId === input.providerCustomerId &&
            candidate.status === (input.status ?? "active")
        )

        return record ? cloneBillingCustomerRecord(record) : null
      }),
    findBillingSubscriptionByOrganizationEffect: (input) =>
      Effect.sync(() => {
        const record = subscriptions
          .filter((candidate) => candidate.organizationId === input.organizationId)
          .sort(compareBillingSubscriptions)[0]

        return record ? cloneBillingSubscriptionRecord(record) : null
      }),
    findBillingSubscriptionByProviderEffect: (input) =>
      Effect.sync(() => {
        const record = subscriptions.find(
          (candidate) => candidate.providerSubscriptionId === input.providerSubscriptionId
        )

        return record ? cloneBillingSubscriptionRecord(record) : null
      }),
    findCheckoutSessionByIdEffect: (input) =>
      Effect.sync(() => {
        const record = checkoutSessions.find(
          (candidate) =>
            candidate.id === input.checkoutSessionId &&
            candidate.organizationId === input.organizationId
        )

        return record ? cloneBillingCheckoutSessionRecord(record) : null
      }),
    findPendingCheckoutSessionByOrganizationEffect: (input) =>
      Effect.sync(() => {
        const record = findPendingCheckoutSessionForOrganization(checkoutSessions, input)

        return record ? cloneBillingCheckoutSessionRecord(record) : null
      }),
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

        if (input.providerCheckoutSessionId?.trim().length === 0) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Invalid billing checkout session provider completion."),
              operation: "markCheckoutSessionCompleted",
            })
          )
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

        const metadataJson = yield* normalizeBillingMetadataEffect(
          input.metadataJson,
          "markCheckoutSessionCompleted"
        )

        const updated = cloneBillingCheckoutSessionRecord({
          ...existing,
          completedAt: input.completedAt,
          errorSummary: null,
          metadataJson: metadataJson === undefined ? existing.metadataJson : metadataJson,
          providerCheckoutSessionId:
            input.providerCheckoutSessionId === undefined
              ? existing.providerCheckoutSessionId
              : input.providerCheckoutSessionId,
          status: "completed",
          updatedAt: now(),
        } satisfies BillingCheckoutSessionRecord)

        checkoutSessions[index] = updated

        return cloneBillingCheckoutSessionRecord(updated)
      }),
    releaseCheckoutSessionProviderAttemptEffect: (input) =>
      Effect.gen(function* () {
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

        if (input.errorSummary.trim().length === 0) {
          return yield* Effect.fail(
            new PaymentsRepositoryError({
              cause: new Error("Invalid billing checkout session provider error summary."),
              operation: "releaseCheckoutSessionProviderAttempt",
            })
          )
        }

        const updated = cloneBillingCheckoutSessionRecord({
          ...existing,
          errorSummary: input.errorSummary,
          providerAttemptStartedAt: null,
          updatedAt: now(),
        } satisfies BillingCheckoutSessionRecord)

        checkoutSessions[index] = updated

        return cloneBillingCheckoutSessionRecord(updated)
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

        const metadataJson = yield* normalizeBillingMetadataEffect(
          input.metadataJson,
          "upsertSubscriptionSnapshot"
        )
        const normalizedInput = { ...input, metadataJson }

        const record = cloneBillingSubscriptionRecord(
          createBillingSubscriptionRecord(normalizedInput, existing, now())
        )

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

        return cloneBillingSubscriptionRecord(record)
      }),
  }
}

function hasValidBillingCustomerTextFields(input: CreateBillingCustomerRecordInput): boolean {
  return (
    input.providerCustomerId.trim().length > 0 &&
    (input.email === null || input.email === undefined || input.email.trim().length > 0) &&
    (input.name === null || input.name === undefined || input.name.trim().length > 0)
  )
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

function isHostedCheckoutUrlRequested(metadataJson: BillingMetadata | null | undefined): boolean {
  const value = metadataJson?.checkoutUrlRequested

  return value === true || value === "true"
}

function normalizeBillingMetadataEffect(
  metadataJson: BillingMetadata | null | undefined,
  operation: string
): Effect.Effect<BillingMetadata | null | undefined, PaymentsRepositoryError> {
  if (metadataJson === null || metadataJson === undefined) {
    return Effect.succeed(metadataJson)
  }

  return Effect.try({
    try: () => {
      const serializeJson: (value: unknown) => string | undefined = JSON.stringify
      const serialized = serializeJson(metadataJson)

      if (serialized === undefined) {
        throw new TypeError("Billing metadata is not JSON serializable.")
      }

      const normalized: unknown = JSON.parse(serialized)

      if (!isBillingMetadata(normalized)) {
        throw new TypeError("Billing metadata must serialize to a JSON object.")
      }

      return normalized
    },
    catch: (cause) => new PaymentsRepositoryError({ cause, operation }),
  })
}

function isBillingMetadata(value: unknown): value is BillingMetadata {
  return typeof value === "object" && value !== null && !Array.isArray(value)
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

function cloneBillingCustomerRecord(record: BillingCustomerRecord): BillingCustomerRecord {
  return {
    ...structuredClone(record),
    createdAt: cloneDate(record.createdAt),
    updatedAt: cloneDate(record.updatedAt),
  }
}

function cloneBillingCheckoutSessionRecord(
  record: BillingCheckoutSessionRecord
): BillingCheckoutSessionRecord {
  return {
    ...structuredClone(record),
    completedAt: cloneNullableDate(record.completedAt),
    createdAt: cloneDate(record.createdAt),
    expiresAt: cloneNullableDate(record.expiresAt),
    providerAttemptStartedAt: cloneNullableDate(record.providerAttemptStartedAt),
    updatedAt: cloneDate(record.updatedAt),
  }
}

function cloneBillingSubscriptionRecord(
  record: BillingSubscriptionRecord
): BillingSubscriptionRecord {
  return {
    ...structuredClone(record),
    canceledAt: cloneNullableDate(record.canceledAt),
    createdAt: cloneDate(record.createdAt),
    currentPeriodEnd: cloneNullableDate(record.currentPeriodEnd),
    currentPeriodStart: cloneNullableDate(record.currentPeriodStart),
    trialEnd: cloneNullableDate(record.trialEnd),
    trialStart: cloneNullableDate(record.trialStart),
    updatedAt: cloneDate(record.updatedAt),
  }
}

function cloneDate(date: Date): Date {
  return new Date(date.getTime())
}

function cloneNullableDate(date: Date | null): Date | null {
  return date === null ? null : cloneDate(date)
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
