# Payments Package Rules

`packages/payments` owns Stripe environment validation, server-side Stripe SDK
helpers, and durable billing record services.

## Do

- Read `docs/harness/payments.md` and `docs/harness/stripe-local.md` before
  changing payment behavior.
- Keep app-owned env examples in `apps/api` and `apps/web`; do not store real
  Stripe values in this package.
- Validate Stripe key prefixes and fail loudly when a payment workflow needs a
  missing key.
- Keep the fixed monthly Stripe Checkout and webhook sync path small,
  idempotent, and documented in `docs/harness/payments.md`.
- Keep Stripe SDK calls and Stripe mutation helpers under
  `src/providers/stripe/`.
- Keep `@repo/payments/core` free of database, Drizzle, Stripe SDK, and payment
  environment runtime imports. Compose those defaults only in the live server
  entry point.
- Keep public Payments test doubles under `src/testing/`; they must return
  Effects and let the caller choose where to run them.
- Keep durable billing customer, checkout-session, and subscription writes
  behind the package repository/service boundary.
- Emit only product-visible billing lifecycle audit events from `src/audit/`.
- Define idempotency behavior before adding retries around Stripe mutations.

## Do Not

- Do not add invoice persistence, customer-portal behavior, subscription
  mutation APIs, seat-based billing, or product plan policy unless a product
  flow needs them and `docs/harness/payments.md` is updated first.
- Do not put product plan policy, entitlement rules, or pricing-page behavior in
  this package.
- Do not log card data, raw webhook bodies, Stripe secrets, or full provider
  request payloads.
- Do not call `Effect.runPromise` or another Effect runner inside core or
  public testing helpers.
