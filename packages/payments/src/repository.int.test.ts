import { Cause, Effect, Exit } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { billingCheckoutSession, organization } from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { PaymentsRepositoryError } from "./errors.js"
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
    const foundProviderCustomer = await Effect.runPromise(
      repository.findBillingCustomerByProviderEffect({
        provider: "stripe",
        providerCustomerId: `cus_${runId}`,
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
        successUrl: "https://example.com/success",
      })
    )
    const attachedCheckoutSession = await Effect.runPromise(
      repository.attachCheckoutSessionProviderEffect({
        checkoutSessionId: checkoutSession.id,
        expiresAt: new Date("2026-05-22T14:30:00.000Z"),
        organizationId: testOrganization.id,
        providerCheckoutSessionId: `cs_${runId}`,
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
    expect(foundProviderCustomer?.id).toBe(customer.id)
    expect(attachedCheckoutSession?.providerCheckoutSessionId).toBe(`cs_${runId}`)
    expect(attachedCheckoutSession?.expiresAt).toEqual(new Date("2026-05-22T14:30:00.000Z"))
    expect(completedCheckoutSession?.status).toBe("completed")
    expect(completedCheckoutSession?.completedAt).toEqual(completedAt)
    expect(completedCheckoutSession?.providerCheckoutSessionId).toBe(`cs_${runId}`)
    expect(completedCheckoutSession?.metadataJson).toEqual({
      completedBy: "repository-test",
    })
    expect(updatedSubscription.id).toBe(subscription.id)
    expect(updatedSubscription.providerPriceId).toBe("price_test_456")
    expect(updatedSubscription.status).toBe("past_due")
    expect(updatedSubscription.cancelAtPeriodEnd).toBe(true)
  })

  it("preserves subscription tenant and omitted cancellation fields", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const organizationA = buildOrganization({
      id: `org_payments_repo_a_${runId}`,
      slug: `payments-repo-a-${runId}`,
    })
    const organizationB = buildOrganization({
      id: `org_payments_repo_b_${runId}`,
      slug: `payments-repo-b-${runId}`,
    })

    createdOrganizationIds.push(organizationA.id, organizationB.id)

    await dbClient.db.insert(organization).values([organizationA, organizationB])

    const customer = await Effect.runPromise(
      repository.createBillingCustomerRecordEffect({
        id: `billing_customer_${runId}`,
        organizationId: organizationA.id,
        provider: "stripe",
        providerCustomerId: `cus_${runId}`,
      })
    )
    const subscription = await Effect.runPromise(
      repository.upsertSubscriptionSnapshotEffect({
        billingCustomerId: customer.id,
        cancelAtPeriodEnd: true,
        id: `billing_subscription_${runId}`,
        organizationId: organizationA.id,
        provider: "stripe",
        providerSubscriptionId: `sub_${runId}`,
        status: "active",
      })
    )
    const partialUpdate = await Effect.runPromise(
      repository.upsertSubscriptionSnapshotEffect({
        id: `billing_subscription_unused_${runId}`,
        organizationId: organizationA.id,
        provider: "stripe",
        providerSubscriptionId: `sub_${runId}`,
        status: "past_due",
      })
    )
    const crossTenantExit = await Effect.runPromiseExit(
      repository.upsertSubscriptionSnapshotEffect({
        id: `billing_subscription_cross_${runId}`,
        organizationId: organizationB.id,
        provider: "stripe",
        providerSubscriptionId: `sub_${runId}`,
        status: "active",
      })
    )

    createdBillingCustomerIds.push(customer.id)
    createdBillingSubscriptionIds.push(subscription.id)

    expect(partialUpdate.id).toBe(subscription.id)
    expect(partialUpdate.organizationId).toBe(organizationA.id)
    expect(partialUpdate.billingCustomerId).toBe(customer.id)
    expect(partialUpdate.cancelAtPeriodEnd).toBe(true)
    expect(Exit.isFailure(crossTenantExit)).toBe(true)
    expect(findFailedError(crossTenantExit)).toBeInstanceOf(PaymentsRepositoryError)
  })

  it("rejects checkout sessions linked to another organization's customer", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const organizationA = buildOrganization({
      id: `org_payments_repo_customer_a_${runId}`,
      slug: `payments-repo-customer-a-${runId}`,
    })
    const organizationB = buildOrganization({
      id: `org_payments_repo_customer_b_${runId}`,
      slug: `payments-repo-customer-b-${runId}`,
    })

    createdOrganizationIds.push(organizationA.id, organizationB.id)

    await dbClient.db.insert(organization).values([organizationA, organizationB])

    const customer = await Effect.runPromise(
      repository.createBillingCustomerRecordEffect({
        id: `billing_customer_cross_${runId}`,
        organizationId: organizationA.id,
        provider: "stripe",
        providerCustomerId: `cus_cross_${runId}`,
      })
    )
    const exit = await Effect.runPromiseExit(
      repository.createCheckoutSessionRecordEffect({
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        id: `billing_checkout_cross_${runId}`,
        mode: "subscription",
        organizationId: organizationB.id,
        provider: "stripe",
        successUrl: "https://example.com/success",
      })
    )

    createdBillingCustomerIds.push(customer.id)

    expect(Exit.isFailure(exit)).toBe(true)
    expect(findFailedError(exit)).toBeInstanceOf(PaymentsRepositoryError)
  })

  it("selects the authoritative pending hosted intent when a preserved duplicate is newer", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const testOrganization = buildOrganization({
      id: `org_payments_repo_authority_${runId}`,
      slug: `payments-repo-authority-${runId}`,
    })

    createdOrganizationIds.push(testOrganization.id)

    await dbClient.db.insert(organization).values(testOrganization)

    const customer = await Effect.runPromise(
      repository.createBillingCustomerRecordEffect({
        id: `billing_customer_authority_${runId}`,
        organizationId: testOrganization.id,
        provider: "stripe",
        providerCustomerId: `cus_authority_${runId}`,
      })
    )
    const authoritativeId = `billing_checkout_authority_${runId}`
    const preservedDuplicateId = `billing_checkout_preserved_${runId}`

    createdBillingCustomerIds.push(customer.id)
    createdBillingCheckoutSessionIds.push(authoritativeId, preservedDuplicateId)

    await dbClient.db.insert(billingCheckoutSession).values([
      {
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        createdAt: new Date("2026-07-23T08:00:00.000Z"),
        id: authoritativeId,
        idempotencyKey: `checkout:authoritative:${runId}`,
        metadataJson: { checkoutUrlRequested: true },
        mode: "subscription",
        organizationId: testOrganization.id,
        provider: "stripe",
        successUrl: "https://example.com/success",
      },
      {
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        createdAt: new Date("2026-07-23T08:01:00.000Z"),
        id: preservedDuplicateId,
        idempotencyKey: `checkout:preserved:${runId}`,
        metadataJson: { checkoutUrlRequested: true },
        mode: "subscription",
        organizationId: testOrganization.id,
        pendingHostedClaimAuthoritative: false,
        provider: "stripe",
        providerCheckoutSessionId: `cs_preserved_${runId}`,
        successUrl: "https://example.com/success",
      },
    ])

    const pendingCheckout = await Effect.runPromise(
      repository.findPendingCheckoutSessionByOrganizationEffect({
        organizationId: testOrganization.id,
        provider: "stripe",
      })
    )

    expect(pendingCheckout?.id).toBe(authoritativeId)
    expect(pendingCheckout?.pendingHostedClaimAuthoritative).toBe(true)
  })
})

function findFailedError(exit: Exit.Exit<unknown, unknown>): unknown {
  if (Exit.isSuccess(exit)) {
    return undefined
  }

  return exit.cause.reasons.find(Cause.isFailReason)?.error
}
