# Stripe Local Development

Stripe local behavior should use official Stripe tooling instead of repo-level
wrappers until a repeated workflow needs a stable abstraction.

## Required Tool

Install the Stripe CLI on any machine that works on payments or Stripe
webhooks:

```bash
stripe --version
```

Authenticate interactively when working as a local developer:

```bash
stripe login
```

For non-interactive provider checks, use the Vercel-provisioned
`STRIPE_SECRET_KEY` from the linked app's ignored env file:

```bash
pnpm vercel:env:pull:api
set -a
. ./apps/api/.env.local
set +a
stripe balance retrieve --api-key "$STRIPE_SECRET_KEY"
```

`stripe login` and `--api-key "$STRIPE_SECRET_KEY"` are separate paths. The
login path creates local Stripe CLI credentials for the user. The API-key path
is useful for one-off commands after Vercel Marketplace has provisioned keys.

## Useful Commands

Stream Stripe API request logs while developing payment flows:

```bash
stripe logs tail
```

Once the API owns a Stripe webhook endpoint, forward sandbox events locally:

```bash
stripe listen --forward-to "$HARNESS_API_URL/webhooks/stripe"
```

Use `--skip-verify` only when forwarding to a local HTTPS endpoint whose
certificate Stripe CLI cannot verify.

Trigger webhook events after a webhook handler exists:

```bash
stripe trigger checkout.session.completed
```

Do not add `STRIPE_WEBHOOK_SECRET` to the repo env contract until the API has a
real webhook route. Webhook signing secrets are endpoint-specific and separate
from Stripe API keys.

## Emulator Direction

A local Stripe-compatible emulator can be useful for deterministic tests that
need customers, products, prices, checkout sessions, payment intents, and
webhook delivery without touching Stripe's sandbox. Treat that as a later
harness capability, not the default path for the first payment integration.

Default to Stripe sandbox plus Stripe CLI forwarding first. Add an emulator
app/service only after we have real payment flows and repeated local tests that
are too slow, flaky, or expensive to run against the sandbox.
