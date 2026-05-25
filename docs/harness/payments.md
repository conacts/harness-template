# Payments Standard

Stripe payment infrastructure lives in `packages/payments`.

## Package Boundary

- `packages/payments/src/env.ts`: typed Stripe environment contract.
- `packages/payments/src/providers/stripe/*`: Stripe SDK helpers and
  Stripe-specific idempotency keys.
- `packages/payments/src/server.ts`: compatibility re-export for server-side
  Stripe helpers.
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
- `packages/api/src/modules/payments/*`: thin API visibility for checkout
  record creation and billing status reads.

Application payment flows should import Stripe-specific helpers from
`@repo/payments/providers/stripe` or the compatibility `@repo/payments/server`
subpath. Keep product lookup, permissions, and checkout route shape in the app
or domain module that owns the business model.

## Environment

The Vercel Stripe integration provisions the payment keys. The package validates
their prefixes with T3 Env:

- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`: browser-safe publishable key, `pk_`.
- `STRIPE_PUBLISHABLE_KEY`: server-readable publishable key, `pk_`.
- `STRIPE_SECRET_KEY`: server-only Stripe API key, `sk_`.
- `STRIPE_MCP_KEY`: Stripe MCP key, `ek_`.

All values are optional at package import time. Code paths that perform
server-side Stripe API calls must call `getStripeClient()` or
`getStripeSecretKey()`, which fail loudly when `STRIPE_SECRET_KEY` is missing.

The current split is app-owned: browser publishable values belong to
`apps/app/.env.local` or `apps/web/.env.local`, while server-side Stripe values
belong to `apps/api/.env.local`. Pull Development env with
`pnpm vercel:env:pull:app`, `pnpm vercel:env:pull:web`, and
`pnpm vercel:env:pull:api` after linking the Vercel projects.

Do not store real Stripe values in `packages/payments`. App-owned examples live
in `apps/app/.env.example`, `apps/web/.env.example`, and
`apps/api/.env.example`.

Do not add webhook secrets until the repository implements Stripe webhook
handling. Webhook signing secrets are a separate contract from API keys.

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
4. call the Stripe provider helper;
5. persist the durable billing record or terminal failure state.

Do not call the Stripe SDK from API routes, product packages, workflows, or the
payments repository. Provider code should return safe provider identifiers and
sanitized error summaries only.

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

Do not add product plan policy, entitlements, pricing-page UI, invoice
persistence, or webhook route handling until a product flow needs them.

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
| Create checkout session record | `createCheckoutSessionRecordEffect` | transactional | `billing_checkout_session`, `audit_event` | Stripe Checkout Session creation before local record, when used |
| Mark checkout completed | `markCheckoutSessionCompletedEffect` | transactional | `billing_checkout_session`, `audit_event` | webhook verification before local commit |
| Upsert subscription snapshot | `upsertSubscriptionSnapshotEffect` | transactional | `billing_subscription`, `audit_event` | Stripe/webhook payload normalization before local commit |
| Read billing status | `getBillingStatusEffect`, `findBillingCustomerByOrganizationEffect` | read-only | none | none |

Checkout completion is idempotent for replayed provider notifications: if the
session is already `completed`, the service returns the existing row and does
not emit another `billing.checkout.completed` audit event. Completing
non-pending terminal sessions fails loudly with a typed state error.

Custom repository or audit-service injection uses the direct transaction runner
for memory tests and explicit adapters. That path still fails loudly on audit
errors, but it does not open a database transaction.

## API Surface

The API surface is intentionally thin:

- `POST /payments/checkout-sessions` creates a durable checkout-session record;
- `GET /payments/status?organizationId=...` returns the active billing customer
  and latest subscription snapshot.

The route middleware keeps a coarse API-key organization gate, but the API
service must also enforce the payments action permissions from
`packages/payments/src/actions.ts` before delegating to durable billing service
methods:

- `payments.checkout_session.create` requires `billing_checkout_session:create`;
- `payments.status.get` requires `billing_status:read`.

This is not a billing admin API. It does not expose broad customer management,
subscription mutation, invoice access, entitlements, or webhook behavior.

## Effect Boundary

`PaymentsService` owns durable billing record behavior:

- `createBillingCustomerRecordEffect`;
- `findBillingCustomerByOrganizationEffect`;
- `createCheckoutSessionRecordEffect`;
- `markCheckoutSessionCompletedEffect`;
- `upsertSubscriptionSnapshotEffect`.

The service is intentionally provider-light. It records safe billing state that
app-owned routes, webhooks, or workflows can use later, but it does not create
live Stripe Checkout Sessions, verify webhooks, enforce entitlements, or define
product plan policy yet.

Stripe provider calls must stay outside `service/transactions/`. The
transaction runner is only for durable billing rows and required audit events.
If a future API route or workflow calls Stripe before creating a local record,
the Stripe call happens before the transaction; if a future post-commit action
must be reliable, write an outbox row inside the billing transaction and
dispatch it after commit.

Mutating Stripe calls must define their idempotency key strategy before adding
retries. Typed payment failures should include operation names and safe provider
codes, but never secrets, card data, full request payloads, or raw webhook
bodies.

## Local Tooling

Install the Stripe CLI on machines that work on payments. Use
[`stripe-local.md`](./stripe-local.md) for local CLI, webhook forwarding, and
Stripe MCP setup.
