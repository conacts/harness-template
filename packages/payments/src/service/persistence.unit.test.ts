import { AuditRepositoryError, type AuditService } from "@repo/audit"
import { createAuditTestHarness } from "@repo/audit/testing"
import { Effect } from "effect"
import { assert, describe, it } from "vitest"

import {
  createPaymentsService,
  PaymentsAuditRecordError,
  paymentsAuditActions,
  type BillingCheckoutSessionRecord,
  type BillingCustomerRecord,
  type CreateBillingCustomerRepositoryRecordInput,
  type CreateCheckoutSessionRepositoryRecordInput,
  type PaymentsAccessAuthorizationInput,
  type PaymentsPersistenceMode,
  type PaymentsRepository,
  type PaymentsRepositoryResolver,
  type RunPaymentsLifecycleTransactionEffect,
} from "../index.js"
import type { StripeBillingProvider } from "../providers/stripe/index.js"

const organizationId = "org_payments_persistence"
const testDate = new Date("2026-07-25T00:00:00.000Z")

describe("payments service persistence", () => {
  it("accepts the three explicit persistence contracts through the package root", () => {
    const { auditService } = createAuditTestHarness()
    const repository = createPaymentsRepositoryStub()
    const getRepository: PaymentsRepositoryResolver = () => repository
    const runLifecycleTransactionEffect: RunPaymentsLifecycleTransactionEffect = (run) =>
      run({
        auditService,
        repository,
      })
    const supportedModes: readonly PaymentsPersistenceMode[] = [
      "database",
      "direct",
      "custom-transaction",
    ]

    createPaymentsService()
    createPaymentsService({
      persistenceMode: "database",
    })
    createPaymentsService({
      audit: auditService,
      getRepository,
      persistenceMode: "direct",
    })
    createPaymentsService({
      persistenceMode: "direct",
    })
    createPaymentsService({
      getRepository,
      persistenceMode: "direct",
    })
    createPaymentsService({
      getRepository,
      persistenceMode: "custom-transaction",
      runLifecycleTransactionEffect,
    })

    assert.deepStrictEqual(supportedModes, ["database", "direct", "custom-transaction"])
  })

  it("retains the billing customer row when required Audit fails in direct mode", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        let retainedCustomer: BillingCustomerRecord | null = null
        const repository = createPaymentsRepositoryStub({
          createBillingCustomerRecordEffect: (input) =>
            Effect.sync(() => {
              retainedCustomer = buildBillingCustomerRecord(input)

              return retainedCustomer
            }),
          findBillingCustomerByIdEffect: () => Effect.succeed(retainedCustomer),
        })
        const service = createPaymentsService({
          audit: createFailingAuditService(),
          createCustomerId: () => "billing_customer_direct_failure",
          getRepository: () => repository,
          now: () => testDate,
          persistenceMode: "direct",
        })
        const error = yield* Effect.flip(
          service.createBillingCustomerRecordEffect({
            organizationId,
            providerCustomerId: "cus_direct_failure",
          })
        )
        const persistedCustomer = yield* repository.findBillingCustomerByIdEffect({
          billingCustomerId: "billing_customer_direct_failure",
        })

        assert.instanceOf(error, PaymentsAuditRecordError)
        assert.isNotNull(persistedCustomer)
        assert.strictEqual(persistedCustomer.id, "billing_customer_direct_failure")
        assert.strictEqual(persistedCustomer.organizationId, organizationId)
      })
    )
  })

  it("lets a custom runner discard staged Payments and Audit writes together", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        let committedCustomer: BillingCustomerRecord | null = null
        let runnerCallCount = 0
        let stagedAuditCountAtRollback = 0
        let stagedCustomerCountAtRollback = 0
        const rootRepository = createPaymentsRepositoryStub()
        const runLifecycleTransactionEffect: RunPaymentsLifecycleTransactionEffect = (run) =>
          Effect.gen(function* () {
            runnerCallCount += 1

            const stagedCustomers: BillingCustomerRecord[] = []
            const stagedAudit = createAuditTestHarness({
              now: () => testDate,
            })
            const failingStagedAuditService: AuditService = {
              ...stagedAudit.auditService,
              recordAuditEventEffect: (input) =>
                stagedAudit.auditService.recordAuditEventEffect(input).pipe(
                  Effect.flatMap(() =>
                    Effect.fail(
                      new AuditRepositoryError({
                        cause: new Error("Required Audit failed after staging."),
                        operation: "recordStagedPaymentsAudit",
                      })
                    )
                  )
                ),
            }
            const stagedRepository = createPaymentsRepositoryStub({
              createBillingCustomerRecordEffect: (input) =>
                Effect.sync(() => {
                  const customer = buildBillingCustomerRecord(input)
                  stagedCustomers.push(customer)

                  return customer
                }),
            })

            return yield* run({
              auditService: failingStagedAuditService,
              repository: stagedRepository,
            }).pipe(
              Effect.matchEffect({
                onFailure: (error) =>
                  Effect.gen(function* () {
                    stagedCustomerCountAtRollback = stagedCustomers.length
                    stagedAuditCountAtRollback = (yield* stagedAudit.auditService
                      .listAuditEventsEffect({
                        organizationId,
                      })
                      .pipe(Effect.orDie)).length

                    return yield* Effect.fail(error)
                  }),
                onSuccess: (result) =>
                  Effect.sync(() => {
                    committedCustomer = stagedCustomers[0] ?? null

                    return result
                  }),
              })
            )
          })
        const service = createPaymentsService({
          createCustomerId: () => "billing_customer_custom_rollback",
          getRepository: () => rootRepository,
          now: () => testDate,
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect,
        })
        const error = yield* Effect.flip(
          service.createBillingCustomerRecordEffect({
            organizationId,
            providerCustomerId: "cus_custom_rollback",
          })
        )

        assert.instanceOf(error, PaymentsAuditRecordError)
        assert.strictEqual(runnerCallCount, 1)
        assert.strictEqual(stagedCustomerCountAtRollback, 1)
        assert.strictEqual(stagedAuditCountAtRollback, 1)
        assert.isNull(committedCustomer)
      })
    )
  })

  it("keeps Stripe, input preparation, and provider recovery outside custom callbacks", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const audit = createAuditTestHarness({
          now: () => testDate,
        })
        let customer: BillingCustomerRecord | null = null
        let checkoutSession: BillingCheckoutSessionRecord | null = null
        let insideRunner = false
        let runnerCallCount = 0
        const auditStates: boolean[] = []
        const clockStates: boolean[] = []
        const idStates: boolean[] = []
        const lifecycleStates: Array<{ readonly operation: string; readonly state: boolean }> = []
        const providerStates: Array<{ readonly operation: string; readonly state: boolean }> = []
        const rootStates: Array<{ readonly operation: string; readonly state: boolean }> = []
        const rootResolverStates: boolean[] = []
        const transactionAuditService: AuditService = {
          ...audit.auditService,
          recordAuditEventEffect: (input) =>
            Effect.sync(() => {
              auditStates.push(insideRunner)
            }).pipe(Effect.flatMap(() => audit.auditService.recordAuditEventEffect(input))),
        }
        const rootRepository = createPaymentsRepositoryStub({
          attachCheckoutSessionProviderEffect: (input) =>
            observeState(
              rootStates,
              "attachCheckoutSessionProvider",
              () => insideRunner,
              () => {
                if (!checkoutSession) {
                  return Effect.succeed(null)
                }

                checkoutSession = {
                  ...checkoutSession,
                  expiresAt: input.expiresAt ?? checkoutSession.expiresAt,
                  providerAttemptStartedAt: null,
                  providerCheckoutSessionId: input.providerCheckoutSessionId,
                  updatedAt: testDate,
                }

                return Effect.succeed(checkoutSession)
              }
            ),
          claimCheckoutSessionProviderAttemptEffect: () =>
            observeState(
              rootStates,
              "claimCheckoutSessionProviderAttempt",
              () => insideRunner,
              () => Effect.succeed(checkoutSession)
            ),
          findBillingCustomerByOrganizationEffect: () =>
            observeState(
              rootStates,
              "findBillingCustomerByOrganization",
              () => insideRunner,
              () => Effect.succeed(customer)
            ),
          findBillingSubscriptionByOrganizationEffect: () =>
            observeState(
              rootStates,
              "findBillingSubscriptionByOrganization",
              () => insideRunner,
              () => Effect.succeed(null)
            ),
          findPendingCheckoutSessionByOrganizationEffect: () =>
            observeState(
              rootStates,
              "findPendingCheckoutSessionByOrganization",
              () => insideRunner,
              () => Effect.succeed(null)
            ),
        })
        const transactionRepository = createPaymentsRepositoryStub({
          claimPendingCheckoutSessionRecordEffect: (input) =>
            observeState(
              lifecycleStates,
              "claimPendingCheckoutSession",
              () => insideRunner,
              () => {
                checkoutSession = buildBillingCheckoutSessionRecord(input)

                return Effect.succeed({
                  checkoutSession,
                  created: true,
                })
              }
            ),
          createBillingCustomerRecordEffect: (input) =>
            observeState(
              lifecycleStates,
              "createBillingCustomer",
              () => insideRunner,
              () => {
                customer = buildBillingCustomerRecord(input)

                return Effect.succeed(customer)
              }
            ),
          findBillingCustomerByIdEffect: () =>
            observeState(
              lifecycleStates,
              "findBillingCustomerById",
              () => insideRunner,
              () => Effect.succeed(customer)
            ),
        })
        const getRepository: PaymentsRepositoryResolver = () => {
          rootResolverStates.push(insideRunner)

          return rootRepository
        }
        const runLifecycleTransactionEffect: RunPaymentsLifecycleTransactionEffect = (run) =>
          Effect.sync(() => {
            insideRunner = true
            runnerCallCount += 1
          }).pipe(
            Effect.flatMap(() =>
              run({
                auditService: transactionAuditService,
                repository: transactionRepository,
              })
            ),
            Effect.ensuring(
              Effect.sync(() => {
                insideRunner = false
              })
            )
          )
        const stripe = createStripeProviderStub((operation) => {
          providerStates.push({
            operation,
            state: insideRunner,
          })
        })
        const service = createPaymentsService({
          createCheckoutSessionId: () => {
            idStates.push(insideRunner)
            return "billing_checkout_custom_boundary"
          },
          createCustomerId: () => {
            idStates.push(insideRunner)
            return "billing_customer_custom_boundary"
          },
          getRepository,
          now: () => {
            clockStates.push(insideRunner)
            return testDate
          },
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect,
          stripe,
        })
        const hosted = yield* service.createHostedCheckoutSessionEffect({
          authorization: createAuthorization(),
          cancelUrl: "https://app.example.test/billing/cancel",
          organizationId,
          successUrl: "https://app.example.test/billing/success",
        })
        const events = yield* audit.auditService.listAuditEventsEffect({
          organizationId,
        })

        assert.strictEqual(runnerCallCount, 2)
        assert.deepStrictEqual(
          lifecycleStates.map(({ operation }) => operation),
          ["createBillingCustomer", "findBillingCustomerById", "claimPendingCheckoutSession"]
        )
        assert.isTrue(lifecycleStates.every(({ state }) => state))
        assert.deepStrictEqual(auditStates, [true, true])
        assert.isTrue(rootResolverStates.length > 0)
        assert.isTrue(rootResolverStates.every((state) => state === false))
        assert.deepStrictEqual(
          rootStates.map(({ operation }) => operation),
          [
            "findBillingSubscriptionByOrganization",
            "findPendingCheckoutSessionByOrganization",
            "findBillingCustomerByOrganization",
            "claimCheckoutSessionProviderAttempt",
            "attachCheckoutSessionProvider",
          ]
        )
        assert.isTrue(rootStates.every(({ state }) => state === false))
        assert.deepStrictEqual(
          providerStates.map(({ operation }) => operation),
          ["createCustomer", "getFixedMonthlyPriceId", "createCheckoutSession"]
        )
        assert.isTrue(providerStates.every(({ state }) => state === false))
        assert.isTrue(clockStates.length > 0)
        assert.isTrue(clockStates.every((state) => state === false))
        assert.deepStrictEqual(idStates, [false, false])
        assert.strictEqual(hosted.checkoutSession.id, "billing_checkout_custom_boundary")
        assert.strictEqual(hosted.checkoutSession.providerCheckoutSessionId, "cs_custom_boundary")
        assert.deepStrictEqual(
          events.map(({ action }) => action).sort(),
          [paymentsAuditActions.checkoutStarted, paymentsAuditActions.customerCreated].sort()
        )
      })
    )
  })

  it("rejects invalid untyped persistence combinations at construction", () => {
    const { auditService } = createAuditTestHarness()
    const repository = createPaymentsRepositoryStub()
    const getRepository: PaymentsRepositoryResolver = () => repository
    const runLifecycleTransactionEffect: RunPaymentsLifecycleTransactionEffect = (run) =>
      run({
        auditService,
        repository,
      })

    assert.throws(
      () =>
        // @ts-expect-error Repository injection must not implicitly select direct persistence.
        createPaymentsService({
          getRepository,
        }),
      /Select direct or custom-transaction persistence explicitly/
    )
    assert.throws(
      () =>
        // @ts-expect-error Audit injection must not implicitly select direct persistence.
        createPaymentsService({
          audit: auditService,
        }),
      /Select direct or custom-transaction persistence explicitly/
    )
    assert.throws(
      () =>
        createPaymentsService({
          getRepository,
          // @ts-expect-error Database persistence rejects repository overrides.
          persistenceMode: "database",
        }),
      /does not accept audit, repository, or lifecycle transaction runner overrides/
    )
    assert.throws(
      () =>
        createPaymentsService({
          audit: auditService,
          // @ts-expect-error Database persistence rejects Audit overrides.
          persistenceMode: "database",
        }),
      /does not accept audit, repository, or lifecycle transaction runner overrides/
    )
    assert.throws(
      () =>
        createPaymentsService({
          persistenceMode: "database",
          // @ts-expect-error Database persistence rejects lifecycle transaction runners.
          runLifecycleTransactionEffect,
        }),
      /does not accept audit, repository, or lifecycle transaction runner overrides/
    )
    assert.throws(
      () =>
        createPaymentsService({
          persistenceMode: "direct",
          // @ts-expect-error Direct persistence rejects lifecycle transaction runners.
          runLifecycleTransactionEffect,
        }),
      /Select custom-transaction persistence explicitly/
    )
    assert.throws(
      () =>
        createPaymentsService({
          // @ts-expect-error Direct persistence requires a repository resolver function.
          getRepository: "not-a-function",
          persistenceMode: "direct",
        }),
      /getRepository must be a repository resolver function/
    )
    assert.throws(
      () =>
        // @ts-expect-error Custom-transaction persistence requires a lifecycle runner.
        createPaymentsService({
          getRepository,
          persistenceMode: "custom-transaction",
        }),
      /requires runLifecycleTransactionEffect/
    )
    assert.throws(
      () =>
        // @ts-expect-error Custom-transaction persistence requires a root repository resolver.
        createPaymentsService({
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect,
        }),
      /requires getRepository for root reads and provider recovery/
    )
    assert.throws(
      () =>
        createPaymentsService({
          // @ts-expect-error Custom-transaction persistence requires a repository resolver function.
          getRepository: repository,
          persistenceMode: "custom-transaction",
          runLifecycleTransactionEffect,
        }),
      /requires getRepository for root reads and provider recovery/
    )
    assert.throws(
      () =>
        createPaymentsService({
          getRepository,
          persistenceMode: "custom-transaction",
          // @ts-expect-error Custom-transaction persistence requires a lifecycle runner function.
          runLifecycleTransactionEffect: repository,
        }),
      /requires runLifecycleTransactionEffect/
    )
    assert.throws(
      () =>
        createPaymentsService({
          audit: auditService,
          getRepository,
          // @ts-expect-error Custom-transaction persistence rejects Audit overrides.
          persistenceMode: "custom-transaction",
          // @ts-expect-error Custom-transaction persistence rejects Audit overrides.
          runLifecycleTransactionEffect,
        }),
      /runner must provide its transaction-scoped audit service/
    )
    assert.throws(
      () =>
        createPaymentsService({
          // @ts-expect-error Unsupported persistence modes fail loudly at runtime.
          persistenceMode: "unsupported",
        }),
      /Unsupported Payments persistence mode/
    )
  })

  it("keeps root-only repository methods out of lifecycle callbacks", () => {
    type LifecycleCallback = Parameters<RunPaymentsLifecycleTransactionEffect>[0]

    const callback: LifecycleCallback = ({ repository }) => {
      // @ts-expect-error Organization reads remain on the stable root repository.
      void repository.findBillingCustomerByOrganizationEffect
      // @ts-expect-error Provider recovery remains on the stable root repository.
      void repository.attachCheckoutSessionProviderEffect

      return Effect.void
    }

    assert.isFunction(callback)
  })
})

