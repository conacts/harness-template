# Payments Standard

Stripe payment infrastructure lives in `packages/payments`.

## Package Boundary

- `packages/payments/src/core.ts`: provider-free public contract for structural
  billing schemas, typed errors, repository and provider ports, and the
  Effect-returning service factory.
- `packages/payments/src/schema.ts` and `src/provider.ts`: provider-neutral
  billing record and external-provider vocabulary. The database billing schema
  mirrors these structural contracts without becoming a core dependency.
- `packages/payments/src/env.ts`: typed Stripe environment contract.
- `packages/payments/src/providers/stripe/*`: Stripe SDK helpers and
  Stripe-specific idempotency keys.
- `packages/payments/src/server.ts`: compatibility re-export for server-side
  Stripe helpers and the live database/Audit/Stripe service composition.
- `packages/payments/src/testing/*`: public in-memory repository and
  configurable fake provider for provider-free consumer tests.
- `packages/payments/src/audit/*`: package-local billing lifecycle audit
  actions.
- `packages/payments/src/repository.ts` and
  `packages/payments/src/repository/*`: durable billing record persistence.
- `packages/payments/src/service.ts` and `packages/payments/src/service/*`:
  Effect-backed billing record service with validation and typed failures.
- `packages/payments/src/service/transactions/*`: package-local transaction
  runners for billing row changes and required billing audit events.
- `packages/db/src/schema/billing.ts`: durable billing customer, checkout
  session, and subscription records.
- `packages/api/src/modules/payments/*`: thin API visibility for hosted
  checkout creation, Stripe webhook sync, and billing status reads.

Application payment flows should import Stripe-specific helpers from
`@repo/payments/providers/stripe` or the compatibility `@repo/payments/server`
subpath. The template owns one fixed monthly Stripe-hosted Checkout flow as a
core paid-org-access primitive. Keep richer product lookup, plan policy,
entitlements, and pricing-page behavior in the app or domain module that owns
the business model.

Consumers that supply their own persistence and provider adapters should import
`@repo/payments/core`. Importing that subpath must not load `@repo/db`, Drizzle,
Stripe, or Payments environment validation. `@repo/payments/server` and the
root compatibility entry point deliberately select the live adapters.

## Distribution And CLI Contract

Payments is an optional capability in the source-distribution contract. The
full reference variant keeps its Payments package, API routes, action manifest,
and product flows, while the kernel and smaller installations do not require
billing.

The default application CLI intentionally omits Payments commands. The current
supported operator boundary is API-first and does not need a billing command
namespace for the kernel's smoke or diagnostic workflows. Stripe credentials
remain app/provider environment inputs; do not add raw credential commands or
unauthenticated credential-management routes to justify a CLI surface.

The machine-readable decision lives on `packages/payments` in
`repository.classification.json`: `cli` is an intentionally absent surface and
the paired `allow-cli-absence` exception records the rationale. The repository
invariant report exposes that surface as `valid-absence`, and
`pnpm actions:check` validates and prints the same owner/reason. A future
Payments pack may remove the opt-out and add API-backed operator commands only
when a concrete workflow justifies them.

## Environment

The Vercel Stripe integration provisions the payment keys. The package validates
their prefixes with T3 Env:

- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`: browser-safe publishable key, `pk_`.
- `STRIPE_PUBLISHABLE_KEY`: server-readable publishable key, `pk_`.
- `STRIPE_SECRET_KEY`: server-only Stripe API key, `sk_`.
- `STRIPE_MCP_KEY`: Stripe MCP key, `ek_`.
- `STRIPE_FIXED_MONTHLY_PRICE_ID`: fixed monthly subscription Price id,
  `price_`.
- `STRIPE_WEBHOOK_SECRET`: Stripe webhook endpoint signing secret, `whsec_`.

All values are optional at package import time. Code paths that perform
server-side Stripe API calls must call `getStripeClient()` or
`getStripeSecretKey()`, which fail loudly when `STRIPE_SECRET_KEY` is missing.
Code paths that create hosted subscription checkout must call
`getStripeFixedMonthlyPriceId()`, and webhook handling must call
`getStripeWebhookSecret()` before verifying provider payloads.

The current split is app-owned: browser publishable values belong to
`apps/app/.env.local` or `apps/web/.env.local`, while server-side Stripe values
belong to `apps/api/.env.local`. Pull Development env with
`pnpm vercel:env:pull:app`, `pnpm vercel:env:pull:web`, and
`pnpm vercel:env:pull:api` after linking the Vercel projects.

Do not store real Stripe values in `packages/payments`. App-owned examples live
in `apps/app/.env.example`, `apps/web/.env.example`, and
`apps/api/.env.example`.

Use `pnpm payments:setup:stripe` after loading a sandbox `STRIPE_SECRET_KEY` to
create or reuse the template's fixed monthly Product/Price. Stripe CLI login
does not authenticate this Node script. Store the printed
`STRIPE_FIXED_MONTHLY_PRICE_ID` in the API app env. Use
`stripe listen --forward-to "$HARNESS_API_URL/webhooks/stripe"` to get the local
`STRIPE_WEBHOOK_SECRET`.

## Checkout Direction

Use Checkout Sessions for one-time payments and subscriptions unless a specific
product requirement forces a lower-level API. Start with hosted or embedded
Checkout before considering custom Payment Element flows.

## Stripe Provider Boundary

Stripe SDK imports and live Stripe API calls belong under
`packages/payments/src/providers/stripe/*`. The payments service coordinates the
sequence around provider calls and durable record writes:

1. validate package input;
2. derive durable record ids;
3. derive the Stripe idempotency key for any Stripe mutation;
4. persist the audited providerless intent when recovery needs a durable
   pre-provider anchor;
5. call the Stripe provider helper outside the transaction; and
6. attach safe provider identity or persist a terminal local transition.

Do not call the Stripe SDK from API routes, product packages, workflows, or the
payments repository. Provider code should return safe provider identifiers and
sanitized error summaries only.

Payments errors never retain a raw lower-layer `cause`. Audit, repository,
Stripe provider, and webhook-verification wrappers accept the foreign cause
only at construction and replace it with the same fixed, schema-safe redaction
marker. Public errors may retain a controlled operation, provider name, and a
public provider code obtained from an actual Stripe SDK error. Arbitrary
`Error.code` values, provider messages, request payloads, signatures, secrets,
card data, and database diagnostics must not enter JSON, structured logs, or
Effect Cause rendering. Add a stable package-owned diagnostic code when a new
failure distinction is operationally necessary; do not restore the raw cause.

## Durable Billing Records

The template starts with a thin durable billing foundation:

- `billing_customer`: one organization-scoped provider customer snapshot;
- `billing_checkout_session`: a ledger for checkout attempts created by the app;
- `billing_subscription`: a provider subscription snapshot.

These tables store safe provider identifiers, status values, idempotency keys,
redacted metadata, and lifecycle timestamps. They must not store card data,
Stripe secrets, raw webhook bodies, or full provider request payloads.

Billing rows are tenant-scoped. Checkout sessions must link to a billing
customer in the same organization, and the DB schema enforces that relationship
for checkout records. Subscription snapshots must not move an existing provider
subscription across organizations; service and repository upserts fail loudly
instead of reassigning the durable row. Omitted optional subscription fields are
treated as partial snapshot data and do not clear existing cancellation or
customer-link state unless the caller explicitly passes `null` or a new value.

Do not add richer product plan policy, entitlements, pricing-page UI, invoice
persistence, customer-portal behavior, or subscription mutation APIs until a
product flow needs them.

## Audit Events

Payments emits only product-visible lifecycle events:

- `billing.customer.created`;
- `billing.checkout.started`;
- `billing.checkout.completed`;
- `billing.subscription.updated`.

Required audit writes fail loudly. The current implementation follows the
repository-wide transaction standard documented in [`audit.md`](./audit.md):
on the default DB-backed path, the billing record write and required audit event
commit or roll back together.

The transactional billing lifecycle transitions are:

```text
transaction 1: create billing_customer -> audit billing.customer.created
transaction 2: create billing_checkout_session -> audit billing.checkout.started
transaction 3: mark checkout completed -> audit billing.checkout.completed
transaction 4: upsert billing_subscription -> audit billing.subscription.updated
```

| Transition | Service Method | Mode | Atomic Writes | External Work |
|---|---|---|---|---|
| Create billing customer | `createBillingCustomerRecordEffect` | transactional | `billing_customer`, `audit_event` | Stripe customer creation before local record, when used |
| Create checkout session record | `createCheckoutSessionRecordEffect` | transactional | `billing_checkout_session`, `audit_event` | Hosted Checkout writes the providerless intent before Stripe, then attaches safe provider identity after the call |
| Mark checkout completed | `markCheckoutSessionCompletedEffect` | transactional | `billing_checkout_session`, `audit_event` | webhook verification before local commit |
| Upsert subscription snapshot | `upsertSubscriptionSnapshotEffect` | transactional | `billing_subscription`, `audit_event` | Stripe/webhook payload normalization before local commit |
| Read billing status | `getBillingStatusEffect`, `findBillingCustomerByOrganizationEffect` | read-only | none | none |

### Persistence Composition Modes

The live `createPaymentsService` from `@repo/payments/server` uses the
repository-wide persistence vocabulary:

| Mode | Construction | Atomicity |
|---|---|---|
| omitted or `database` | The package constructs billing and Audit repositories from the same database transaction executor. Persistence overrides are rejected. | Billing state and required Audit commit or roll back together. |
| `direct` | The caller explicitly opts into standalone repository and Audit resolution. `getRepository` and `audit` are optional overrides; a lifecycle runner is rejected. | Fail-loud but non-atomic. A billing write completed before required Audit fails may remain. |
| `custom-transaction` | The caller supplies a stable root `getRepository` resolver and `runLifecycleTransactionEffect`. The runner supplies callback-scoped billing and Audit dependencies; a standalone `audit` override is rejected. | The caller owns and must test any atomicity claim. |

Repository or Audit injection never changes persistence semantics implicitly.
Invalid or unsupported combinations throw synchronously during service
construction, before repository, provider, or lifecycle work begins.

The provider-free factory from `@repo/payments/core` uses the same options but
does not invent live defaults. Core consumers must inject the repository,
Audit, provider, and transaction behavior needed by the selected mode. Missing
adapters fail at the operation boundary. Public testing helpers provide a
faithful memory repository and configurable fake provider; they return Effects
and never run Effects internally.

Direct and custom composition must resolve one stable root Payments logical
store. Repeated resolutions may return different adapter objects, but they must
observe the same state. A custom runner's transaction-scoped repository must
also align with that root view because hosted checkout reads organization state
before its short lifecycle transactions and performs provider recovery after
commit.

Lifecycle callbacks receive a repository surface limited to:

- customer and checkout creation;
- authoritative pending-checkout claim;
- customer, checkout, and provider-subscription reads needed by an audited
  transition;
- checkout completion; and
- subscription snapshot upsert.

Organization-level reads, pending-checkout preflight, clocks, durable ID
generation, Stripe calls, provider-attempt claim/release, provider identity
attachment, and recovery reads remain on the root/provider side of the
boundary. The callback type and structural boundary test protect that split.

For a completed Checkout event that names a subscription, the webhook flow
retrieves the Stripe subscription outside every database transaction, commits
the subscription snapshot plus required `billing.subscription.updated` audit,
and only then commits the Checkout completion plus required
`billing.checkout.completed` audit. Until the subscription transition is
durable, the Checkout remains `pending` and continues to block another hosted
Checkout. A retrieval, subscription persistence, or required-audit failure is
therefore safe to retry: the same webhook can finish reconciliation without a
duplicate provider Checkout in the failure window.

Checkout completion is idempotent for replayed provider notifications: if the
session is already `completed`, the service returns the existing row and does
not emit another `billing.checkout.completed` audit event. Completing
non-pending terminal sessions fails loudly with a typed state error.

Subscription webhook processing is idempotent for replayed provider event IDs:
Stripe event IDs are recorded as audit `idempotencyKey` context, and a replayed
event returns the current subscription snapshot without another subscription
upsert or `billing.subscription.updated` audit event. Subscription snapshots
created from Stripe webhook delivery also record the provider event creation
time in safe billing metadata and skip older `customer.subscription.*` events
that arrive after a newer subscription snapshot.

Hosted checkout creation is resilient to concurrent first checkout requests for
the same organization. If Stripe returns the same customer for the shared
organization idempotency key but the local customer insert loses the race to a
unique billing-customer row, the service refetches the active organization or
provider customer and continues with that row.

Hosted checkout creation rejects new subscription Checkout Sessions when the
organization already has an `active` or `trialing` subscription snapshot. This
keeps the fixed monthly template flow from creating duplicate provider
subscriptions for one organization.

Hosted checkout creation also rejects a new Checkout Session while the
organization already has a provider-attached pending Stripe checkout or a
providerless intent for a different hosted request. Clients may retry new work
after that checkout reaches a terminal state.

The hosted flow records a providerless pending checkout intent and required
`billing.checkout.started` audit event before calling Stripe. The intent owns
the stable checkout id, customer link, hosted URLs, selected fixed Stripe Price
id, Stripe idempotency key, and an explicit Checkout expiration 23 hours after
the request. The service sends that same Price and expiration to Stripe. This
keeps the complete retry window inside
Stripe's documented minimum 24-hour idempotency retention while making the
provider Session's terminal boundary durable locally.

Pending hosted intents are claimed atomically per organization and provider.
The database's partial unique constraint makes one audited intent
authoritative even when multiple requests complete their initial pending read
at the same time. A losing request returns the stable pending-state conflict
before provider I/O; it does not create another audit event or invent a second
Stripe idempotency key.

Migration from the pre-constraint schema preserves duplicate pending hosted
intents because any one of them may already name or represent a payable Stripe
Session. The newest row by creation time and id becomes the authoritative claim;
older duplicates remain pending and individually addressable for webhook
reconciliation and remain visible to the new-request gate ahead of the
authoritative claim. They are excluded only from the partial unique constraint
and cannot be resumed for provider entry. Any preserved pending row therefore
blocks a new Checkout until provider-backed evidence makes it terminal. The
migration does not delete them, clear provider identity, or force a terminal
lifecycle status without provider evidence.

Provider entry is a separate atomic claim on the authoritative intent.
`provider_attempt_started_at` prevents overlapping requests from both entering
`stripe.checkout.sessions.create`, while keeping that Stripe call outside the
intent transaction. A returned provider or attachment failure releases the
claim and records only a safe retry summary, so a compatible retry reuses the
same Price, URLs, expiration, and idempotency key. An interrupted process leaves
the attempt claimed conservatively; a compatible request may reclaim it after
the 15-minute attempt lease. Stripe's unchanged idempotency key protects that
crash-recovery call from creating another provider Session.

If Stripe succeeds but its response or the safe session-id attachment is lost,
a matching retry resumes the providerless intent with the exact same Price,
parameters, and key only while its persisted expiration remains more than
Stripe's 30-minute minimum Checkout creation horizon away. Different URLs
remain blocked during that reusable interval. Once the remaining expiration
reaches 30 minutes, the service never sends the old cutoff or key to a new
Stripe create call and returns the typed pending-state failure instead. The
ambiguous intent remains authoritative while its original Session can still be
paid and stays available for late webhook reconciliation. Local Session expiry
alone does not prove an ambiguous provider side effect is terminal: a
completion webhook can arrive after the customer finishes Checkout. At and
after the persisted expiry, the providerless intent therefore continues to
block replacement until a verified webhook reconciles it or another explicit
provider-backed transition proves it terminal. A provider-attached pending
checkout remains a conflict. Stripe calls stay outside the intent transaction.

Memory tests and deliberately non-atomic adapters use explicit `direct` mode.
That mode still fails loudly on required Audit errors, but it does not open a
lifecycle transaction and a preceding billing write is retained. Callers that
need a non-Drizzle atomic unit use explicit `custom-transaction` mode and own
the runner, root-view alignment, rollback behavior, and proof.

## API Surface

The API surface is intentionally thin:

- `POST /payments/checkout-sessions` creates or reuses the organization Stripe
  customer, creates a hosted fixed-monthly subscription Checkout Session, and
  returns the durable checkout-session record plus `checkoutUrl`; organizations
  with an existing `active` or `trialing` subscription or pending Stripe
  checkout receive a conflict before any new Stripe Checkout Session is
  created;
- `POST /webhooks/stripe` verifies Stripe's signature over the raw payload and
  syncs checkout completion and subscription snapshots;
- `GET /payments/status?organizationId=...` returns the active billing customer,
  latest subscription snapshot, and the derived paid-access status.

The route middleware keeps a coarse API-key organization gate, but the API
service must also enforce the payments action permissions from
`packages/payments/src/actions.ts` before delegating to durable billing service
methods:

- `payments.checkout_session.create` requires `billing_checkout_session:create`;
- `payments.status.get` requires `billing_status:read` for API keys. The
  browser-session adapter grants that narrow read only after it verifies the
  user's active-organization `organization:read` permission; it still reads no
  other organization's billing state.

`payments.webhook.stripe.sync` is a provider-facing system action for
`POST /webhooks/stripe`. It is gated by Stripe signature verification rather
than API-key permissions. Handled lifecycle events emit the underlying checkout
or subscription audit events; unhandled provider events are acknowledged without
product audit.

This is not a billing admin API. It does not expose broad customer management,
subscription mutation, invoice access, entitlements, pricing configuration, or
customer-portal behavior.

## Effect Boundary

`PaymentsService` owns durable billing record behavior:

- `createBillingCustomerRecordEffect`;
- `findBillingCustomerByOrganizationEffect`;
- `createCheckoutSessionRecordEffect`;
- `createHostedCheckoutSessionEffect`;
- `markCheckoutSessionCompletedEffect`;
- `syncStripeWebhookEventEffect`;
- `upsertSubscriptionSnapshotEffect`.

`paymentsServiceAccessClassifications` exhaustively records which of those
methods are product actions and which are payment-owned ports. Hosted checkout,
checkout-record creation, and billing status require service authorization.
Stripe webhook sync is the declared system action and is enforced by provider
signature verification. Customer creation/lookup, checkout completion, and
subscription snapshot writes are internal provider, callback, or
resource-reader ports restricted to the authorized hosted-checkout or verified
webhook workflow.

The service is intentionally provider-light but no longer provider-empty. It
creates the one template-owned hosted Checkout Session, verifies Stripe webhook
events through the Stripe provider boundary, and records safe billing state.
It still does not enforce entitlements, define product plan policy, expose
subscription mutation APIs, or manage invoices.

Stripe provider calls must stay outside `service/transactions/`. The
transaction runner is only for durable billing rows and required audit events.
Hosted Checkout persists its audited providerless intent first, calls Stripe
after commit, and then attaches the safe provider id. Any future sequence must
document whether its durable anchor precedes or follows the provider call. If a
future post-commit action must be dispatched reliably, write an outbox row
inside the billing transaction and dispatch it after commit.

Mutating Stripe calls must define their idempotency key strategy before adding
retries. Typed payment failures should include operation names and safe provider
codes, but never secrets, card data, full request payloads, or raw webhook
bodies.

## Local Tooling

Install the Stripe CLI on machines that work on payments. Use
[`stripe-local.md`](./stripe-local.md) for local CLI, webhook forwarding, and
Stripe MCP setup.
