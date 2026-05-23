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
- Keep Stripe SDK calls and Stripe mutation helpers under
  `src/providers/stripe/`.
- Keep durable billing customer, checkout-session, and subscription writes
  behind the package repository/service boundary.
- Emit only product-visible billing lifecycle audit events from `src/audit/`.
- Define idempotency behavior before adding retries around Stripe mutations.

## Do Not

- Do not add webhook secrets or webhook handling until a real Stripe webhook
  flow exists.
- Do not put product plan policy, entitlement rules, or pricing-page behavior in
  this package.
- Do not log card data, raw webhook bodies, Stripe secrets, or full provider
  request payloads.
