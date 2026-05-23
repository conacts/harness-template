# Payments Standard

Stripe payment infrastructure lives in `packages/payments`.

## Package Boundary

- `packages/payments/src/env.ts`: typed Stripe environment contract.
- `packages/payments/src/server.ts`: server-side Stripe SDK helpers.
- `packages/payments/src/repository.ts`: durable billing record persistence.
- `packages/payments/src/service.ts`: Effect-backed billing record service with
  validation and typed failures.
- `packages/db/src/schema/billing.ts`: durable billing customer, checkout
  session, and subscription records.

Application payment flows should import the server client from
`@repo/payments/server` and keep product lookup, permissions, and checkout route
shape in the app or domain module that owns the business model.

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
`apps/web/.env.local`, while server-side Stripe values belong to
`apps/api/.env.local`. Pull Development env with `pnpm vercel:env:pull:web` and
`pnpm vercel:env:pull:api` after linking both Vercel projects.

Do not store real Stripe values in `packages/payments`. App-owned examples live
in `apps/web/.env.example` and `apps/api/.env.example`.

Do not add webhook secrets until the repository implements Stripe webhook
handling. Webhook signing secrets are a separate contract from API keys.

## Checkout Direction

Use Checkout Sessions for one-time payments and subscriptions unless a specific
product requirement forces a lower-level API. Start with hosted or embedded
Checkout before considering custom Payment Element flows.

## Durable Billing Records

The template starts with a thin durable billing foundation:

- `billing_customer`: one organization-scoped provider customer snapshot;
- `billing_checkout_session`: a ledger for checkout attempts created by the app;
- `billing_subscription`: a provider subscription snapshot.

These tables store safe provider identifiers, status values, idempotency keys,
redacted metadata, and lifecycle timestamps. They must not store card data,
Stripe secrets, raw webhook bodies, or full provider request payloads.

Do not add product plan policy, entitlements, pricing-page UI, invoice
persistence, or webhook route handling until a product flow needs them.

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

Mutating Stripe calls must define their idempotency key strategy before adding
retries. Typed payment failures should include operation names and safe provider
codes, but never secrets, card data, full request payloads, or raw webhook
bodies.

## Local Tooling

Install the Stripe CLI on machines that work on payments. Use
[`stripe-local.md`](./stripe-local.md) for local CLI, webhook forwarding, and
Stripe MCP setup.
