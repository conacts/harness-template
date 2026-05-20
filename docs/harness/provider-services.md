# Provider Service Standard

Provider integrations should stay boring: package code owns typed provider
behavior, app code owns local processes, and the harness owns per-worktree
resource derivation.

## When To Add An App

Add `apps/<provider>` only when the provider needs a long-running local process,
preview UI, emulator, webhook receiver, or dashboard. Otherwise, keep the
integration package-only.

Current examples:

- `packages/storage`: package-only because Vercel Blob has no local service in
  this harness.
- `packages/payments`: package-only until Stripe webhook development needs a
  local process.
- `apps/email` plus `packages/email`: local preview UI plus shared templates and
  delivery helpers.
- `apps/studio` plus `packages/db`: local database UI plus shared schema and
  client code.
- `packages/queues`: package-only because Vercel Queues is a hosted Vercel
  runtime primitive for internal async work. It is not a public webhook relay and
  does not need a local long-running app in this harness.

## Boundaries

- `packages/<provider>` owns env validation, typed client/server helpers,
  provider constants, and focused tests.
- `apps/<provider>` owns process startup only. Keep business logic in the
  package or the application domain using the provider.
- `packages/harness` owns deterministic service names, ports, canonical URLs,
  generated env, redaction, and runtime diagnostics for local processes.
- Root `pnpm dev` owns the normal local service set. Package-level scripts
  should not start d3k.
- Use portless HTTPS for canonical service URLs. Direct loopback URLs are for
  diagnostics, provider internals, or production-style direct starts.

## Ports And URLs

Each provider service should have one canonical portless URL:

```txt
https://<service>.<workspace>.localhost
```

If a provider exposes secondary ports, model those explicitly. Do not hide them
inside string manipulation or undocumented defaults. Prefer direct diagnostic
URLs for secondary ports until there is a real reason to make them first-class
portless routes.

For webhook-style providers, verify both directions:

1. application code can call the provider through the canonical provider URL;
2. the provider can call back into application services through their canonical
   URLs.

Keep provider webhooks and internal queues separate. Provider webhooks terminate
at API routes that verify the provider signature. Those routes may publish
internal queue events after validation, but the queue package should not own
public callback semantics.

## Environment

Provider packages should use T3 Env and fail loudly when a workflow requires
missing credentials. Local harness defaults are acceptable only for credentials
that are fake, deterministic, and scoped to the local dev process.

Do not place generated harness variables in app `.env.example` files. Document
that `pnpm runtime:setup` derives them.

## Documentation Checklist

When adding a provider service, update:

1. `README.md` with the app/package shape.
2. `AGENTS.md` with the durable doc to read before changing the integration.
3. `docs/harness/environment.md` for env ownership.
4. `docs/harness/worktree-runtime.md` for service URLs and resource derivation.
5. A provider-specific doc when setup, local behavior, or production behavior
   needs more than a sentence.
