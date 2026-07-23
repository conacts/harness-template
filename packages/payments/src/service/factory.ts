import { createAuditService } from "@repo/audit"
import { Effect } from "effect"

import {
  findBillingSubscriptionUpdatedAuditByIdempotencyKeyEffect,
  recordBillingCheckoutCompletedAuditEffect,
  recordBillingCheckoutStartedAuditEffect,
  recordBillingCustomerCreatedAuditEffect,
  recordBillingSubscriptionUpdatedAuditEffect,
} from "../audit/index.js"
import {
  PaymentsLinkMismatchError,
  PaymentsNotFoundError,
  PaymentsRepositoryError,
  PaymentsStateError,
} from "../errors.js"
import type { StripePriceId } from "../env.js"
import {
  createBillingCheckoutSessionId,
  createBillingCustomerId,
  createBillingSubscriptionId,
} from "../ids.js"
import {
  createStripeBillingProvider,
  type StripeCheckoutSessionCompletedWebhookEvent,
  type StripeSubscriptionWebhookEvent,
} from "../providers/stripe/billing.js"
import {
  createStripeCheckoutSessionIdempotencyKey,
  createStripeCustomerIdempotencyKey,
} from "../providers/stripe/idempotency.js"
import { createDefaultPaymentsRepositoryEffect } from "../repository/index.js"
import { requirePaymentsActionAccessEffect } from "./access.js"
import { createBillingAccessStatus } from "./billing-status.js"
import {
  ensureBillingCustomerBelongsToOrganizationEffect,
  ensureProviderSubscriptionBelongsToOrganizationEffect,
} from "./link-guards.js"
import {
  createStripeWebhookSubscriptionMetadata,
  readStripeWebhookEventCreatedAt,
} from "./stripe-webhook-metadata.js"
import type {
  BillingCheckoutSessionRecord,
  CreateBillingCustomerRecordInput as CreateBillingCustomerRepositoryRecordInput,
  CreateCheckoutSessionRecordInput as CreateCheckoutSessionRepositoryRecordInput,
  MarkCheckoutSessionCompletedRecordInput,
  UpsertSubscriptionSnapshotRecordInput as UpsertSubscriptionSnapshotRepositoryInput,
} from "../repository/index.js"
import { createPaymentsLifecycleTransactionRunner } from "./transactions/index.js"
import type {
  BillingStatus,
  CreateHostedCheckoutSessionInput,
  CreateBillingCustomerRecordInput,
  CreateCheckoutSessionRecordInput,
  CreatePaymentsServiceOptions,
  FindBillingCustomerByOrganizationInput,
  GetBillingStatusInput,
  HostedCheckoutSessionResult,
  MarkCheckoutSessionCompletedInput,
  PaymentsHealth,
  PaymentsService,
  StripeWebhookSyncResult,
  SyncStripeWebhookEventInput,
  UpsertSubscriptionSnapshotInput,
} from "./types.js"
import {
  normalizeOptionalText,
  normalizeOptionalTextIfPresent,
  normalizeRequiredTextEffect,
  normalizeRequiredUrlEffect,
} from "./validation.js"
import { createHandledWebhookResult, createUnhandledWebhookResult } from "./webhook-results.js"

const stripeCheckoutSessionLifetimeMs = 23 * 60 * 60 * 1_000
const stripeCheckoutSessionMinimumCreationHorizonMs = 30 * 60 * 1_000
const stripeCheckoutSessionProviderAttemptLeaseMs = 15 * 60 * 1_000
const checkoutIntentProviderPriceIdMetadataKey = "providerPriceId"
const checkoutProviderAttemptRetryableSummary =
  "Hosted Checkout provider attempt requires idempotent retry."

