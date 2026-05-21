# API App Rules

`apps/api` is a thin runtime shell for the Hono API.

## Do

- Keep environment validation, server startup, Nitro config, queue consumer
  entrypoints, and deployment build glue here.
- Put reusable route, service, repository, auth, queue, and cron behavior in
  packages, primarily `packages/api`.
- Use `pnpm --filter api typecheck`, `pnpm --filter api build`, and
  `pnpm --filter api test:e2e` for app-specific verification.

## Do Not

- Do not add app-owned domain logic here.
- Do not import Drizzle repositories directly into route entrypoints.
- Do not parse API keys, sessions, or organization policy here; that belongs in
  `packages/auth` and `packages/api` middleware/routes.
- Do not add production-only environment assumptions to local e2e setup.