function observeState<A, E>(
  states: Array<{ readonly operation: string; readonly state: boolean }>,
  operation: string,
  readState: () => boolean,
  run: () => Effect.Effect<A, E>
): Effect.Effect<A, E> {
  return Effect.sync(() => {
    states.push({
      operation,
      state: readState(),
    })
  }).pipe(Effect.flatMap(run))
}

function createPaymentsRepositoryStub(
  overrides: Partial<PaymentsRepository> = {}
): PaymentsRepository {
  return {
    attachCheckoutSessionProviderEffect: () =>
      unexpectedRepositoryOperation("attachCheckoutSessionProviderEffect"),
    claimCheckoutSessionProviderAttemptEffect: () =>
      unexpectedRepositoryOperation("claimCheckoutSessionProviderAttemptEffect"),
    claimPendingCheckoutSessionRecordEffect: () =>
      unexpectedRepositoryOperation("claimPendingCheckoutSessionRecordEffect"),
    createBillingCustomerRecordEffect: () =>
      unexpectedRepositoryOperation("createBillingCustomerRecordEffect"),
    createCheckoutSessionRecordEffect: () =>
      unexpectedRepositoryOperation("createCheckoutSessionRecordEffect"),
    findBillingCustomerByIdEffect: () =>
      unexpectedRepositoryOperation("findBillingCustomerByIdEffect"),
    findBillingCustomerByOrganizationEffect: () =>
      unexpectedRepositoryOperation("findBillingCustomerByOrganizationEffect"),
    findBillingCustomerByProviderEffect: () =>
      unexpectedRepositoryOperation("findBillingCustomerByProviderEffect"),
    findBillingSubscriptionByOrganizationEffect: () =>
      unexpectedRepositoryOperation("findBillingSubscriptionByOrganizationEffect"),
    findBillingSubscriptionByProviderEffect: () =>
      unexpectedRepositoryOperation("findBillingSubscriptionByProviderEffect"),
    findCheckoutSessionByIdEffect: () =>
      unexpectedRepositoryOperation("findCheckoutSessionByIdEffect"),
    findPendingCheckoutSessionByOrganizationEffect: () =>
      unexpectedRepositoryOperation("findPendingCheckoutSessionByOrganizationEffect"),
    markCheckoutSessionCompletedEffect: () =>
      unexpectedRepositoryOperation("markCheckoutSessionCompletedEffect"),
    releaseCheckoutSessionProviderAttemptEffect: () =>
      unexpectedRepositoryOperation("releaseCheckoutSessionProviderAttemptEffect"),
    upsertSubscriptionSnapshotEffect: () =>
      unexpectedRepositoryOperation("upsertSubscriptionSnapshotEffect"),
    ...overrides,
  }
}

