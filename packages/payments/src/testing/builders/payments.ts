import type {
  BillingCheckoutSessionRecord,
  BillingSubscriptionRecord,
  CreateBillingCustomerRecordInput,
  CreateCheckoutSessionRecordInput,
  UpsertSubscriptionSnapshotRecordInput,
} from "../../repository/index.js"
import {
  buildCreateBillingCustomerRecordInput,
  buildCreateCheckoutSessionRecordInput,
  buildUpsertSubscriptionSnapshotRecordInput,
} from "../factories/index.js"

export class BillingCustomerRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateBillingCustomerRecordInput>) {}

  static create(
    overrides: Partial<CreateBillingCustomerRecordInput> = {}
  ): BillingCustomerRecordInputBuilder {
    return new BillingCustomerRecordInputBuilder(buildCreateBillingCustomerRecordInput(overrides))
  }

  with(overrides: Partial<CreateBillingCustomerRecordInput>): BillingCustomerRecordInputBuilder {
    return new BillingCustomerRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forOrganization(organizationId: string): BillingCustomerRecordInputBuilder {
    return this.with({ organizationId })
  }

  providerCustomerId(providerCustomerId: string): BillingCustomerRecordInputBuilder {
    return this.with({ providerCustomerId })
  }

  email(email: string | null): BillingCustomerRecordInputBuilder {
    return this.with({ email })
  }

  name(name: string | null): BillingCustomerRecordInputBuilder {
    return this.with({ name })
  }

  build(): CreateBillingCustomerRecordInput {
    return buildCreateBillingCustomerRecordInput(this.value)
  }
}

export class CheckoutSessionRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateCheckoutSessionRecordInput>) {}

  static create(
    overrides: Partial<CreateCheckoutSessionRecordInput> = {}
  ): CheckoutSessionRecordInputBuilder {
    return new CheckoutSessionRecordInputBuilder(buildCreateCheckoutSessionRecordInput(overrides))
  }

  with(overrides: Partial<CreateCheckoutSessionRecordInput>): CheckoutSessionRecordInputBuilder {
    return new CheckoutSessionRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forOrganization(organizationId: string): CheckoutSessionRecordInputBuilder {
    return this.with({ organizationId })
  }

  forCustomer(
    customer: Pick<CreateBillingCustomerRecordInput, "id" | "organizationId">
  ): CheckoutSessionRecordInputBuilder {
    return this.with({
      billingCustomerId: customer.id,
      organizationId: customer.organizationId,
    })
  }

  mode(mode: BillingCheckoutSessionRecord["mode"]): CheckoutSessionRecordInputBuilder {
    return this.with({ mode })
  }

  urls(input: {
    readonly cancelUrl: string
    readonly successUrl: string
  }): CheckoutSessionRecordInputBuilder {
    return this.with(input)
  }

  build(): CreateCheckoutSessionRecordInput {
    return buildCreateCheckoutSessionRecordInput(this.value)
  }
}

export class SubscriptionSnapshotRecordInputBuilder {
  private constructor(private readonly value: Partial<UpsertSubscriptionSnapshotRecordInput>) {}

  static create(
    overrides: Partial<UpsertSubscriptionSnapshotRecordInput> = {}
  ): SubscriptionSnapshotRecordInputBuilder {
    return new SubscriptionSnapshotRecordInputBuilder(
      buildUpsertSubscriptionSnapshotRecordInput(overrides)
    )
  }

  with(
    overrides: Partial<UpsertSubscriptionSnapshotRecordInput>
  ): SubscriptionSnapshotRecordInputBuilder {
    return new SubscriptionSnapshotRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forOrganization(organizationId: string): SubscriptionSnapshotRecordInputBuilder {
    return this.with({ organizationId })
  }

  forCustomer(
    customer: Pick<CreateBillingCustomerRecordInput, "id" | "organizationId">
  ): SubscriptionSnapshotRecordInputBuilder {
    return this.with({
      billingCustomerId: customer.id,
      organizationId: customer.organizationId,
    })
  }

  providerSubscriptionId(providerSubscriptionId: string): SubscriptionSnapshotRecordInputBuilder {
    return this.with({ providerSubscriptionId })
  }

  status(status: BillingSubscriptionRecord["status"]): SubscriptionSnapshotRecordInputBuilder {
    return this.with({ status })
  }

  build(): UpsertSubscriptionSnapshotRecordInput {
    return buildUpsertSubscriptionSnapshotRecordInput(this.value)
  }
}

export function billingCustomerRecordInputBuilder(
  overrides: Partial<CreateBillingCustomerRecordInput> = {}
): BillingCustomerRecordInputBuilder {
  return BillingCustomerRecordInputBuilder.create(overrides)
}

export function checkoutSessionRecordInputBuilder(
  overrides: Partial<CreateCheckoutSessionRecordInput> = {}
): CheckoutSessionRecordInputBuilder {
  return CheckoutSessionRecordInputBuilder.create(overrides)
}

export function subscriptionSnapshotRecordInputBuilder(
  overrides: Partial<UpsertSubscriptionSnapshotRecordInput> = {}
): SubscriptionSnapshotRecordInputBuilder {
  return SubscriptionSnapshotRecordInputBuilder.create(overrides)
}
