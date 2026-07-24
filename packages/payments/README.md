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
| Create checkout session record | `createCheckoutSessionRecordEffect` | transactional | `billing_checkout_session`, `audit_event` | Stripe Checkout Session creation before local record, when used |
| Mark checkout completed | `markCheckoutSessionCompletedEffect` | transactional | `billing_checkout_session`, `audit_event` | webhook verification before local commit |
| Upsert subscription snapshot | `upsertSubscriptionSnapshotEffect` | transactional | `billing_subscription`, `audit_event` | Stripe/webhook payload normalization before local commit |
| Read billing status | `getBillingStatusEffect`, `findBillingCustomerByOrganizationEffect` | read-only | none | none |

Stripe SDK calls, webhook verification, and provider retries must stay outside
`src/service/transactions/`. The transaction runner persists safe local billing
state and required audit events only.

## Service Access Classification

`paymentsServiceAccessClassifications` exhaustively separates public payment
actions from payment-owned ports. Hosted checkout and billing status require
service authorization. Stripe webhook sync is a public system action enforced
by provider signature verification. Customer creation/lookup, checkout
completion, and subscription snapshot writes are internal provider, callback,
or resource-reader ports callable only from those authorized payment workflows.
