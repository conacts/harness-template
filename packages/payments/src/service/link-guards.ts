import { Effect } from "effect"

import { PaymentsLinkMismatchError, PaymentsNotFoundError } from "../errors.js"
import type { PaymentsRepository } from "../repository/index.js"

type BillingCustomerReader = Pick<PaymentsRepository, "findBillingCustomerByIdEffect">
type BillingSubscriptionReader = Pick<PaymentsRepository, "findBillingSubscriptionByProviderEffect">

export const ensureBillingCustomerBelongsToOrganizationEffect = Effect.fn(
  "payments.service.ensureCustomerBelongsToOrganization"
)(function* (
  repository: BillingCustomerReader,
  input: {
    readonly billingCustomerId: string
    readonly expectedOrganizationId: string
    readonly expectedProvider: "stripe"
  }
) {
  const customer = yield* repository.findBillingCustomerByIdEffect({
    billingCustomerId: input.billingCustomerId,
  })

  if (!customer) {
    return yield* Effect.fail(
      new PaymentsNotFoundError({
        resourceId: input.billingCustomerId,
        resourceType: "billing_customer",
      })
    )
  }

  if (
    customer.organizationId !== input.expectedOrganizationId ||
    customer.provider !== input.expectedProvider
  ) {
    return yield* Effect.fail(
      new PaymentsLinkMismatchError({
        leftResourceId: input.billingCustomerId,
        leftResourceType: "billing_customer",
        rightResourceId: input.expectedOrganizationId,
        rightResourceType: "organization",
      })
    )
  }

  return customer
})

export const ensureProviderSubscriptionBelongsToOrganizationEffect = Effect.fn(
  "payments.service.ensureProviderSubscriptionBelongsToOrganization"
)(function* (
  repository: BillingSubscriptionReader,
  input: {
    readonly expectedOrganizationId: string
    readonly provider: "stripe"
    readonly providerSubscriptionId: string
  }
) {
  const existing = yield* repository.findBillingSubscriptionByProviderEffect({
    provider: input.provider,
    providerSubscriptionId: input.providerSubscriptionId,
  })

  if (existing && existing.organizationId !== input.expectedOrganizationId) {
    return yield* Effect.fail(
      new PaymentsLinkMismatchError({
        leftResourceId: input.providerSubscriptionId,
        leftResourceType: "provider_subscription",
        rightResourceId: input.expectedOrganizationId,
        rightResourceType: "organization",
      })
    )
  }

  return existing ?? null
})
