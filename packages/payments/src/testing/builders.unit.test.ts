import { describe, expect, it } from "vitest"

import {
  billingCustomerRecordInputBuilder,
  buildBillingCheckoutSessionRecord,
  buildBillingCustomerRecord,
  buildBillingSubscriptionRecord,
  checkoutSessionRecordInputBuilder,
  subscriptionSnapshotRecordInputBuilder,
} from "./index.js"

describe("payments testing helpers", () => {
  it("builds related billing records", () => {
    const customerInput = billingCustomerRecordInputBuilder()
      .forOrganization("org_demo")
      .providerCustomerId("cus_demo")
      .email("billing@example.test")
      .build()
    const customer = buildBillingCustomerRecord(customerInput)
    const checkoutInput = checkoutSessionRecordInputBuilder().forCustomer(customer).build()
    const subscriptionInput = subscriptionSnapshotRecordInputBuilder()
      .forCustomer(customer)
      .providerSubscriptionId("sub_demo")
      .status("trialing")
      .build()

    expect(customer).toMatchObject({
      email: "billing@example.test",
      organizationId: "org_demo",
      providerCustomerId: "cus_demo",
    })
    expect(buildBillingCheckoutSessionRecord(checkoutInput)).toMatchObject({
      billingCustomerId: customer.id,
      organizationId: customer.organizationId,
      status: "pending",
    })
    expect(buildBillingSubscriptionRecord(subscriptionInput)).toMatchObject({
      billingCustomerId: customer.id,
      organizationId: customer.organizationId,
      providerSubscriptionId: "sub_demo",
      status: "trialing",
    })
  })
})
