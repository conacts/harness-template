import { Effect } from "effect"

import { PaymentsNotFoundError, PaymentsStateError } from "../errors.js"
import type {
  AttachCheckoutSessionProviderRecordInput,
  PaymentsRepository,
} from "../repository/index.js"

export const attachCheckoutSessionProviderEffect = Effect.fn(
  "payments.service.attachCheckoutSessionProvider"
)(function* (repository: PaymentsRepository, input: AttachCheckoutSessionProviderRecordInput) {
  const attached = yield* repository.attachCheckoutSessionProviderEffect(input)

  if (attached) {
    return attached
  }

  const existing = yield* repository.findCheckoutSessionByIdEffect({
    checkoutSessionId: input.checkoutSessionId,
    organizationId: input.organizationId,
  })

  if (!existing) {
    return yield* Effect.fail(
      new PaymentsNotFoundError({
        resourceId: input.checkoutSessionId,
        resourceType: "checkout_session",
      })
    )
  }

  if (
    existing.status === "completed" ||
    (existing.status === "pending" &&
      existing.providerCheckoutSessionId === input.providerCheckoutSessionId)
  ) {
    return existing
  }

  return yield* Effect.fail(
    new PaymentsStateError({
      action: "attach provider checkout session",
      resourceId: input.checkoutSessionId,
      resourceType: "checkout_session",
      status: existing.status,
    })
  )
})
