import { and, desc, eq, type InferSelectModel } from "drizzle-orm"
import { Effect } from "effect"

import {
  billingCheckoutSession,
  billingCustomer,
  billingSubscription,
  type BillingCustomerStatus,
  type BillingMetadata,
  type BillingProvider,
} from "@repo/db/schema"
import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"

import { PaymentsRepositoryError } from "./errors.js"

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

export type FindBillingSubscriptionByOrganizationRecordInput = {
  readonly organizationId: string
  readonly provider: BillingProvider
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

export type MarkCheckoutSessionCompletedRecordInput = {
  readonly checkoutSessionId: string
  readonly completedAt: Date
  readonly metadataJson?: BillingMetadata | null
  readonly organizationId: string
  readonly providerCheckoutSessionId?: string | null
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
  readonly findBillingCustomerByOrganizationEffect: (
    input: FindBillingCustomerByOrganizationRecordInput
  ) => Effect.Effect<BillingCustomerRecord | null, PaymentsRepositoryError>
  readonly findBillingSubscriptionByOrganizationEffect: (
    input: FindBillingSubscriptionByOrganizationRecordInput
  ) => Effect.Effect<BillingSubscriptionRecord | null, PaymentsRepositoryError>
  readonly markCheckoutSessionCompletedEffect: (
    input: MarkCheckoutSessionCompletedRecordInput
  ) => Effect.Effect<BillingCheckoutSessionRecord | null, PaymentsRepositoryError>
  readonly upsertSubscriptionSnapshotEffect: (
    input: UpsertSubscriptionSnapshotRecordInput
  ) => Effect.Effect<BillingSubscriptionRecord, PaymentsRepositoryError>
}

export function createDrizzlePaymentsRepository(
  database: DatabaseRepositoryExecutor
): PaymentsRepository {
  const createBillingCustomerRecordEffect = Effect.fn("payments.repository.createCustomer")(
    function* (input: CreateBillingCustomerRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () => database.insert(billingCustomer).values(input).returning(),
        catch: (cause) =>
          new PaymentsRepositoryError({
            cause,
            operation: "createBillingCustomerRecord",
          }),
      })

      return yield* requireSingleRecord(rows, {
        message: "Billing customer insert did not return a row.",
        operation: "createBillingCustomerRecord",
      })
    }
  )

  const findBillingCustomerByOrganizationEffect = Effect.fn(
    "payments.repository.findCustomerByOrganization"
  )(function* (input: FindBillingCustomerByOrganizationRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(billingCustomer)
          .where(
            and(
              eq(billingCustomer.organizationId, input.organizationId),
              eq(billingCustomer.provider, input.provider),
              eq(billingCustomer.status, input.status ?? "active")
            )
          )
          .orderBy(desc(billingCustomer.updatedAt), desc(billingCustomer.createdAt))
          .limit(1),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "findBillingCustomerByOrganization",
        }),
    })

    return rows[0] ?? null
  })

  const findBillingSubscriptionByOrganizationEffect = Effect.fn(
    "payments.repository.findSubscriptionByOrganization"
  )(function* (input: FindBillingSubscriptionByOrganizationRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(billingSubscription)
          .where(
            and(
              eq(billingSubscription.organizationId, input.organizationId),
              eq(billingSubscription.provider, input.provider)
            )
          )
          .orderBy(desc(billingSubscription.updatedAt), desc(billingSubscription.createdAt))
          .limit(1),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "findBillingSubscriptionByOrganization",
        }),
    })

    return rows[0] ?? null
  })

  const createCheckoutSessionRecordEffect = Effect.fn("payments.repository.createCheckoutSession")(
    function* (input: CreateCheckoutSessionRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () => database.insert(billingCheckoutSession).values(input).returning(),
        catch: (cause) =>
          new PaymentsRepositoryError({
            cause,
            operation: "createCheckoutSessionRecord",
          }),
      })

      return yield* requireSingleRecord(rows, {
        message: "Billing checkout session insert did not return a row.",
        operation: "createCheckoutSessionRecord",
      })
    }
  )

  const markCheckoutSessionCompletedEffect = Effect.fn(
    "payments.repository.markCheckoutSessionCompleted"
  )(function* (input: MarkCheckoutSessionCompletedRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(billingCheckoutSession)
          .set(createCompletedCheckoutSessionValues(input))
          .where(
            and(
              eq(billingCheckoutSession.id, input.checkoutSessionId),
              eq(billingCheckoutSession.organizationId, input.organizationId)
            )
          )
          .returning(),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "markCheckoutSessionCompleted",
        }),
    })

    return rows[0] ?? null
  })

  const upsertSubscriptionSnapshotEffect = Effect.fn("payments.repository.upsertSubscription")(
    function* (input: UpsertSubscriptionSnapshotRecordInput) {
      const values = createSubscriptionSnapshotValues(input)
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .insert(billingSubscription)
            .values(values)
            .onConflictDoUpdate({
              set: {
                billingCustomerId: values.billingCustomerId,
                cancelAtPeriodEnd: values.cancelAtPeriodEnd,
                canceledAt: values.canceledAt,
                currentPeriodEnd: values.currentPeriodEnd,
                currentPeriodStart: values.currentPeriodStart,
                metadataJson: values.metadataJson,
                organizationId: values.organizationId,
                providerPriceId: values.providerPriceId,
                status: values.status,
                trialEnd: values.trialEnd,
                trialStart: values.trialStart,
              },
              target: [billingSubscription.provider, billingSubscription.providerSubscriptionId],
            })
            .returning(),
        catch: (cause) =>
          new PaymentsRepositoryError({
            cause,
            operation: "upsertSubscriptionSnapshot",
          }),
      })

      return yield* requireSingleRecord(rows, {
        message: "Billing subscription upsert did not return a row.",
        operation: "upsertSubscriptionSnapshot",
      })
    }
  )

  return {
    createBillingCustomerRecordEffect,
    createCheckoutSessionRecordEffect,
    findBillingCustomerByOrganizationEffect,
    findBillingSubscriptionByOrganizationEffect,
    markCheckoutSessionCompletedEffect,
    upsertSubscriptionSnapshotEffect,
  }
}