function unexpectedRepositoryOperation<A>(operation: string): Effect.Effect<A> {
  return Effect.die(new Error(`Unexpected Payments repository operation: ${operation}`))
}

function buildBillingCustomerRecord(
  input: CreateBillingCustomerRepositoryRecordInput
): BillingCustomerRecord {
  return {
    createdAt: testDate,
    email: input.email ?? null,
    id: input.id,
    metadataJson: input.metadataJson ?? null,
    name: input.name ?? null,
    organizationId: input.organizationId,
    provider: input.provider,
    providerCustomerId: input.providerCustomerId,
    status: input.status ?? "active",
    updatedAt: testDate,
  }
}

function buildBillingCheckoutSessionRecord(
  input: CreateCheckoutSessionRepositoryRecordInput
): BillingCheckoutSessionRecord {
  return {
    billingCustomerId: input.billingCustomerId,
    cancelUrl: input.cancelUrl,
    completedAt: null,
    createdAt: testDate,
    errorSummary: null,
    expiresAt: input.expiresAt ?? null,
    id: input.id,
    idempotencyKey: input.idempotencyKey ?? null,
    metadataJson: input.metadataJson ?? null,
    mode: input.mode,
    organizationId: input.organizationId,
    pendingHostedClaimAuthoritative: true,
    provider: input.provider,
    providerAttemptStartedAt: null,
    providerCheckoutSessionId: input.providerCheckoutSessionId ?? null,
    status: input.status ?? "pending",
    successUrl: input.successUrl,
    updatedAt: testDate,
  }
}

