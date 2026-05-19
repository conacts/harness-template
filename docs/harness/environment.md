# Environment Standard

Use T3 Env for typed environment variable contracts.

## Rules

- Keep each environment contract in the package or app that owns it.
- Name the contract file `env.ts`.
- Use `runtimeEnvStrict` in framework-agnostic packages so every required
  variable is explicitly destructured.
- Use the framework-specific T3 Env package when one exists. For Next.js apps,
  use `@t3-oss/env-nextjs`.
- Import the app env file from the framework config when build-time validation
  is useful.
- Keep raw `process.env` reads inside `env.ts` files, except for harness code
  that is explicitly parsing generated env files.
- Prefer explicit validation and clear thrown errors over optional fallbacks.

## Current Contracts

- `packages/harness/src/runtime-env.ts` validates generated per-worktree runtime
  files before `harness exec` runs a command.
- `packages/db/src/env.ts` validates `DATABASE_URL` for Drizzle and database
  clients.
- `packages/auth/src/env.ts` validates `DATABASE_URL`, `BETTER_AUTH_SECRET`,
  and `BETTER_AUTH_URL` for Better Auth.
- `packages/email/src/env.ts` validates optional Resend sender configuration
  before sending email.
- `packages/storage/src/env.ts` validates optional Vercel Blob configuration
  before storage writes.
- `apps/api/src/env.ts` validates the Hono API runtime env.
- `apps/web/env.ts` validates the web app runtime env and is imported by
  `apps/web/next.config.ts`.

## Example Files

- `.env.example` documents machine-local root overrides. Copy it to
  `.env.local` before first setup when a machine needs non-default values.
- Package-level `.env.example` files document provider-specific variables owned
  by that package.
- `.env.local` files are ignored at every workspace level. `.env.example` files
  are explicitly tracked.
- Do not hand-maintain generated harness variables such as `DATABASE_URL`,
  `BETTER_AUTH_URL`, or service URLs in examples. They come from
  `pnpm runtime:setup`.

## Service URL Variables

The harness generates both canonical portless URLs and deterministic direct
loopback URLs:

- `HARNESS_APP_URL`, `HARNESS_API_URL`, `HARNESS_EMAIL_URL`, and
  `HARNESS_STUDIO_URL` are the canonical service URLs.
- `HARNESS_APP_DIRECT_URL`, `HARNESS_API_DIRECT_URL`,
  `HARNESS_EMAIL_DIRECT_URL`, and `HARNESS_STUDIO_DIRECT_URL` point at direct
  `127.0.0.1:<port>` fallback targets.
- `HARNESS_APP_SERVICE_NAME`, `HARNESS_API_SERVICE_NAME`,
  `HARNESS_EMAIL_SERVICE_NAME`, and `HARNESS_STUDIO_SERVICE_NAME` are the
  portless route names without the `.localhost` suffix.

Application code should prefer canonical URLs. Direct URLs are useful for
diagnostics and `pnpm dev:direct`, but they should not become browser, auth, or
cookie defaults. `pnpm dev` and `pnpm dev:services` both target the canonical
portless URL path.

## Adding Variables

When adding a variable:

1. Add it to the owning `env.ts` schema.
2. Add it to `runtimeEnvStrict` or `runtimeEnv`.
3. Update the harness runtime generation if the value must be derived per
   worktree.
4. Add a focused test when the variable affects resource isolation or command
   execution.
