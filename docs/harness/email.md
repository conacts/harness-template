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
  Env.
- `packages/email/src/index.ts`: delivery client helpers and public exports.

The preview app should point at templates in `packages/email`; do not duplicate
templates inside `apps/email`.

## Environment

Template preview does not require Resend credentials. Sending email does:

- `RESEND_API_KEY`: Resend API key provisioned by the Vercel Marketplace
  Resend integration.
- `RESEND_FROM`: verified sender address.

Code that sends email must call the package helpers so missing credentials fail
loudly at the point of delivery.

The API Vercel project is the local owner for Marketplace-pulled Resend values.
Pull Development env with `pnpm vercel:env:pull:api`, which writes
`apps/api/.env.local`. The React Email preview app does not need Resend
credentials.
