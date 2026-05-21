# Logger Package Rules

`packages/logger` owns structured operational logging helpers.

## Do

- Read `docs/harness/logger.md` before changing logger behavior.
- Keep this package focused on application logs, drains, and framework adapters.
- Keep logger environment reads inside `src/env.ts`.
- Default to redaction for framework middleware and global logger config.
- Treat `.evlog/logs` as local debugging state only.
- Keep remote drains explicit, server-only, and documented before adding them.
- Keep the PostHog Logs drain on `POSTHOG_LOGS_*`; do not reuse
  `NEXT_PUBLIC_POSTHOG_*` analytics variables.

## Do Not

- Do not store audit history here. Use `packages/audit`.
- Do not store product analytics here. Use `packages/analytics`.
- Do not log raw prompts, document contents, source chunks, cookies,
  authorization headers, API keys, provider tokens, or full provider responses.
- Do not make every package import `@repo/logger` preemptively. Add logging at
  process, route, queue, workflow, or provider boundaries where it improves
  diagnosis.
- Do not use the PostHog `events` drain mode for operational logs. Product
  analytics remains in `packages/analytics`.