function createFailingAuditService(): AuditService {
  const { auditService } = createAuditTestHarness()

  return {
    ...auditService,
    recordAuditEventEffect: () =>
      Effect.fail(
        new AuditRepositoryError({
          cause: new Error("Required Audit is unavailable."),
          operation: "recordPaymentsAudit",
        })
      ),
  }
}

function createAuthorization(): PaymentsAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: "key_payments_persistence",
      configId: "payments-persistence",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [{ permissions: ["create"], resource: "billing_checkout_session" }],
  }
}

function createStripeProviderStub(recordCall: (operation: string) => void): StripeBillingProvider {
  return {
    constructWebhookEventEffect: () =>
      Effect.die(new Error("Stripe webhook verification should not run.")),
    createCheckoutSessionEffect: (input) => {
      recordCall("createCheckoutSession")

      return Effect.succeed({
        expiresAt: input.expiresAt,
        providerCheckoutSessionId: "cs_custom_boundary",
        providerSubscriptionId: null,
        url: "https://checkout.example.test/cs_custom_boundary",
      })
    },
    createCustomerEffect: () => {
      recordCall("createCustomer")

      return Effect.succeed({
        providerCustomerId: "cus_custom_boundary",
      })
    },
    getFixedMonthlyPriceId: () => {
      recordCall("getFixedMonthlyPriceId")

      return "price_custom_boundary"
    },
    retrieveSubscriptionEffect: () =>
      Effect.die(new Error("Stripe subscription retrieval should not run.")),
  }
}
