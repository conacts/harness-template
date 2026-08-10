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
  this harness. It owns storage-object metadata and lifecycle; product packages
  own domain-specific attachments to those objects.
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
  should not start another root lifecycle supervisor.
- Use the harness-generated Portless protocol for canonical service URLs. It is
  HTTP by default and can be opted into HTTPS only through the global
  `portless.protocol` setting. Direct loopback URLs are for diagnostics,
  provider internals, or production-style direct starts.

## Ports And URLs

Each provider service should have one canonical portless URL:

```txt
<http|https>://<service>.<workspace>.localhost:<portless-proxy-port>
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

## Effect Boundary

Provider packages should not become Effect-shaped just because they import a
network SDK. Keep provider code plain while it only owns:

- T3 Env contracts;
- provider constants;
- React templates;
- SDK client factories;
- direct SDK re-exports.

Add an Effect-backed provider service only when the package owns real behavior
that can fail in a way callers need to handle:

- `EmailService` when `packages/email` owns Resend sends, template rendering for
  delivery, suppression checks, or delivery status reads.
- `PaymentsService` when `packages/payments` owns Stripe checkout, customer,
  subscription, refund, or webhook verification operations.
- `StorageService` when `packages/storage` owns storage-object metadata,
  lifecycle changes, Blob uploads, deletes, signed URLs, listing, metadata
  reads, or copy/move behavior.

The first real operation should introduce the smallest package-local service
surface that matches the application capability, not the provider SDK class.
Use `Context.Service` and `Layer` when the dependency needs test doubles or
multiple implementations. If the operation has only explicit function options
and no replaceable dependency, keep the implementation local until a service
actually removes complexity.

Provider errors must be typed and safe to log. Include operation names,
resource identifiers, retry classification, and public provider codes when
available. Do not include API keys, bearer tokens, full request bodies, raw
email contents, card data, or Blob tokens in error payloads.

Retries are allowed only when the provider operation is idempotent or has a real
idempotency key:

- email sends need a provider guarantee or app idempotency key before retrying;
- Stripe mutations must use Stripe idempotency keys before retrying;
- Blob writes need deterministic object keys, overwrite semantics, or a
  content-addressed strategy before retrying;
- reads and metadata lookups may retry transport failures when permission and
  validation errors are excluded.

Never retry missing environment variables, invalid input, permission failures,
malformed payloads, signature failures, or deterministic provider rejections.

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