export function createPaymentsService(options: CreatePaymentsServiceOptions = {}): PaymentsService {
  const createCheckoutSessionId = options.createCheckoutSessionId ?? createBillingCheckoutSessionId
  const createCustomerId = options.createCustomerId ?? createBillingCustomerId
  const createSubscriptionId = options.createSubscriptionId ?? createBillingSubscriptionId
  const auditService = options.audit ?? createAuditService()
  const getRepository = options.getRepository
  const now = options.now ?? (() => new Date())
  const packageName = options.packageName ?? "@repo/payments"
  const stripeProvider = options.stripe ?? createStripeBillingProvider()

  const resolveRepositoryEffect = Effect.fn("payments.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultPaymentsRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "resolvePaymentsRepository",
        }),
    })
  })
  const runLifecycleTransactionEffect = createPaymentsLifecycleTransactionRunner({
    auditService,
    resolveRepositoryEffect,
    useDefaultTransaction: !getRepository && !options.audit,
  })

  const checkHealthEffect = Effect.fn("payments.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName,
    } satisfies PaymentsHealth)
  )

  const createBillingCustomerRecordEffect = Effect.fn("payments.service.createCustomer")(function* (
    input: CreateBillingCustomerRecordInput
  ) {
    const createRecordInput = {
      email: normalizeOptionalText(input.email),
      id: yield* normalizeRequiredTextEffect("billingCustomerId", input.id ?? createCustomerId()),
      metadataJson: input.metadataJson,
      name: normalizeOptionalText(input.name),
      organizationId: yield* normalizeRequiredTextEffect("organizationId", input.organizationId),
      provider: input.provider ?? "stripe",
      providerCustomerId: yield* normalizeRequiredTextEffect(
        "providerCustomerId",
        input.providerCustomerId
      ),
      status: "active",
    } satisfies CreateBillingCustomerRepositoryRecordInput

    const customer = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const record = yield* repository.createBillingCustomerRecordEffect(createRecordInput)

        yield* recordBillingCustomerCreatedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          customer: record,
        })

        return record
      })
    )

    return customer
  })

  const findBillingCustomerByOrganizationEffect = Effect.fn(
    "payments.service.findCustomerByOrganization"
  )(function* (input: FindBillingCustomerByOrganizationInput) {
    const repository = yield* resolveRepositoryEffect()

    return yield* repository.findBillingCustomerByOrganizationEffect({
      organizationId: yield* normalizeRequiredTextEffect("organizationId", input.organizationId),
      provider: input.provider ?? "stripe",
      status: "active",
    })
  })

  const getBillingStatusEffect = Effect.fn("payments.service.getBillingStatus")(function* (
    input: GetBillingStatusInput
  ) {
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    yield* requirePaymentsActionAccessEffect({
      actionId: "payments.status.get",
      authorization: input.authorization,
      organizationId,
    })

    const repository = yield* resolveRepositoryEffect()
    const provider = input.provider ?? "stripe"
    const customer = yield* repository.findBillingCustomerByOrganizationEffect({
      organizationId,
      provider,
      status: "active",
    })
    const subscription = yield* repository.findBillingSubscriptionByOrganizationEffect({
      organizationId,
      provider,
    })

    return {
      access: createBillingAccessStatus(subscription),
      customer,
      subscription,
    } satisfies BillingStatus
  })

  const prepareCheckoutSessionRecordEffect = Effect.fn("payments.service.prepareCheckoutSession")(
    function* (input: CreateCheckoutSessionRecordInput) {
      const billingCheckoutSessionId = yield* normalizeRequiredTextEffect(
        "billingCheckoutSessionId",
        input.id ?? createCheckoutSessionId()
      )
      const organizationId = yield* normalizeRequiredTextEffect(
        "organizationId",
        input.organizationId
      )
      yield* requirePaymentsActionAccessEffect({
        actionId: "payments.checkout_session.create",
        authorization: input.authorization,
        organizationId,
      })
      const billingCustomerId = yield* normalizeRequiredTextEffect(
        "billingCustomerId",
        input.billingCustomerId
      )
      const provider = input.provider ?? "stripe"

      return {
        billingCustomerId,
        cancelUrl: yield* normalizeRequiredUrlEffect("cancelUrl", input.cancelUrl),
        expiresAt: input.expiresAt,
        id: billingCheckoutSessionId,
        idempotencyKey:
          normalizeOptionalText(input.idempotencyKey) ??
          createStripeCheckoutSessionIdempotencyKey({
            billingCheckoutSessionId,
            organizationId,
          }),
        metadataJson: input.metadataJson,
        mode: input.mode,
        organizationId,
        provider,
        providerCheckoutSessionId: normalizeOptionalText(input.providerCheckoutSessionId),
        status: "pending",
        successUrl: yield* normalizeRequiredUrlEffect("successUrl", input.successUrl),
      } satisfies CreateCheckoutSessionRepositoryRecordInput
    }
  )

  const createHostedCheckoutSessionEffect = Effect.fn(
    "payments.service.createHostedCheckoutSession"
  )(function* (input: CreateHostedCheckoutSessionInput) {
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    yield* requirePaymentsActionAccessEffect({
      actionId: "payments.checkout_session.create",
      authorization: input.authorization,
      organizationId,
    })

    const cancelUrl = yield* normalizeRequiredUrlEffect("cancelUrl", input.cancelUrl)
    const successUrl = yield* normalizeRequiredUrlEffect("successUrl", input.successUrl)
    const repository = yield* resolveRepositoryEffect()
    const existingSubscription = yield* repository.findBillingSubscriptionByOrganizationEffect({
      organizationId,
      provider: "stripe",
    })
    const existingAccess = createBillingAccessStatus(existingSubscription)

    if (existingAccess.active && existingSubscription) {
      return yield* Effect.fail(
        new PaymentsStateError({
          action: "create hosted checkout session",
          resourceId: existingSubscription.id,
          resourceType: "subscription",
          status: existingSubscription.status,
        })
      )
    }

    const pendingCheckoutSession = yield* repository.findPendingCheckoutSessionByOrganizationEffect(
      {
        organizationId,
        provider: "stripe",
      }
    )

    if (pendingCheckoutSession && !pendingCheckoutSession.pendingHostedClaimAuthoritative) {
      return yield* Effect.fail(
        new PaymentsStateError({
          action: "create hosted checkout session",
          resourceId: pendingCheckoutSession.id,
          resourceType: "checkout_session",
          status: pendingCheckoutSession.status,
        })
      )
    }

    const requestedAt = now()
    const resumableCheckout = resolveResumableCheckoutIntent(pendingCheckoutSession, requestedAt)
    const resumableCheckoutIntent = resumableCheckout?.checkoutSession ?? null

    if (
      pendingCheckoutSession &&
      (!resumableCheckoutIntent ||
        resumableCheckoutIntent.cancelUrl !== cancelUrl ||
        resumableCheckoutIntent.successUrl !== successUrl)
    ) {
      return yield* Effect.fail(
        new PaymentsStateError({
          action: "create hosted checkout session",
          resourceId: pendingCheckoutSession.id,
          resourceType: "checkout_session",
          status: pendingCheckoutSession.status,
        })
      )
    }

    const customer = resumableCheckoutIntent
      ? yield* ensureBillingCustomerBelongsToOrganizationEffect(repository, {
          billingCustomerId: resumableCheckoutIntent.billingCustomerId,
          expectedOrganizationId: organizationId,
          expectedProvider: "stripe",
        })
      : yield* findOrCreateStripeBillingCustomerEffect({
          actor: input.actor,
          context: input.context,
          customerEmail: input.customerEmail,
          customerName: input.customerName,
          organizationId,
        })
    const billingCheckoutSessionId = resumableCheckoutIntent
      ? resumableCheckoutIntent.id
      : yield* normalizeRequiredTextEffect("billingCheckoutSessionId", createCheckoutSessionId())
    const idempotencyKey =
      resumableCheckoutIntent?.idempotencyKey ??
      createStripeCheckoutSessionIdempotencyKey({
        billingCheckoutSessionId,
        organizationId,
      })
    const expiresAt =
      resumableCheckoutIntent?.expiresAt ?? createStripeCheckoutSessionExpiresAt(requestedAt)
    const priceId = resumableCheckout?.priceId ?? stripeProvider.getFixedMonthlyPriceId()
    const checkoutIntent = resumableCheckoutIntent
      ? resumableCheckoutIntent
      : yield* claimHostedCheckoutSessionRecordEffect({
          actor: input.actor,
          authorization: input.authorization,
          billingCustomerId: customer.id,
          cancelUrl,
          context: input.context,
          expiresAt,
          id: billingCheckoutSessionId,
          idempotencyKey,
          metadataJson: {
            checkoutUrlRequested: true,
            [checkoutIntentProviderPriceIdMetadataKey]: priceId,
          },
          mode: "subscription",
          organizationId,
          successUrl,
        }).pipe(
          Effect.flatMap((claim) =>
            claim.created
              ? Effect.succeed(claim.checkoutSession)
              : Effect.fail(
                  new PaymentsStateError({
                    action: "create hosted checkout session",
                    resourceId: claim.checkoutSession.id,
                    resourceType: "checkout_session",
                    status: claim.checkoutSession.status,
                  })
                )
          )
        )
    const providerAttemptedAt = now()
    const claimedProviderAttempt = yield* repository.claimCheckoutSessionProviderAttemptEffect({
      attemptedAt: providerAttemptedAt,
      checkoutSessionId: checkoutIntent.id,
      organizationId,
      retryBefore: new Date(
        providerAttemptedAt.getTime() - stripeCheckoutSessionProviderAttemptLeaseMs
      ),
    })

    if (!claimedProviderAttempt) {
      return yield* Effect.fail(
        new PaymentsStateError({
          action: "create hosted checkout session",
          resourceId: checkoutIntent.id,
          resourceType: "checkout_session",
          status: checkoutIntent.status,
        })
      )
    }

    const providerResult = yield* Effect.gen(function* () {
      const providerCheckoutSession = yield* stripeProvider.createCheckoutSessionEffect({
        billingCheckoutSessionId: checkoutIntent.id,
        billingCustomerId: checkoutIntent.billingCustomerId,
        cancelUrl: checkoutIntent.cancelUrl,
        expiresAt,
        idempotencyKey,
        organizationId,
        priceId,
        providerCustomerId: customer.providerCustomerId,
        successUrl: checkoutIntent.successUrl,
      })
      const attachedCheckoutSession = yield* repository.attachCheckoutSessionProviderEffect({
        checkoutSessionId: checkoutIntent.id,
        expiresAt: providerCheckoutSession.expiresAt,
        organizationId,
        providerCheckoutSessionId: providerCheckoutSession.providerCheckoutSessionId,
      })
      const checkoutSession =
        attachedCheckoutSession ??
        (yield* resolveAttachedCheckoutSessionEffect({
          checkoutSessionId: checkoutIntent.id,
          organizationId,
          providerCheckoutSessionId: providerCheckoutSession.providerCheckoutSessionId,
        }))

      return {
        checkoutSession,
        provider: providerCheckoutSession,
      } satisfies HostedCheckoutSessionResult
    }).pipe(
      Effect.catch((error) =>
        repository
          .releaseCheckoutSessionProviderAttemptEffect({
            attemptedAt: providerAttemptedAt,
            checkoutSessionId: checkoutIntent.id,
            errorSummary: checkoutProviderAttemptRetryableSummary,
            organizationId,
          })
          .pipe(Effect.flatMap(() => Effect.fail(error)))
      )
    )

    return providerResult
  })

  const createCheckoutSessionRecordEffect = Effect.fn("payments.service.createCheckoutSession")(
    function* (input: CreateCheckoutSessionRecordInput) {
      const createRecordInput = yield* prepareCheckoutSessionRecordEffect(input)

      const checkoutSession = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
        Effect.gen(function* () {
          yield* ensureBillingCustomerBelongsToOrganizationEffect(repository, {
            billingCustomerId: createRecordInput.billingCustomerId,
            expectedOrganizationId: createRecordInput.organizationId,
            expectedProvider: createRecordInput.provider,
          })

          const record = yield* repository.createCheckoutSessionRecordEffect(createRecordInput)

          yield* recordBillingCheckoutStartedAuditEffect(auditService, {
            actor: input.actor,
            checkoutSession: record,
            context: input.context,
          })

          return record
        })
      )

      return checkoutSession
    }
  )

  const claimHostedCheckoutSessionRecordEffect = Effect.fn(
    "payments.service.claimHostedCheckoutSession"
  )(function* (input: CreateCheckoutSessionRecordInput) {
    const createRecordInput = yield* prepareCheckoutSessionRecordEffect(input)

    return yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        yield* ensureBillingCustomerBelongsToOrganizationEffect(repository, {
          billingCustomerId: createRecordInput.billingCustomerId,
          expectedOrganizationId: createRecordInput.organizationId,
          expectedProvider: createRecordInput.provider,
        })

        const claim = yield* repository.claimPendingCheckoutSessionRecordEffect(createRecordInput)

        if (claim.created) {
          yield* recordBillingCheckoutStartedAuditEffect(auditService, {
            actor: input.actor,
            checkoutSession: claim.checkoutSession,
            context: input.context,
          })
        }

        return claim
      })
    )
  })

  const markCheckoutSessionCompletedEffect = Effect.fn(
    "payments.service.markCheckoutSessionCompleted"
  )(function* (input: MarkCheckoutSessionCompletedInput) {
    const checkoutSessionId = yield* normalizeRequiredTextEffect(
      "checkoutSessionId",
      input.checkoutSessionId
    )
    const markCompletedInput = {
      checkoutSessionId,
      completedAt: input.completedAt ?? now(),
      metadataJson: input.metadataJson,
      organizationId: yield* normalizeRequiredTextEffect("organizationId", input.organizationId),
      providerCheckoutSessionId: normalizeOptionalTextIfPresent(input.providerCheckoutSessionId),
    } satisfies MarkCheckoutSessionCompletedRecordInput

    const record = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const existing = yield* repository.findCheckoutSessionByIdEffect({
          checkoutSessionId,
          organizationId: markCompletedInput.organizationId,
        })

        if (!existing) {
          return yield* Effect.fail(
            new PaymentsNotFoundError({
              resourceId: checkoutSessionId,
              resourceType: "checkout_session",
            })
          )
        }

        if (existing.status === "completed") {
          return existing
        }

        if (existing.status !== "pending") {
          return yield* Effect.fail(
            new PaymentsStateError({
              action: "completed",
              resourceId: checkoutSessionId,
              resourceType: "checkout_session",
              status: existing.status,
            })
          )
        }

        const completed = yield* repository.markCheckoutSessionCompletedEffect(markCompletedInput)

        if (!completed) {
          const current = yield* repository.findCheckoutSessionByIdEffect({
            checkoutSessionId,
            organizationId: markCompletedInput.organizationId,
          })

          if (current?.status === "completed") {
            return current
          }

          return yield* Effect.fail(
            new PaymentsStateError({
              action: "completed",
              resourceId: checkoutSessionId,
              resourceType: "checkout_session",
              status: current?.status ?? "missing",
            })
          )
        }

        yield* recordBillingCheckoutCompletedAuditEffect(auditService, {
          actor: input.actor,
          checkoutSession: completed,
          context: input.context,
        })

        return completed
      })
    )

    return record
  })

  const upsertSubscriptionSnapshotEffect = Effect.fn("payments.service.upsertSubscription")(
    function* (input: UpsertSubscriptionSnapshotInput) {
      const organizationId = yield* normalizeRequiredTextEffect(
        "organizationId",
        input.organizationId
      )
      const provider = input.provider ?? "stripe"
      const billingCustomerId = normalizeOptionalTextIfPresent(input.billingCustomerId)
      const providerSubscriptionId = yield* normalizeRequiredTextEffect(
        "providerSubscriptionId",
        input.providerSubscriptionId
      )
      const upsertInput = {
        billingCustomerId,
        cancelAtPeriodEnd: input.cancelAtPeriodEnd,
        canceledAt: input.canceledAt,
        currentPeriodEnd: input.currentPeriodEnd,
        currentPeriodStart: input.currentPeriodStart,
        id: yield* normalizeRequiredTextEffect(
          "billingSubscriptionId",
          input.id ?? createSubscriptionId()
        ),
        metadataJson: input.metadataJson,
        organizationId,
        provider,
        providerPriceId: normalizeOptionalTextIfPresent(input.providerPriceId),
        providerSubscriptionId,
        status: input.status,
        trialEnd: input.trialEnd,
        trialStart: input.trialStart,
      } satisfies UpsertSubscriptionSnapshotRepositoryInput

      const subscription = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
        Effect.gen(function* () {
          if (billingCustomerId) {
            yield* ensureBillingCustomerBelongsToOrganizationEffect(repository, {
              billingCustomerId,
              expectedOrganizationId: organizationId,
              expectedProvider: provider,
            })
          }

          const existingSubscription = yield* ensureProviderSubscriptionBelongsToOrganizationEffect(
            repository,
            {
              expectedOrganizationId: organizationId,
              provider,
              providerSubscriptionId,
            }
          )

          if (existingSubscription) {
            const existingAudit = yield* findBillingSubscriptionUpdatedAuditByIdempotencyKeyEffect(
              auditService,
              {
                context: input.context,
                subscription: existingSubscription,
              }
            )

            if (existingAudit) {
              return existingSubscription
            }
          }

          const record = yield* repository.upsertSubscriptionSnapshotEffect(upsertInput)

          yield* recordBillingSubscriptionUpdatedAuditEffect(auditService, {
            actor: input.actor,
            context: input.context,
            subscription: record,
          })

          return record
        })
      )

      return subscription
    }
  )

  const syncStripeWebhookEventEffect = Effect.fn("payments.service.syncStripeWebhookEvent")(
    function* (input: SyncStripeWebhookEventInput) {
      const event = yield* stripeProvider.constructWebhookEventEffect(input)

      switch (event.kind) {
        case "checkout_session_completed":
          return yield* syncStripeCheckoutSessionCompletedEventEffect(event)
        case "subscription_updated":
          return yield* syncStripeSubscriptionSnapshotEventEffect(event)
        case "unhandled":
          return {
            eventId: event.eventId,
            eventType: event.eventType,
            handled: false,
            received: true,
          } satisfies StripeWebhookSyncResult
      }
    }
  )

  return {
    checkHealthEffect,
    createBillingCustomerRecordEffect,
    createCheckoutSessionRecordEffect,
    createHostedCheckoutSessionEffect,
    findBillingCustomerByOrganizationEffect,
    getBillingStatusEffect,
    markCheckoutSessionCompletedEffect,
    syncStripeWebhookEventEffect,
    upsertSubscriptionSnapshotEffect,
  }

  function findOrCreateStripeBillingCustomerEffect(input: {
    readonly actor?: CreateHostedCheckoutSessionInput["actor"]
    readonly context?: CreateHostedCheckoutSessionInput["context"]
    readonly customerEmail?: string | null
    readonly customerName?: string | null
    readonly organizationId: string
  }) {
    return Effect.gen(function* () {
      const existingCustomer = yield* findBillingCustomerByOrganizationEffect({
        organizationId: input.organizationId,
      })

      if (existingCustomer) {
        return existingCustomer
      }

      const idempotencyKey = createStripeCustomerIdempotencyKey({
        organizationId: input.organizationId,
      })
      const providerCustomer = yield* stripeProvider.createCustomerEffect({
        email: normalizeOptionalText(input.customerEmail),
        idempotencyKey,
        name: normalizeOptionalText(input.customerName),
        organizationId: input.organizationId,
      })

      return yield* createBillingCustomerRecordEffect({
        actor: input.actor,
        context: input.context,
        email: input.customerEmail,
        name: input.customerName,
        organizationId: input.organizationId,
        providerCustomerId: providerCustomer.providerCustomerId,
      }).pipe(
        Effect.catchTag("PaymentsRepositoryError", (error) =>
          reuseStripeBillingCustomerAfterCreateConflictEffect({
            error,
            organizationId: input.organizationId,
            providerCustomerId: providerCustomer.providerCustomerId,
          })
        )
      )
    })
  }

  function reuseStripeBillingCustomerAfterCreateConflictEffect(input: {
    readonly error: PaymentsRepositoryError
    readonly organizationId: string
    readonly providerCustomerId: string
  }) {
    return Effect.gen(function* () {
      const repository = yield* resolveRepositoryEffect()
      const activeOrganizationCustomer = yield* repository.findBillingCustomerByOrganizationEffect({
        organizationId: input.organizationId,
        provider: "stripe",
        status: "active",
      })

      if (activeOrganizationCustomer) {
        return activeOrganizationCustomer
      }

      const activeProviderCustomer = yield* repository.findBillingCustomerByProviderEffect({
        provider: "stripe",
        providerCustomerId: input.providerCustomerId,
        status: "active",
      })

      if (!activeProviderCustomer) {
        return yield* Effect.fail(input.error)
      }

      if (activeProviderCustomer.organizationId !== input.organizationId) {
        return yield* Effect.fail(
          new PaymentsLinkMismatchError({
            leftResourceId: input.providerCustomerId,
            leftResourceType: "provider_customer",
            rightResourceId: input.organizationId,
            rightResourceType: "organization",
          })
        )
      }

      return activeProviderCustomer
    })
  }

  function resolveAttachedCheckoutSessionEffect(input: {
    readonly checkoutSessionId: string
    readonly organizationId: string
    readonly providerCheckoutSessionId: string
  }) {
    return Effect.gen(function* () {
      const repository = yield* resolveRepositoryEffect()
      const current = yield* repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: input.checkoutSessionId,
        organizationId: input.organizationId,
      })

      if (current?.providerCheckoutSessionId === input.providerCheckoutSessionId) {
        return current
      }

      return yield* Effect.fail(
        new PaymentsStateError({
          action: "attach provider checkout session",
          resourceId: input.checkoutSessionId,
          resourceType: "checkout_session",
          status: current?.status ?? "missing",
        })
      )
    })
  }

  function syncStripeCheckoutSessionCompletedEventEffect(
    event: StripeCheckoutSessionCompletedWebhookEvent
  ) {
    return Effect.gen(function* () {
      const checkoutSession = event.checkoutSession

      if (!checkoutSession.organizationId || !checkoutSession.billingCheckoutSessionId) {
        return createUnhandledWebhookResult(event)
      }

      const repository = yield* resolveRepositoryEffect()
      const durableCheckoutSession = yield* repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: checkoutSession.billingCheckoutSessionId,
        organizationId: checkoutSession.organizationId,
      })

      if (!durableCheckoutSession) {
        return yield* Effect.fail(
          new PaymentsNotFoundError({
            resourceId: checkoutSession.billingCheckoutSessionId,
            resourceType: "checkout_session",
          })
        )
      }

      if (
        durableCheckoutSession.status !== "pending" &&
        durableCheckoutSession.status !== "completed"
      ) {
        return yield* Effect.fail(
          new PaymentsStateError({
            action: "completed",
            resourceId: checkoutSession.billingCheckoutSessionId,
            resourceType: "checkout_session",
            status: durableCheckoutSession.status,
          })
        )
      }

      if (checkoutSession.providerSubscriptionId) {
        const subscription = yield* stripeProvider.retrieveSubscriptionEffect({
          providerSubscriptionId: checkoutSession.providerSubscriptionId,
        })
        const existingSubscription = yield* findStripeBillingSubscriptionByProviderEffect(
          subscription.providerSubscriptionId
        )

        yield* upsertSubscriptionSnapshotEffect({
          actor: {
            id: "stripe",
            type: "system",
          },
          billingCustomerId:
            subscription.billingCustomerId ??
            checkoutSession.billingCustomerId ??
            durableCheckoutSession.billingCustomerId,
          cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          canceledAt: subscription.canceledAt,
          context: {
            idempotencyKey: event.eventId,
            requestId: event.eventId,
          },
          currentPeriodEnd: subscription.currentPeriodEnd,
          currentPeriodStart: subscription.currentPeriodStart,
          metadataJson: createStripeWebhookSubscriptionMetadata(subscription.metadataJson, event, {
            existingMetadata: existingSubscription?.metadataJson,
          }),
          organizationId: subscription.organizationId ?? checkoutSession.organizationId,
          providerPriceId: subscription.providerPriceId,
          providerSubscriptionId: subscription.providerSubscriptionId,
          status: subscription.status,
          trialEnd: subscription.trialEnd,
          trialStart: subscription.trialStart,
        })
      }

      yield* markCheckoutSessionCompletedEffect({
        actor: {
          id: "stripe",
          type: "system",
        },
        checkoutSessionId: checkoutSession.billingCheckoutSessionId,
        completedAt: checkoutSession.completedAt,
        context: {
          idempotencyKey: event.eventId,
          requestId: event.eventId,
        },
        metadataJson: checkoutSession.metadataJson,
        organizationId: checkoutSession.organizationId,
        providerCheckoutSessionId: checkoutSession.providerCheckoutSessionId,
      })

      return createHandledWebhookResult(event)
    })
  }

  function syncStripeSubscriptionSnapshotEventEffect(event: StripeSubscriptionWebhookEvent) {
    return Effect.gen(function* () {
      const subscription = event.subscription
      const resolvedScope = yield* resolveStripeSubscriptionScopeEffect(subscription)

      if (!resolvedScope) {
        return createUnhandledWebhookResult(event)
      }

      if (
        yield* isOlderStripeSubscriptionWebhookEventEffect({
          eventCreatedAt: event.eventCreatedAt,
          providerSubscriptionId: subscription.providerSubscriptionId,
        })
      ) {
        return createHandledWebhookResult(event)
      }

      yield* upsertSubscriptionSnapshotEffect({
        actor: {
          id: "stripe",
          type: "system",
        },
        billingCustomerId: resolvedScope.billingCustomerId,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
        canceledAt: subscription.canceledAt,
        context: {
          idempotencyKey: event.eventId,
          requestId: event.eventId,
        },
        currentPeriodEnd: subscription.currentPeriodEnd,
        currentPeriodStart: subscription.currentPeriodStart,
        metadataJson: createStripeWebhookSubscriptionMetadata(subscription.metadataJson, event),
        organizationId: resolvedScope.organizationId,
        providerPriceId: subscription.providerPriceId,
        providerSubscriptionId: subscription.providerSubscriptionId,
        status: subscription.status,
        trialEnd: subscription.trialEnd,
        trialStart: subscription.trialStart,
      })

      return createHandledWebhookResult(event)
    })
  }

  function isOlderStripeSubscriptionWebhookEventEffect(input: {
    readonly eventCreatedAt: Date
    readonly providerSubscriptionId: string
  }) {
    return Effect.gen(function* () {
      const existing = yield* findStripeBillingSubscriptionByProviderEffect(
        input.providerSubscriptionId
      )
      const existingEventCreatedAt = readStripeWebhookEventCreatedAt(existing?.metadataJson)

      return (
        existingEventCreatedAt !== null &&
        input.eventCreatedAt.getTime() < existingEventCreatedAt.getTime()
      )
    })
  }

  function resolveStripeSubscriptionScopeEffect(input: {
    readonly billingCustomerId: string | null
    readonly organizationId: string | null
    readonly providerSubscriptionId: string
  }) {
    return Effect.gen(function* () {
      if (input.organizationId) {
        return {
          billingCustomerId: input.billingCustomerId,
          organizationId: input.organizationId,
        }
      }

      const existing = yield* findStripeBillingSubscriptionByProviderEffect(
        input.providerSubscriptionId
      )

      if (!existing) {
        return null
      }

      return {
        billingCustomerId: input.billingCustomerId ?? existing.billingCustomerId,
        organizationId: existing.organizationId,
      }
    })
  }

  function findStripeBillingSubscriptionByProviderEffect(providerSubscriptionId: string) {
    return Effect.gen(function* () {
      const repository = yield* resolveRepositoryEffect()

      return yield* repository.findBillingSubscriptionByProviderEffect({
        provider: "stripe",
        providerSubscriptionId,
      })
    })
  }
}

