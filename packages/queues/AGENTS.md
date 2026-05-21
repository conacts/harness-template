# Queues Package Rules

`packages/queues` owns provider-facing Vercel Queues helpers.

## Do

- Read `docs/harness/queues.md` before changing topics, event envelopes,
  publishers, or consumers.
- Keep topic naming, event validation, publisher failures, and consumer helper
  behavior here.
- Keep feature-specific handlers in their API module, not in this package.
- Use Effect for publisher and consumer behavior that has typed failures or
  remote IO.

## Do Not

- Do not add a queue API token environment variable; Vercel authenticates queue
  access through the platform/OIDC model.
- Do not turn queues into public webhooks inside this package.
- Do not publish directly from frontend apps or CLI commands when the API should
  own the product action.
