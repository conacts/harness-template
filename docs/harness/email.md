# Email Standard

Email templates and delivery helpers live in `packages/email`. The React Email
preview surface lives in `apps/email`.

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
- `packages/email/src/env.ts`: optional Resend sender configuration through T3
  Env. This is the typed package contract, not the place to store values.
- `packages/email/src/index.ts`: delivery client helpers and public exports.

The preview app should point at templates in `packages/email`; do not duplicate
templates inside `apps/email`.

## Environment

Template preview does not require Resend credentials. Sending email does:

- `RESEND_API_KEY`: Resend API key provisioned by the Vercel Marketplace
  Resend integration.
- `RESEND_FROM`: verified sender address.

Do not store real Resend values in `packages/email` or `apps/email`. The React
Email preview app does not send email. App-owned examples for product delivery
live in `apps/api/.env.example`.

Code that sends email must call the package helpers so missing credentials fail
loudly at the point of delivery.

The API Vercel project is the local owner for Marketplace-pulled Resend values.
Pull Development env with `pnpm vercel:env:pull:api`, which writes
`apps/api/.env.local`. The React Email preview app does not need Resend
credentials.

## Effect Boundary

Do not add `EmailService` while this package only owns templates, env
validation, and the Resend client getter. Those pieces are already clear as
plain TypeScript.

Add an Effect-backed `EmailService` when the package owns its first real send
operation. That service must model provider failures as typed email errors,
redact recipient/template payloads where needed, and define whether the send is
safe to retry. Retry sends only when there is a provider guarantee or an
application idempotency key that prevents accidental duplicate delivery.