export const createDefaultPaymentsRepositoryEffect = Effect.fn("payments.repository.createDefault")(
  function* () {
    const { db } = yield* Effect.tryPromise({
      try: () => import("@repo/db/client"),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "createDefaultPaymentsRepository",
        }),
    })

    return createDrizzlePaymentsRepository(db)
  }
)

function createCompletedCheckoutSessionValues(input: MarkCheckoutSessionCompletedRecordInput) {
  const values: Partial<typeof billingCheckoutSession.$inferInsert> = {
    completedAt: input.completedAt,
    errorSummary: null,
    status: "completed",
  }

  if (input.metadataJson !== undefined) {
    values.metadataJson = input.metadataJson
  }

  if (input.providerCheckoutSessionId !== undefined) {
    values.providerCheckoutSessionId = input.providerCheckoutSessionId
  }

  return values
}

function createSubscriptionSnapshotValues(input: UpsertSubscriptionSnapshotRecordInput) {
  return {
    billingCustomerId: input.billingCustomerId,
    cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? false,
    canceledAt: input.canceledAt,
    currentPeriodEnd: input.currentPeriodEnd,
    currentPeriodStart: input.currentPeriodStart,
    id: input.id,
    metadataJson: input.metadataJson,
    organizationId: input.organizationId,
    provider: input.provider,
    providerPriceId: input.providerPriceId,
    providerSubscriptionId: input.providerSubscriptionId,
    status: input.status,
    trialEnd: input.trialEnd,
    trialStart: input.trialStart,
  } satisfies typeof billingSubscription.$inferInsert
}

function requireSingleRecord<T>(
  rows: readonly T[],
  args: {
    readonly message: string
    readonly operation: string
  }
): Effect.Effect<T, PaymentsRepositoryError> {
  const row = rows[0]

  if (!row) {
    return Effect.fail(
      new PaymentsRepositoryError({
        cause: new Error(args.message),
        operation: args.operation,
      })
    )
  }

  return Effect.succeed(row)
}
