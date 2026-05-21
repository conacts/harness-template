# @repo/logger

Shared operational logging helpers for the harness template.

This package wraps `evlog` behind a small repo-owned boundary so applications can
adopt structured request logs without each app inventing its own drain,
redaction, or framework wiring.

## Scope

This package owns:

- logger environment validation;
- logger configuration defaults;
- local filesystem drains for agent/debug workflows;
- PostHog Logs drain configuration for production operational logs;
- Hono middleware wiring;
- standalone logger initialization and re-exports.

This package does not own:

- audit events or durable lifecycle history;
- product analytics events;
- Vercel platform observability configuration;
- product analytics PostHog configuration.

## Exports

- `@repo/logger`: framework-agnostic defaults and standalone helpers.
- `@repo/logger/env`: T3 Env logger contract.
- `@repo/logger/config`: `createLoggerConfig` and `initializeLogger`.
- `@repo/logger/drains`: local filesystem drain helpers and log readers.
- `@repo/logger/hono`: Hono middleware factory.
- `@repo/logger/standalone`: direct evlog helpers for scripts, queues, and
  workflows.

`@repo/logger/hono` initializes evlog with the package defaults and attaches
`c.get("log")` to each request context.

## Local Drain

By default, logger configuration writes to console only. Set `LOGGER_DRAIN=fs`
to add a local filesystem drain under `.evlog/logs`, which is ignored by git.
Set `LOGGER_DRAIN=none` to silence evlog console output for a process.
`LOGGER_ENVIRONMENT` overrides the environment attached to log events; otherwise
the package derives it from `VERCEL_ENV`, then `NODE_ENV`, then `development`.

The filesystem drain is intended for local debugging and agent-readable log
analysis. It is not a production log sink.

Root dev commands enable the filesystem drain for local work and write to the
repository root `.evlog/logs` directory. Inspect those events with:

```bash
pnpm logs
pnpm logs:errors
```

## PostHog Logs Drain

Set `LOGGER_DRAIN=posthog` in a server app to send operational events to
PostHog Logs:

```env
LOGGER_DRAIN=posthog
POSTHOG_LOGS_API_KEY=phc_*****
POSTHOG_LOGS_HOST=https://us.i.posthog.com
```

The logger package uses evlog's PostHog drain in `logs` mode. Do not use
`NEXT_PUBLIC_POSTHOG_HOST` or `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` here; those
belong to product analytics in `packages/analytics`.

## Boundaries

Use `packages/audit` for durable, user-visible lifecycle history. Use
`packages/analytics` for product analytics. Use Vercel Observability for
platform metrics, function logs, and deployment-level views. Use this package
for structured application logs that help developers and agents understand
runtime behavior.
