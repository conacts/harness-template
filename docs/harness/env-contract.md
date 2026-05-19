# Environment Contract

This repository separates environment variables by ownership, not by
convenience. The goal is to make local worktrees reproducible while keeping app
configuration obvious when a developer starts working in a deployable app.

## Model

```txt
packages/*/env.ts       -> typed contracts owned by integrations/packages
apps/*/env.ts           -> app runtime contract and package contract composition
apps/*/.env.example     -> human-facing examples for values an app accepts
apps/*/.env.local       -> real local app secrets and overrides
.env.example            -> root harness/bootstrap examples only
.env.local              -> real machine-local harness/bootstrap overrides only
.harness/*              -> generated per-worktree runtime files
```

Packages define what they need. Apps decide which packages they compose and own
the real runtime values. The harness owns values that must be unique per
worktree.

## Ownership Rules

- Keep validation close to the code that uses the variable. Package integrations
  may expose `create*Env()` helpers, and apps compose those helpers.
- Keep real app values in `apps/<app>/.env.local`, not in package directories.
- Keep root `.env.local` limited to machine bootstrap inputs such as
  `HARNESS_POSTGRES_URL` or an explicit `HARNESS_WORKSPACE` override.
- Keep generated values out of `.env.example` files. `DATABASE_URL`,
  `BETTER_AUTH_URL`, service URLs, ports, browser profile paths, and derived
  workspace names come from `pnpm runtime:setup`.
- Keep `process.env` reads inside `env.ts` files or harness runtime parsing
  code.
- Fail loudly. Missing required variables should produce actionable validation
  errors instead of silent fallbacks.

## Current Value Locations

| Variable                                | Owner                   | Example location             | Notes                                                                                                       |
| --------------------------------------- | ----------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `HARNESS_POSTGRES_URL`                  | Root harness bootstrap  | `.env.example`               | Base server URL used to derive per-worktree databases.                                                      |
| `HARNESS_WORKSPACE`                     | Root harness bootstrap  | `.env.example`               | Optional override; otherwise derived from the worktree path.                                                |
| `DATABASE_URL`                          | Harness generated       | none                         | Per-worktree Postgres database URL.                                                                         |
| `BETTER_AUTH_URL`                       | Harness generated       | none                         | Derived from the app/API service URL.                                                                       |
| `BETTER_AUTH_SECRET`                    | Harness generated       | none                         | Generated stable secret for the worktree.                                                                   |
| `HARNESS_*_URL`, `HARNESS_*_DIRECT_URL` | Harness generated       | none                         | Canonical portless and direct service URLs.                                                                 |
| `NEXT_PUBLIC_POSTHOG_*`                 | Web app                 | `apps/web/.env.example`      | Public PostHog client/proxy config composed through `@repo/analytics`; token values must start with `phc_`. |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID`         | Web app                 | `apps/web/.env.example`      | Optional Google Analytics integration.                                                                      |
| `POSTHOG_API_KEY`                       | API app                 | `apps/api/.env.example`      | Reserved for server-side PostHog API usage; values must start with `phx_`.                                  |
| `RESEND_FROM`, `RESEND_TOKEN`           | App that sends email    | package reference only today | `@repo/email` validates these when sending email.                                                           |
| `BLOB_READ_WRITE_TOKEN`                 | App that writes storage | package reference only today | `@repo/storage` validates this before writes.                                                               |

Package `.env.example` files are reference files only. They document package
contracts, but they are not the primary place for local runtime values.

## Turborepo Contract

Turborepo does not load `.env` files for tasks; the app, framework, harness, or
process environment must do that. Turborepo does need to know which variables
can affect task behavior.

- Use `globalEnv` for variables whose values should affect task hashes or that
  must be available under strict environment mode.
- Use `globalPassThroughEnv` only for values that need to be present but should
  not affect task output hashing, such as `NODE_EXTRA_CA_CERTS`.
- Add `.env*` files to task inputs when local file changes should invalidate a
  task. Build already includes `.env*`.

This is intentionally conservative. We can make env hashing more granular later
with package-level or task-level `env` entries once the repository has more
apps and provider-specific build behavior.

## Adding A Variable

1. Decide the owner: root bootstrap, generated harness value, app value, or
   package contract.
2. Add validation to the owner `env.ts`.
3. If a package owns the contract and an app consumes it, compose that package
   contract from the app env file.
4. Add the variable to the app `.env.example` when a developer may need to
   provide it manually.
5. Add generated variables to harness runtime setup instead of hand-maintained
   examples.
6. Add the variable to `turbo.json` when task hashing or strict env availability
   requires it.
