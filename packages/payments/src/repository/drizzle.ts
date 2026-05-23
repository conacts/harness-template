import { and, desc, eq } from "drizzle-orm"
import { Effect } from "effect"

import { billingCheckoutSession, billingCustomer, billingSubscription } from "@repo/db/schema"
import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"

import { PaymentsRepositoryError } from "../errors.js"
import {
  createCompletedCheckoutSessionValues,
  createSubscriptionSnapshotValues,
  requireSingleRecord,
} from "./helpers.js"
import type {
  CreateBillingCustomerRecordInput,
  CreateCheckoutSessionRecordInput,
  FindBillingCustomerByOrganizationRecordInput,
  FindBillingSubscriptionByOrganizationRecordInput,
  MarkCheckoutSessionCompletedRecordInput,
  PaymentsRepository,
  UpsertSubscriptionSnapshotRecordInput,
} from "./types.js"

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
