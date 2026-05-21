# Payments Package Rules

`packages/payments` owns Stripe environment validation and server-side Stripe
SDK helpers.

## Do

- Read `docs/harness/payments.md` and `docs/harness/stripe-local.md` before
  changing payment behavior.
- Keep app-owned env examples in `apps/api` and `apps/web`; do not store real
  Stripe values in this package.
- Validate Stripe key prefixes and fail loudly when a payment workflow needs a
  missing key.
- Define idempotency behavior before adding retries around Stripe mutations.

## Do Not

- Do not add webhook secrets or webhook handling until a real Stripe webhook
  flow exists.
- Do not introduce `PaymentsService` while this package only owns env
  validation and client construction.
- Do not log card data, raw webhook bodies, Stripe secrets, or full provider
  request payloads.
