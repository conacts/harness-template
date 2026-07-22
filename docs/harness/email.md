# Email Standard

Email templates and the typed delivery service live in `packages/email`. The
React Email preview surface lives in `apps/email`.

## Commands

`pnpm dev` starts the email preview with the rest of the local service set. The
canonical preview URL is `HARNESS_EMAIL_URL`, derived per worktree by the
harness.

Use package-level commands when working only on email templates:

```bash
pnpm --filter email dev
pnpm --filter email dev:services
pnpm --filter @repo/email typecheck
```

`apps/email` intentionally has a typecheck-only build. It is a local preview
surface, not a production service.

## Package Boundary

- `packages/email/src/templates`: React Email templates.
- `packages/email/src/env.ts`: delivery mode and optional Resend sender
  configuration through T3 Env. This is the typed package contract, not the
  place to store values.
- `packages/email/src/service.ts`: Effect-backed `EmailService` behavior.
- `packages/email/src/providers`: deterministic capture and Resend transports.
- `packages/email/src/index.ts`: compatibility delivery boundary and public exports.

The preview app should point at templates in `packages/email`; do not duplicate
templates inside `apps/email`.

## Environment

Template preview and local capture do not require Resend credentials.
`EMAIL_DELIVERY_MODE` controls the delivery boundary:

- unset in development/test: process-local deterministic capture;
- `capture`: explicit local capture, including production-shaped integration tests;
- `resend`: provider delivery through the Resend SDK; and
- unset in production: fail the send with a typed configuration error.

Provider sending requires:

- `RESEND_API_KEY`: Resend API key provisioned by the Vercel Marketplace
  Resend integration.
- `RESEND_FROM`: verified sender address.

Do not store real Resend values in `packages/email` or `apps/email`. The React
Email preview app does not send email. App-owned examples for product delivery
live in `apps/api/.env.example`.

Code that sends email must call the package helpers so missing credentials fail
loudly at the point of delivery.

Local capture renders the same HTML and text template used for provider
delivery, deduplicates on the hashed invitation idempotency key, and stays in
the current API process. Tests and bounded local diagnostics may read it through
`@repo/email/testing`; application code must not expose that test surface over
HTTP. The React Email preview remains the visual inspection surface.

The API Vercel project is the local owner for Marketplace-pulled Resend values.
Pull Development env with `pnpm vercel:env:pull:api`, which writes
`apps/api/.env.local`. The React Email preview app does not need Resend
credentials.

## Effect Boundary

`EmailService` owns organization-invitation rendering and delivery. Provider
failures are typed, include only safe provider codes and retry classification,
and never include recipients, rendered bodies, acceptance URLs, or invitation
tokens. Resend receives an idempotency key derived with SHA-256 from the tenant
and invitation identifiers; the raw invitation identifier is never used as the
key. The service reports retryability but does not retry sends itself.

Better Auth remains the framework boundary that runs this Effect-backed
operation. Invitation delivery validates tenant, inviter, invitee, role,
pending status, and future expiration before constructing a fixed
`/accept-invitation?id=...` URL on the trusted application origin. A delivery
failure rejects the Better Auth operation instead of being reported as email
success. The auth boundary also records an organization-scoped failed
`organization.invitation.sent` audit event using a one-way invitation
reference; the event contains no recipient, acceptance URL, rendered content,
or raw invitation id.

## Verification

Run:

```bash
pnpm --filter @repo/email test:unit
pnpm --filter @repo/auth test:unit
pnpm --filter @repo/auth test:int
pnpm --filter email export
```

The auth integration suite creates a real Better Auth invitation and inspects
the captured rendered email. `pnpm --filter email export` is the credential-free
template preview/export smoke.
