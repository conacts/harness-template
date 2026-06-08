import { Effect } from "effect"

import { billingCheckoutSession, billingSubscription } from "@repo/db/schema"

import { PaymentsRepositoryError } from "../errors.js"
import type {
  AttachCheckoutSessionProviderRecordInput,
  MarkCheckoutSessionCompletedRecordInput,
  UpsertSubscriptionSnapshotRecordInput,
} from "./types.js"

export function createAttachedCheckoutSessionProviderValues(
  input: AttachCheckoutSessionProviderRecordInput
) {
  const values: Partial<typeof billingCheckoutSession.$inferInsert> = {
    providerCheckoutSessionId: input.providerCheckoutSessionId,
  }

  if (input.expiresAt !== undefined) {
    values.expiresAt = input.expiresAt
  }

  return values
}

export function createCompletedCheckoutSessionValues(
  input: MarkCheckoutSessionCompletedRecordInput
) {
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

export function createSubscriptionSnapshotValues(input: UpsertSubscriptionSnapshotRecordInput) {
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

export function createSubscriptionSnapshotUpdateValues(
  input: UpsertSubscriptionSnapshotRecordInput
) {
  const values: Partial<typeof billingSubscription.$inferInsert> = {
    status: input.status,
  }

  if (input.billingCustomerId !== undefined) {
    values.billingCustomerId = input.billingCustomerId
  }

  if (input.cancelAtPeriodEnd !== undefined) {
    values.cancelAtPeriodEnd = input.cancelAtPeriodEnd
  }

  if (input.canceledAt !== undefined) {
    values.canceledAt = input.canceledAt
  }

  if (input.currentPeriodEnd !== undefined) {
    values.currentPeriodEnd = input.currentPeriodEnd
  }

  if (input.currentPeriodStart !== undefined) {
    values.currentPeriodStart = input.currentPeriodStart
  }

  if (input.metadataJson !== undefined) {
    values.metadataJson = input.metadataJson
  }

  if (input.providerPriceId !== undefined) {
    values.providerPriceId = input.providerPriceId
  }

  if (input.trialEnd !== undefined) {
    values.trialEnd = input.trialEnd
  }

  if (input.trialStart !== undefined) {
    values.trialStart = input.trialStart
  }

  return values
}

export function requireSingleRecord<T>(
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
