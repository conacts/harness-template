# @repo/payments

Thin durable billing records and Stripe provider helpers for the harness
template.

Read `docs/harness/payments.md` before changing payment behavior.

## Scope

This package owns:

- Stripe environment validation;
- Stripe SDK helper boundaries under `src/providers/stripe/`;
- durable billing customer, checkout-session, and subscription records;
- package-local billing lifecycle audit recorders;
- Effect-backed billing service behavior;
- fixed monthly Stripe-hosted Checkout creation and webhook status sync;
- package-owned repository queries.

This package does not own product plan policy, entitlements, pricing-page UI,
invoice history, customer-portal behavior, or subscription mutation APIs.

## Entry Points

- `@repo/payments/core` is the provider-free contract. It exposes structural
  billing schemas, typed errors, the Payments repository and provider ports,
  and the Effect-returning service factory. It does not load Drizzle, the
  database client, Stripe, or payment environment modules.
- `@repo/payments/server` is the live server composition. Its
  `createPaymentsService` supplies the database, Audit, and Stripe adapters.
- `@repo/payments/testing` exposes the in-memory repository and configurable
  fake Stripe provider for deterministic consumer tests.
- `@repo/payments` remains the compatibility entry point and uses the live
  server composition.

## Error Boundary

Public Payments errors never retain foreign causes from Stripe, webhook
verification, Audit, repositories, or database transactions. Their constructors
accept those causes only to replace them with one fixed schema-safe redaction
marker. Keep diagnostics to controlled operation names, provider names, and
public codes from actual Stripe SDK errors. Never add raw causes, provider
messages, request bodies, signatures, secrets, or card data back to an error
that can reach JSON, structured logging, or Effect Cause rendering.

## Distribution And CLI Contract

Payments is an optional source-distributed capability, not a kernel dependency.
The full reference variant keeps its API and product behavior so applications
can prove hosted checkout, webhook sync, and billing status flows without making
every generated project install billing.

The default product CLI intentionally has no Payments namespace. Billing
lifecycle commands would expose neither a required agent smoke path nor a safe
credential-management boundary today; supported product calls remain API-first,
and Stripe credentials stay in the existing app/provider environment contracts.
A future Payments pack may add API-backed operator commands when a concrete
workflow justifies them.

`repository.classification.json` records `cli` as intentionally absent and
carries the rationale consumed by `pnpm invariants:report` and
`pnpm actions:check`. Adding a Payments CLI command or action surface requires
removing that opt-out in the same change.

## Transaction Matrix

| Transition | Service Method | Mode | Atomic Writes | External Work |
|---|---|---|---|---|
| Create billing customer | `createBillingCustomerRecordEffect` | transactional | `billing_customer`, `audit_event` | Stripe customer creation before local record, when used |
| Create checkout session record | `createCheckoutSessionRecordEffect` | transactional | `billing_checkout_session`, `audit_event` | Hosted Checkout persists its providerless intent before Stripe, then attaches provider identity after the call |
| Mark checkout completed | `markCheckoutSessionCompletedEffect` | transactional | `billing_checkout_session`, `audit_event` | webhook verification before local commit |
| Upsert subscription snapshot | `upsertSubscriptionSnapshotEffect` | transactional | `billing_subscription`, `audit_event` | Stripe/webhook payload normalization before local commit |
| Read billing status | `getBillingStatusEffect`, `findBillingCustomerByOrganizationEffect` | read-only | none | none |

Stripe SDK calls, webhook verification, and provider retries must stay outside
`src/service/transactions/`. The transaction runner persists safe local billing
state and required audit events only.

## Persistence Composition

`createPaymentsService` makes lifecycle persistence semantics explicit:

| `persistenceMode` | Composition | Guarantee |
|---|---|---|
| omitted or `"database"` | Payments constructs billing and Audit repositories from the same database transaction executor | Billing state and required Audit commit or roll back together |
| `"direct"` | The caller may provide `getRepository` and `audit`; otherwise the normal resolvers are used without a lifecycle transaction | Required Audit remains fail-loud, but an earlier billing write may remain |
| `"custom-transaction"` | The caller provides `getRepository` plus `runLifecycleTransactionEffect`; the runner supplies callback-scoped billing and Audit dependencies | The caller owns and must prove the atomicity guarantee |

Repository or Audit injection never silently selects direct mode. Invalid
combinations fail synchronously when the service is constructed.

Direct and custom composition must resolve one stable root Payments logical
store. A custom runner may use a different transaction-scoped adapter object,
but its view must remain aligned with that root store. Lifecycle callbacks
receive only the billing reads and writes needed for audited transitions.
Organization reads, Stripe calls, clocks, ID generation, provider-attempt
claims, provider identity attachment, and recovery remain outside.

## Smallest Provider-Free Check

The core service requires explicit adapters for lifecycle work. Tests can use
the public memory repository, fake provider, and Audit harness without loading
the database, Stripe SDK, or payment environment:

```ts
import { createAuditTestHarness } from "@repo/audit/testing"
import { createPaymentsService } from "@repo/payments/core"
import {
  createFakeStripeBillingProvider,
  createMemoryPaymentsRepository,
} from "@repo/payments/testing"
import { Effect } from "effect"

const { auditService } = createAuditTestHarness()
const repository = createMemoryPaymentsRepository()
const service = createPaymentsService({
  audit: auditService,
  getRepository: () => repository,
  persistenceMode: "direct",
  stripe: createFakeStripeBillingProvider(),
})

const health = await Effect.runPromise(service.checkHealthEffect())
```

Run Effects only at a test, process, framework, CLI, or compatibility edge.

## Standalone Consumer Check

Run the checked outside consumer when the Payments environment or public
exports change:

```bash
pnpm --filter @repo/payments test:consumer
```

The check compiles the same consumer against source and production conditions
without repository ambient environment augmentation, then runs the production
export and confirms that a missing Stripe secret still fails at the operation
boundary.

Use `pnpm --filter @repo/payments test:imports` to run the stricter core import
closure. It denies database, Drizzle, Stripe, and Payments environment modules
while completing an audited hosted-checkout lifecycle against the public test
harness in both source and production conditions.

## Service Access Classification

`paymentsServiceAccessClassifications` exhaustively separates public payment
actions from payment-owned ports. Hosted checkout and billing status require
service authorization. Stripe webhook sync is a public system action enforced
by provider signature verification. Customer creation/lookup, checkout
completion, and subscription snapshot writes are internal provider, callback,
or resource-reader ports callable only from those authorized payment workflows.
