import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { organization } from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { createDrizzlePaymentsRepository, type PaymentsRepository } from "./repository.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: PaymentsRepository

const createdBillingCheckoutSessionIds: string[] = []
const createdBillingCustomerIds: string[] = []
const createdBillingSubscriptionIds: string[] = []
const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  repository = createDrizzlePaymentsRepository(dbClient.db)

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    billingCheckoutSessionIds: createdBillingCheckoutSessionIds,
    billingCustomerIds: createdBillingCustomerIds,
    billingSubscriptionIds: createdBillingSubscriptionIds,
    organizationIds: createdOrganizationIds,
  })

  createdBillingCheckoutSessionIds.length = 0
  createdBillingCustomerIds.length = 0
  createdBillingSubscriptionIds.length = 0
  createdOrganizationIds.length = 0
})

describe("Drizzle payments repository", () => {
  it("persists customer, checkout session, and subscription records", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const testOrganization = buildOrganization({
      id: `org_payments_repo_${runId}`,
      slug: `payments-repo-${runId}`,
    })

    createdOrganizationIds.push(testOrganization.id)

    await dbClient.db.insert(organization).values(testOrganization)

    const customer = await Effect.runPromise(
      repository.createBillingCustomerRecordEffect({
        email: "billing@example.com",
        id: `billing_customer_${runId}`,
        metadataJson: { source: "repository-test" },
        name: "Billing Test",
        organizationId: testOrganization.id,
        provider: "stripe",
        providerCustomerId: `cus_${runId}`,
      })
    )
    const foundCustomer = await Effect.runPromise(
      repository.findBillingCustomerByOrganizationEffect({
        organizationId: testOrganization.id,
        provider: "stripe",
      })
    )

    createdBillingCustomerIds.push(customer.id)

    const checkoutSession = await Effect.runPromise(
      repository.createCheckoutSessionRecordEffect({
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        id: `billing_checkout_${runId}`,
        idempotencyKey: `checkout:${testOrganization.id}:${runId}`,
        mode: "subscription",
        organizationId: testOrganization.id,
        provider: "stripe",
        providerCheckoutSessionId: `cs_${runId}`,
        successUrl: "https://example.com/success",
      })
    )
    const completedAt = new Date("2026-05-22T14:00:00.000Z")
    const completedCheckoutSession = await Effect.runPromise(
      repository.markCheckoutSessionCompletedEffect({
        checkoutSessionId: checkoutSession.id,
        completedAt,
        metadataJson: { completedBy: "repository-test" },
        organizationId: testOrganization.id,
      })
    )

    createdBillingCheckoutSessionIds.push(checkoutSession.id)

    const subscription = await Effect.runPromise(
      repository.upsertSubscriptionSnapshotEffect({
        billingCustomerId: customer.id,
        currentPeriodEnd: new Date("2026-07-01T00:00:00.000Z"),
        currentPeriodStart: new Date("2026-06-01T00:00:00.000Z"),
        id: `billing_subscription_${runId}`,
        organizationId: testOrganization.id,
        provider: "stripe",
        providerPriceId: "price_test_123",
        providerSubscriptionId: `sub_${runId}`,
        status: "active",
      })
    )
    const updatedSubscription = await Effect.runPromise(
      repository.upsertSubscriptionSnapshotEffect({
        billingCustomerId: customer.id,
        cancelAtPeriodEnd: true,
        id: `billing_subscription_unused_${runId}`,
        organizationId: testOrganization.id,
        provider: "stripe",
        providerPriceId: "price_test_456",
        providerSubscriptionId: `sub_${runId}`,
        status: "past_due",
      })
    )

    createdBillingSubscriptionIds.push(subscription.id)

    expect(foundCustomer?.id).toBe(customer.id)
    expect(completedCheckoutSession?.status).toBe("completed")
    expect(completedCheckoutSession?.completedAt).toEqual(completedAt)
    expect(completedCheckoutSession?.providerCheckoutSessionId).toBe(
      checkoutSession.providerCheckoutSessionId
    )
    expect(completedCheckoutSession?.metadataJson).toEqual({
      completedBy: "repository-test",
    })
    expect(updatedSubscription.id).toBe(subscription.id)
    expect(updatedSubscription.providerPriceId).toBe("price_test_456")
    expect(updatedSubscription.status).toBe("past_due")
    expect(updatedSubscription.cancelAtPeriodEnd).toBe(true)
  })
})
