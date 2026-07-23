import { and, asc, desc, eq, isNull, lt, or } from "drizzle-orm"
import { Effect } from "effect"

import { billingCheckoutSession, billingCustomer, billingSubscription } from "@repo/db/schema"
import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"

import { PaymentsRepositoryError } from "../errors.js"
import {
  createAttachedCheckoutSessionProviderValues,
  createClaimedCheckoutSessionProviderAttemptValues,
  createCompletedCheckoutSessionValues,
  createReleasedCheckoutSessionProviderAttemptValues,
  createSubscriptionSnapshotValues,
  createSubscriptionSnapshotUpdateValues,
  requireSingleRecord,
} from "./helpers.js"
import type {
  AttachCheckoutSessionProviderRecordInput,
  ClaimCheckoutSessionProviderAttemptRecordInput,
  ClaimPendingCheckoutSessionRecordResult,
  CreateBillingCustomerRecordInput,
  CreateCheckoutSessionRecordInput,
  FindBillingCheckoutSessionByIdRecordInput,
  FindBillingCustomerByIdRecordInput,
  FindBillingCustomerByOrganizationRecordInput,
  FindBillingCustomerByProviderRecordInput,
  FindBillingSubscriptionByOrganizationRecordInput,
  FindBillingSubscriptionByProviderRecordInput,
  FindPendingCheckoutSessionByOrganizationRecordInput,
  MarkCheckoutSessionCompletedRecordInput,
  PaymentsRepository,
  ReleaseCheckoutSessionProviderAttemptRecordInput,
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

  const findBillingCustomerByIdEffect = Effect.fn("payments.repository.findCustomerById")(
    function* (input: FindBillingCustomerByIdRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(billingCustomer)
            .where(eq(billingCustomer.id, input.billingCustomerId))
            .limit(1),
        catch: (cause) =>
          new PaymentsRepositoryError({
            cause,
            operation: "findBillingCustomerById",
          }),
      })

      return rows[0] ?? null
    }
  )

  const findBillingCustomerByProviderEffect = Effect.fn(
    "payments.repository.findCustomerByProvider"
  )(function* (input: FindBillingCustomerByProviderRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(billingCustomer)
          .where(
            and(
              eq(billingCustomer.provider, input.provider),
              eq(billingCustomer.providerCustomerId, input.providerCustomerId),
              eq(billingCustomer.status, input.status ?? "active")
            )
          )
          .limit(1),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "findBillingCustomerByProvider",
        }),
    })

    return rows[0] ?? null
  })

  const findCheckoutSessionByIdEffect = Effect.fn("payments.repository.findCheckoutSessionById")(
    function* (input: FindBillingCheckoutSessionByIdRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(billingCheckoutSession)
            .where(
              and(
                eq(billingCheckoutSession.id, input.checkoutSessionId),
                eq(billingCheckoutSession.organizationId, input.organizationId)
              )
            )
            .limit(1),
        catch: (cause) =>
          new PaymentsRepositoryError({
            cause,
            operation: "findCheckoutSessionById",
          }),
      })

      return rows[0] ?? null
    }
  )

  const findPendingCheckoutSessionByOrganizationEffect = Effect.fn(
    "payments.repository.findPendingCheckoutSessionByOrganization"
  )(function* (input: FindPendingCheckoutSessionByOrganizationRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(billingCheckoutSession)
          .where(
            and(
              eq(billingCheckoutSession.organizationId, input.organizationId),
              eq(billingCheckoutSession.provider, input.provider),
              eq(billingCheckoutSession.status, "pending")
            )
          )
          .orderBy(
            asc(billingCheckoutSession.pendingHostedClaimAuthoritative),
            desc(billingCheckoutSession.createdAt),
            desc(billingCheckoutSession.id)
          )
          .limit(1),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "findPendingCheckoutSessionByOrganization",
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

  const findBillingSubscriptionByProviderEffect = Effect.fn(
    "payments.repository.findSubscriptionByProvider"
  )(function* (input: FindBillingSubscriptionByProviderRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(billingSubscription)
          .where(
            and(
              eq(billingSubscription.provider, input.provider),
              eq(billingSubscription.providerSubscriptionId, input.providerSubscriptionId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "findBillingSubscriptionByProvider",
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

  const claimPendingCheckoutSessionRecordEffect = Effect.fn(
    "payments.repository.claimPendingCheckoutSession"
  )(function* (input: CreateCheckoutSessionRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database.insert(billingCheckoutSession).values(input).onConflictDoNothing().returning(),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "claimPendingCheckoutSessionRecord",
        }),
    })
    const createdCheckoutSession = rows[0]

    if (createdCheckoutSession) {
      return {
        checkoutSession: createdCheckoutSession,
        created: true,
      } satisfies ClaimPendingCheckoutSessionRecordResult
    }

    const checkoutSession = yield* findPendingCheckoutSessionByOrganizationEffect({
      organizationId: input.organizationId,
      provider: input.provider,
    })

    if (!checkoutSession) {
      return yield* Effect.fail(
        new PaymentsRepositoryError({
          cause: new Error(
            "Checkout intent claim conflicted without an authoritative pending session."
          ),
          operation: "claimPendingCheckoutSessionRecord",
        })
      )
    }

    return {
      checkoutSession,
      created: false,
    } satisfies ClaimPendingCheckoutSessionRecordResult
  })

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
              eq(billingCheckoutSession.organizationId, input.organizationId),
              eq(billingCheckoutSession.status, "pending")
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

  const attachCheckoutSessionProviderEffect = Effect.fn(
    "payments.repository.attachCheckoutSessionProvider"
  )(function* (input: AttachCheckoutSessionProviderRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(billingCheckoutSession)
          .set(createAttachedCheckoutSessionProviderValues(input))
          .where(
            and(
              eq(billingCheckoutSession.id, input.checkoutSessionId),
              eq(billingCheckoutSession.organizationId, input.organizationId),
              eq(billingCheckoutSession.status, "pending")
            )
          )
          .returning(),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "attachCheckoutSessionProvider",
        }),
    })

    return rows[0] ?? null
  })

  const upsertSubscriptionSnapshotEffect = Effect.fn("payments.repository.upsertSubscription")(
    function* (input: UpsertSubscriptionSnapshotRecordInput) {
      const values = createSubscriptionSnapshotValues(input)
      const updateValues = createSubscriptionSnapshotUpdateValues(input)
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .insert(billingSubscription)
            .values(values)
            .onConflictDoUpdate({
              set: updateValues,
              setWhere: eq(billingSubscription.organizationId, input.organizationId),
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

  const claimCheckoutSessionProviderAttemptEffect = Effect.fn(
    "payments.repository.claimCheckoutSessionProviderAttempt"
  )(function* (input: ClaimCheckoutSessionProviderAttemptRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(billingCheckoutSession)
          .set(createClaimedCheckoutSessionProviderAttemptValues(input))
          .where(
            and(
              eq(billingCheckoutSession.id, input.checkoutSessionId),
              eq(billingCheckoutSession.organizationId, input.organizationId),
              eq(billingCheckoutSession.status, "pending"),
              isNull(billingCheckoutSession.providerCheckoutSessionId),
              or(
                isNull(billingCheckoutSession.providerAttemptStartedAt),
                lt(billingCheckoutSession.providerAttemptStartedAt, input.retryBefore)
              )
            )
          )
          .returning(),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "claimCheckoutSessionProviderAttempt",
        }),
    })

    return rows[0] ?? null
  })

  const releaseCheckoutSessionProviderAttemptEffect = Effect.fn(
    "payments.repository.releaseCheckoutSessionProviderAttempt"
  )(function* (input: ReleaseCheckoutSessionProviderAttemptRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(billingCheckoutSession)
          .set(createReleasedCheckoutSessionProviderAttemptValues(input))
          .where(
            and(
              eq(billingCheckoutSession.id, input.checkoutSessionId),
              eq(billingCheckoutSession.organizationId, input.organizationId),
              eq(billingCheckoutSession.status, "pending"),
              eq(billingCheckoutSession.providerAttemptStartedAt, input.attemptedAt),
              isNull(billingCheckoutSession.providerCheckoutSessionId)
            )
          )
          .returning(),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "releaseCheckoutSessionProviderAttempt",
        }),
    })

    return rows[0] ?? null
  })

  return {
    attachCheckoutSessionProviderEffect,
    claimCheckoutSessionProviderAttemptEffect,
    claimPendingCheckoutSessionRecordEffect,
    createBillingCustomerRecordEffect,
    createCheckoutSessionRecordEffect,
    findBillingCustomerByIdEffect,
    findBillingCustomerByOrganizationEffect,
    findBillingCustomerByProviderEffect,
    findBillingSubscriptionByProviderEffect,
    findBillingSubscriptionByOrganizationEffect,
    findCheckoutSessionByIdEffect,
    findPendingCheckoutSessionByOrganizationEffect,
    markCheckoutSessionCompletedEffect,
    releaseCheckoutSessionProviderAttemptEffect,
    upsertSubscriptionSnapshotEffect,
  }
}