function createStripeCheckoutSessionExpiresAt(requestedAt: Date): Date {
  return new Date(
    Math.floor((requestedAt.getTime() + stripeCheckoutSessionLifetimeMs) / 1_000) * 1_000
  )
}

function resolveResumableCheckoutIntent(
  checkoutSession: BillingCheckoutSessionRecord | null,
  requestedAt: Date
): {
  readonly checkoutSession: BillingCheckoutSessionRecord
  readonly priceId: StripePriceId
} | null {
  const priceId = readCheckoutIntentProviderPriceId(checkoutSession)

  if (
    !checkoutSession ||
    checkoutSession.mode !== "subscription" ||
    checkoutSession.providerCheckoutSessionId ||
    !checkoutSession.idempotencyKey ||
    !checkoutSession.expiresAt ||
    !priceId ||
    checkoutSession.expiresAt.getTime() <=
      requestedAt.getTime() + stripeCheckoutSessionMinimumCreationHorizonMs
  ) {
    return null
  }

  return {
    checkoutSession,
    priceId,
  }
}

function readCheckoutIntentProviderPriceId(
  checkoutSession: BillingCheckoutSessionRecord | null
): StripePriceId | null {
  const value = checkoutSession?.metadataJson?.[checkoutIntentProviderPriceIdMetadataKey]

  if (typeof value !== "string" || !value.startsWith("price_") || value.length <= "price_".length) {
    return null
  }

  return value as StripePriceId
}
