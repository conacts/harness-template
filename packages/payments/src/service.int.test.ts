import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { createAuditService, createDrizzleAuditEventRepository } from "@repo/audit"
import {
  auditEvent,
  billingCheckoutSession,
  billingCustomer,
  billingSubscription,
  organization,
} from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { runDatabaseTransactionEffect } from "@repo/db/transaction"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { paymentsAuditActions, recordBillingCheckoutStartedAuditEffect } from "./audit/index.js"
import {
  PaymentsAuditRecordError,
  PaymentsLinkMismatchError,
  PaymentsStateError,
} from "./errors.js"
import type { StripeBillingProvider } from "./providers/stripe/index.js"
import { createDrizzlePaymentsRepository } from "./repository.js"
import { createPaymentsService, type PaymentsAccessAuthorizationInput } from "./service.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })

  createdOrganizationIds.length = 0
})

describe("payments service transaction integration", () => {
  it("commits billing customer creation and required audit together", async () => {
    const organizationRecord = await createTestOrganization("customer_commit")
    const customerId = `billing_customer_tx_${crypto.randomUUID().slice(0, 8)}`
    const service = createPaymentsService({
      createCustomerId: () => customerId,
      persistenceMode: "database",
    })

    const customer = await Effect.runPromise(
      service.createBillingCustomerRecordEffect({
        email: "billing@example.com",
        name: "Billing Owner",
        organizationId: organizationRecord.id,
        providerCustomerId: `cus_${crypto.randomUUID().slice(0, 8)}`,
      })
    )
    const persistedCustomer = await getBillingCustomer(customer.id, organizationRecord.id)
    const auditEvents = await listBillingAuditEvents(customer.id, organizationRecord.id)

    expect(customer.id).toBe(customerId)
    expect(persistedCustomer?.id).toBe(customerId)
    expect(auditEvents.map((event) => event.action)).toEqual([paymentsAuditActions.customerCreated])
  })

  it("rolls back billing customer creation when required audit fails", async () => {
    const organizationRecord = await createTestOrganization("customer_rollback")
    const customerId = `billing_customer_tx_${crypto.randomUUID().slice(0, 8)}`
    const service = createPaymentsService({
      createCustomerId: () => customerId,
      persistenceMode: "database",
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createBillingCustomerRecordEffect({
          context: {
            requestId: " ",
          },
          organizationId: organizationRecord.id,
          providerCustomerId: `cus_${crypto.randomUUID().slice(0, 8)}`,
        })
      )
    )
    const persistedCustomer = await getBillingCustomer(customerId, organizationRecord.id)
    const auditEvents = await listOrganizationAuditEvents(organizationRecord.id)

    expect(error).toBeInstanceOf(PaymentsAuditRecordError)
    expect(persistedCustomer).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back checkout session creation when required audit fails", async () => {
    const organizationRecord = await createTestOrganization("checkout_rollback")
    const customer = await createBillingCustomerFixture(organizationRecord.id)
    const checkoutSessionId = `billing_checkout_tx_${crypto.randomUUID().slice(0, 8)}`
    const service = createPaymentsService({
      createCheckoutSessionId: () => checkoutSessionId,
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createCheckoutSessionRecordEffect({
          authorization: createPaymentsAuthorization(organizationRecord.id),
          billingCustomerId: customer.id,
          cancelUrl: "https://example.com/cancel",
          context: {
            requestId: " ",
          },
          mode: "subscription",
          organizationId: organizationRecord.id,
          successUrl: "https://example.com/success",
        })
      )
    )
    const persistedCheckoutSession = await getBillingCheckoutSession(
      checkoutSessionId,
      organizationRecord.id
    )
    const auditEvents = await listOrganizationAuditEvents(organizationRecord.id)

    expect(error).toBeInstanceOf(PaymentsAuditRecordError)
    expect(persistedCheckoutSession).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back the hosted checkout intent before Stripe when required audit fails", async () => {
    const organizationRecord = await createTestOrganization("hosted_checkout_rollback")
    await createBillingCustomerFixture(organizationRecord.id)
    const checkoutSessionId = `billing_checkout_tx_${crypto.randomUUID().slice(0, 8)}`
    const createCheckoutSessionEffect = vi.fn<StripeBillingProvider["createCheckoutSessionEffect"]>(
      () =>
        Effect.succeed({
          expiresAt: new Date("2026-05-22T12:30:00.000Z"),
          providerCheckoutSessionId: "cs_should_not_be_created",
          providerSubscriptionId: null,
          url: "https://checkout.stripe.com/cs_should_not_be_created",
        })
    )
    const stripe = {
      constructWebhookEventEffect: () => Effect.die("webhook should not run"),
      createCheckoutSessionEffect,
      createCustomerEffect: () => Effect.die("customer creation should not run"),
      getFixedMonthlyPriceId: () => "price_test_fixed_monthly",
      retrieveSubscriptionEffect: () => Effect.die("subscription retrieval should not run"),
    } satisfies StripeBillingProvider
    const service = createPaymentsService({
      createCheckoutSessionId: () => checkoutSessionId,
      stripe,
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createHostedCheckoutSessionEffect({
          authorization: createPaymentsAuthorization(organizationRecord.id),
          cancelUrl: "https://example.com/cancel",
          context: {
            requestId: " ",
          },
          organizationId: organizationRecord.id,
          successUrl: "https://example.com/success",
        })
      )
    )
    const persistedCheckoutSession = await getBillingCheckoutSession(
      checkoutSessionId,
      organizationRecord.id
    )
    const auditEvents = await listOrganizationAuditEvents(organizationRecord.id)

    expect(error).toBeInstanceOf(PaymentsAuditRecordError)
    expect(persistedCheckoutSession).toBeNull()
    expect(auditEvents).toEqual([])
    expect(createCheckoutSessionEffect).not.toHaveBeenCalled()
  })

  it("atomically claims one audited hosted intent across concurrent transactions", async () => {
    const organizationRecord = await createTestOrganization("hosted_checkout_concurrent")
    const customer = await createBillingCustomerFixture(organizationRecord.id)
    const runId = crypto.randomUUID().slice(0, 8)

    const claimIntent = (suffix: string) =>
      Effect.runPromise(
        runDatabaseTransactionEffect((transaction) => {
          const repository = createDrizzlePaymentsRepository(transaction)
          const audit = createAuditService({
            getRepository: () => createDrizzleAuditEventRepository(transaction),
          })

          return Effect.gen(function* () {
            const claim = yield* repository.claimPendingCheckoutSessionRecordEffect({
              billingCustomerId: customer.id,
              cancelUrl: "https://example.com/cancel",
              expiresAt: new Date("2026-07-24T06:00:00.000Z"),
              id: `billing_checkout_concurrent_${suffix}_${runId}`,
              idempotencyKey: `checkout_concurrent_${suffix}_${runId}`,
              metadataJson: {
                checkoutUrlRequested: true,
                providerPriceId: "price_test_fixed_monthly",
              },
              mode: "subscription",
              organizationId: organizationRecord.id,
              provider: "stripe",
              successUrl: "https://example.com/success",
            })

            if (claim.created) {
              yield* recordBillingCheckoutStartedAuditEffect(audit, {
                checkoutSession: claim.checkoutSession,
              })
            }

            return claim
          })
        })
      )

    const claims = await Promise.all([claimIntent("a"), claimIntent("b")])
    const pendingRows = await dbClient.db
      .select()
      .from(billingCheckoutSession)
      .where(
        and(
          eq(billingCheckoutSession.organizationId, organizationRecord.id),
          eq(billingCheckoutSession.status, "pending")
        )
      )
    const auditEvents = await listOrganizationAuditEvents(organizationRecord.id)

    expect(claims.filter((claim) => claim.created)).toHaveLength(1)
    expect(new Set(claims.map((claim) => claim.checkoutSession.id))).toEqual(
      new Set([pendingRows[0]?.id])
    )
    expect(pendingRows).toHaveLength(1)
    expect(auditEvents.map((event) => event.action)).toEqual([paymentsAuditActions.checkoutStarted])
  })

  it("serializes concurrent provider entry for the authoritative intent", async () => {
    const organizationRecord = await createTestOrganization("hosted_checkout_provider_claim")
    await createBillingCustomerFixture(organizationRecord.id)
    const checkoutSessionId = `billing_checkout_provider_claim_${crypto.randomUUID().slice(0, 8)}`
    let releaseProvider!: () => void
    let reportProviderStarted!: () => void
    const providerRelease = new Promise<void>((resolve) => {
      releaseProvider = resolve
    })
    const providerStarted = new Promise<void>((resolve) => {
      reportProviderStarted = resolve
    })
    const createCheckoutSessionEffect = vi.fn<StripeBillingProvider["createCheckoutSessionEffect"]>(
      () =>
        Effect.promise(async () => {
          reportProviderStarted()
          await providerRelease

          return {
            expiresAt: new Date("2026-07-24T06:00:00.000Z"),
            providerCheckoutSessionId: "cs_provider_claim",
            providerSubscriptionId: null,
            url: "https://checkout.stripe.com/cs_provider_claim",
          }
        })
    )
    const stripe = {
      constructWebhookEventEffect: () => Effect.die("webhook should not run"),
      createCheckoutSessionEffect,
      createCustomerEffect: () => Effect.die("customer creation should not run"),
      getFixedMonthlyPriceId: () => "price_test_fixed_monthly",
      retrieveSubscriptionEffect: () => Effect.die("subscription retrieval should not run"),
    } satisfies StripeBillingProvider
    const service = createPaymentsService({
      createCheckoutSessionId: () => checkoutSessionId,
      now: () => new Date("2026-07-23T07:00:00.000Z"),
      stripe,
    })
    const input = {
      authorization: createPaymentsAuthorization(organizationRecord.id),
      cancelUrl: "https://example.com/cancel",
      organizationId: organizationRecord.id,
      successUrl: "https://example.com/success",
    } as const

    const winnerPromise = Effect.runPromise(service.createHostedCheckoutSessionEffect(input))
    await providerStarted
    const loserError = await Effect.runPromise(
      Effect.flip(service.createHostedCheckoutSessionEffect(input))
    )
    releaseProvider()
    const winner = await winnerPromise
    const persistedCheckout = await getBillingCheckoutSession(
      checkoutSessionId,
      organizationRecord.id
    )
    const auditEvents = await listBillingAuditEvents(checkoutSessionId, organizationRecord.id)

    expect(loserError).toBeInstanceOf(PaymentsStateError)
    expect(winner.checkoutSession.providerCheckoutSessionId).toBe("cs_provider_claim")
    expect(persistedCheckout?.providerAttemptStartedAt).toBeNull()
    expect(createCheckoutSessionEffect).toHaveBeenCalledTimes(1)
    expect(auditEvents.map((event) => event.action)).toEqual([paymentsAuditActions.checkoutStarted])
  })

  it("keeps a migration-preserved provider checkout blocking after authoritative completion", async () => {
    const organizationRecord = await createTestOrganization("hosted_checkout_preserved")
    const customer = await createBillingCustomerFixture(organizationRecord.id)
    const runId = crypto.randomUUID().slice(0, 8)
    const preservedCheckoutId = `billing_checkout_preserved_${runId}`
    const completedAuthoritativeId = `billing_checkout_completed_${runId}`
    const createCheckoutSessionEffect = vi.fn<StripeBillingProvider["createCheckoutSessionEffect"]>(
      () => Effect.die("provider checkout creation should not run")
    )
    const stripe = {
      constructWebhookEventEffect: () => Effect.die("webhook should not run"),
      createCheckoutSessionEffect,
      createCustomerEffect: () => Effect.die("customer creation should not run"),
      getFixedMonthlyPriceId: () => "price_test_fixed_monthly",
      retrieveSubscriptionEffect: () => Effect.die("subscription retrieval should not run"),
    } satisfies StripeBillingProvider

    await dbClient.db.insert(billingCheckoutSession).values([
      {
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        createdAt: new Date("2026-07-23T08:00:00.000Z"),
        expiresAt: new Date("2026-07-24T07:00:00.000Z"),
        id: preservedCheckoutId,
        idempotencyKey: `checkout:preserved:${runId}`,
        metadataJson: {
          checkoutUrlRequested: true,
          providerPriceId: "price_test_fixed_monthly",
        },
        mode: "subscription",
        organizationId: organizationRecord.id,
        pendingHostedClaimAuthoritative: false,
        provider: "stripe",
        providerCheckoutSessionId: `cs_preserved_${runId}`,
        status: "pending",
        successUrl: "https://example.com/success",
      },
      {
        billingCustomerId: customer.id,
        cancelUrl: "https://example.com/cancel",
        completedAt: new Date("2026-07-23T08:02:00.000Z"),
        createdAt: new Date("2026-07-23T08:01:00.000Z"),
        expiresAt: new Date("2026-07-24T07:01:00.000Z"),
        id: completedAuthoritativeId,
        idempotencyKey: `checkout:completed:${runId}`,
        metadataJson: {
          checkoutUrlRequested: true,
          providerPriceId: "price_test_fixed_monthly",
        },
        mode: "subscription",
        organizationId: organizationRecord.id,
        pendingHostedClaimAuthoritative: true,
        provider: "stripe",
        providerCheckoutSessionId: `cs_completed_${runId}`,
        status: "completed",
        successUrl: "https://example.com/success",
      },
    ])

    const service = createPaymentsService({
      createCheckoutSessionId: () => `billing_checkout_replacement_${runId}`,
      now: () => new Date("2026-07-23T09:00:00.000Z"),
      stripe,
    })
    const error = await Effect.runPromise(
      Effect.flip(
        service.createHostedCheckoutSessionEffect({
          authorization: createPaymentsAuthorization(organizationRecord.id),
          cancelUrl: "https://example.com/cancel",
          organizationId: organizationRecord.id,
          successUrl: "https://example.com/success",
        })
      )
    )
    const checkoutRows = await dbClient.db
      .select()
      .from(billingCheckoutSession)
      .where(eq(billingCheckoutSession.organizationId, organizationRecord.id))
    const auditEvents = await listOrganizationAuditEvents(organizationRecord.id)

    expect(error).toMatchObject({
      resourceId: preservedCheckoutId,
      status: "pending",
    })
    expect(checkoutRows.map((checkout) => checkout.id).sort()).toEqual(
      [completedAuthoritativeId, preservedCheckoutId].sort()
    )
    expect(
      checkoutRows.filter(
        (checkout) => checkout.status === "pending" && checkout.pendingHostedClaimAuthoritative
      )
    ).toEqual([])
    expect(createCheckoutSessionEffect).not.toHaveBeenCalled()
    expect(auditEvents).toEqual([])
  })

  it("rejects checkout session creation for another organization's customer", async () => {
    const organizationA = await createTestOrganization("checkout_cross_customer_a")
    const organizationB = await createTestOrganization("checkout_cross_customer_b")
    const customer = await createBillingCustomerFixture(organizationA.id)
    const checkoutSessionId = `billing_checkout_tx_${crypto.randomUUID().slice(0, 8)}`
    const service = createPaymentsService({
      createCheckoutSessionId: () => checkoutSessionId,
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.createCheckoutSessionRecordEffect({
          authorization: createPaymentsAuthorization(organizationB.id),
          billingCustomerId: customer.id,
          cancelUrl: "https://example.com/cancel",
          mode: "subscription",
          organizationId: organizationB.id,
          successUrl: "https://example.com/success",
        })
      )
    )
    const persistedCheckoutSession = await getBillingCheckoutSession(
      checkoutSessionId,
      organizationB.id
    )
    const auditEvents = await listOrganizationAuditEvents(organizationB.id)

    expect(error).toBeInstanceOf(PaymentsLinkMismatchError)
    expect(persistedCheckoutSession).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("rolls back checkout completion when required audit fails", async () => {
    const organizationRecord = await createTestOrganization("checkout_complete_rollback")
    const customer = await createBillingCustomerFixture(organizationRecord.id)
    const checkoutSession = await createBillingCheckoutSessionFixture({
      billingCustomerId: customer.id,
      organizationId: organizationRecord.id,
    })
    const service = createPaymentsService({
      now: () => new Date("2026-05-23T18:00:00.000Z"),
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.markCheckoutSessionCompletedEffect({
          checkoutSessionId: checkoutSession.id,
          context: {
            requestId: " ",
          },
          organizationId: organizationRecord.id,
        })
      )
    )
    const persistedCheckoutSession = await getBillingCheckoutSession(
      checkoutSession.id,
      organizationRecord.id
    )
    const auditEvents = await listBillingAuditEvents(checkoutSession.id, organizationRecord.id)

    expect(error).toBeInstanceOf(PaymentsAuditRecordError)
    expect(persistedCheckoutSession?.status).toBe("pending")
    expect(persistedCheckoutSession?.completedAt).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("treats replayed checkout completion as idempotent", async () => {
    const organizationRecord = await createTestOrganization("checkout_complete_replay")
    const customer = await createBillingCustomerFixture(organizationRecord.id)
    const checkoutSession = await createBillingCheckoutSessionFixture({
      billingCustomerId: customer.id,
      organizationId: organizationRecord.id,
    })
    const completedAt = new Date("2026-05-23T19:00:00.000Z")
    const service = createPaymentsService({
      now: () => completedAt,
    })

    const completed = await Effect.runPromise(
      service.markCheckoutSessionCompletedEffect({
        checkoutSessionId: checkoutSession.id,
        organizationId: organizationRecord.id,
      })
    )
    const replayed = await Effect.runPromise(
      service.markCheckoutSessionCompletedEffect({
        checkoutSessionId: checkoutSession.id,
        organizationId: organizationRecord.id,
      })
    )
    const auditEvents = await listBillingAuditEvents(checkoutSession.id, organizationRecord.id)

    expect(completed.status).toBe("completed")
    expect(replayed.id).toBe(completed.id)
    expect(replayed.completedAt).toEqual(completedAt)
    expect(auditEvents.map((event) => event.action)).toEqual([
      paymentsAuditActions.checkoutCompleted,
    ])
  })

  it("rolls back subscription snapshots when required audit fails", async () => {
    const organizationRecord = await createTestOrganization("subscription_rollback")
    const customer = await createBillingCustomerFixture(organizationRecord.id)
    const subscriptionId = `billing_subscription_tx_${crypto.randomUUID().slice(0, 8)}`
    const service = createPaymentsService({
      createSubscriptionId: () => subscriptionId,
    })

    const error = await Effect.runPromise(
      Effect.flip(
        service.upsertSubscriptionSnapshotEffect({
          billingCustomerId: customer.id,
          context: {
            requestId: " ",
          },
          organizationId: organizationRecord.id,
          providerSubscriptionId: `sub_${crypto.randomUUID().slice(0, 8)}`,
          status: "active",
        })
      )
    )
    const persistedSubscription = await getBillingSubscription(
      subscriptionId,
      organizationRecord.id
    )
    const auditEvents = await listOrganizationAuditEvents(organizationRecord.id)

    expect(error).toBeInstanceOf(PaymentsAuditRecordError)
    expect(persistedSubscription).toBeNull()
    expect(auditEvents).toEqual([])
  })

  it("treats replayed subscription webhook snapshots as audit-idempotent", async () => {
    const organizationRecord = await createTestOrganization("subscription_replay")
    const subscriptionId = `billing_subscription_tx_${crypto.randomUUID().slice(0, 8)}`
    const providerSubscriptionId = `sub_${crypto.randomUUID().slice(0, 8)}`
    const eventId = `evt_${crypto.randomUUID().slice(0, 8)}`
    const service = createPaymentsService({
      createSubscriptionId: () => subscriptionId,
    })

    const first = await Effect.runPromise(
      service.upsertSubscriptionSnapshotEffect({
        context: {
          idempotencyKey: eventId,
          requestId: eventId,
        },
        currentPeriodEnd: new Date("2026-07-01T00:00:00.000Z"),
        currentPeriodStart: new Date("2026-06-01T00:00:00.000Z"),
        organizationId: organizationRecord.id,
        providerSubscriptionId,
        status: "active",
      })
    )
    const replay = await Effect.runPromise(
      service.upsertSubscriptionSnapshotEffect({
        context: {
          idempotencyKey: eventId,
          requestId: eventId,
        },
        currentPeriodEnd: new Date("2026-07-01T00:00:00.000Z"),
        currentPeriodStart: new Date("2026-06-01T00:00:00.000Z"),
        organizationId: organizationRecord.id,
        providerSubscriptionId,
        status: "active",
      })
    )
    const auditEvents = await listBillingAuditEvents(first.id, organizationRecord.id)

    expect(replay.id).toBe(first.id)
    expect(auditEvents.map((event) => event.action)).toEqual([
      paymentsAuditActions.subscriptionUpdated,
    ])
    expect(auditEvents[0]?.idempotencyKey).toBe(eventId)
    expect(auditEvents[0]?.requestId).toBe(eventId)
  })
})

async function createTestOrganization(label: string) {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_payments_service_${label}_${runId}`,
    slug: `payments-service-${label}-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)

  return organizationRecord
}

async function createBillingCustomerFixture(organizationId: string) {
  const repository = createDrizzlePaymentsRepository(dbClient.db)
  const runId = crypto.randomUUID().slice(0, 8)

  return Effect.runPromise(
    repository.createBillingCustomerRecordEffect({
      id: `billing_customer_fixture_${runId}`,
      organizationId,
      provider: "stripe",
      providerCustomerId: `cus_fixture_${runId}`,
    })
  )
}

async function createBillingCheckoutSessionFixture(input: {
  readonly billingCustomerId: string
  readonly organizationId: string
}) {
  const repository = createDrizzlePaymentsRepository(dbClient.db)
  const runId = crypto.randomUUID().slice(0, 8)

  return Effect.runPromise(
    repository.createCheckoutSessionRecordEffect({
      billingCustomerId: input.billingCustomerId,
      cancelUrl: "https://example.com/cancel",
      id: `billing_checkout_fixture_${runId}`,
      idempotencyKey: `checkout_fixture_${runId}`,
      mode: "subscription",
      organizationId: input.organizationId,
      provider: "stripe",
      successUrl: "https://example.com/success",
    })
  )
}

async function getBillingCustomer(customerId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(billingCustomer)
    .where(
      and(eq(billingCustomer.id, customerId), eq(billingCustomer.organizationId, organizationId))
    )
    .limit(1)

  return rows[0] ?? null
}

async function getBillingCheckoutSession(checkoutSessionId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(billingCheckoutSession)
    .where(
      and(
        eq(billingCheckoutSession.id, checkoutSessionId),
        eq(billingCheckoutSession.organizationId, organizationId)
      )
    )
    .limit(1)

  return rows[0] ?? null
}

async function getBillingSubscription(subscriptionId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(billingSubscription)
    .where(
      and(
        eq(billingSubscription.id, subscriptionId),
        eq(billingSubscription.organizationId, organizationId)
      )
    )
    .limit(1)

  return rows[0] ?? null
}

function listBillingAuditEvents(resourceId: string, organizationId: string) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(eq(auditEvent.organizationId, organizationId), eq(auditEvent.resourceId, resourceId))
    )
}

function listOrganizationAuditEvents(organizationId: string) {
  return dbClient.db.select().from(auditEvent).where(eq(auditEvent.organizationId, organizationId))
}

function createPaymentsAuthorization(organizationId: string): PaymentsAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: "key_payments_int",
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [{ permissions: ["create"], resource: "billing_checkout_session" }],
  }
}
