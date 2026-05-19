# Testing Standard

Vitest is the standard test runner for TypeScript and React code in this
repository.

## Commands

```bash
pnpm test
pnpm --filter <workspace> test
```

Use watch mode during local development:

```bash
pnpm test:watch
pnpm --filter <workspace> test:watch
```

## Conventions

- Name tests `*.test.ts` or `*.test.tsx`.
- Keep fast unit tests close to the code they cover.
- Put reusable test builders in explicit `testing` or `test-support` modules.
- Prefer real parsing and typed fixtures over ad hoc object probing.
- Do not use shared mutable external resources in tests unless they are
  selected and validated through the harness for the current worktree.
- Browser and auth tests must use a worktree-specific browser profile or cookie
  store once that harness layer exists.

## Where Test Helpers Belong

- `packages/db/src/testing`: typed database factories and DB-specific test
  helpers. Import from `@repo/db/testing` instead of re-declaring auth-backed
  identity objects in tests.
- `packages/auth/src/**/*.test.ts`: auth policy and actor-context tests should
  live beside the helpers they cover. Keep Better Auth server integration tests
  explicit, load the worktree harness env, and create real Better Auth-backed
  records through the current worktree database.
- `packages/api/src/**/*.test.ts`: API route and module tests should live
  beside the Hono app or domain module code they exercise.
- `apps/web/test-support`: web app render helpers and browser-flow fixtures once
  they are needed.
- Package-local helpers should stay close to the package. Promote to a shared
  package only after multiple packages depend on the same behavior.

## Browser And E2E Tests

Do not add a Playwright suite until there is a real browser workflow to test.
When one is needed, create a package per application or domain-specific suite
and expose it through an `e2e` script. Add the Turborepo `e2e` task at that
point, passing through `PLAYWRIGHT_*` plus `HARNESS_*` environment variables so
suites can use worktree-specific app URLs and browser profiles.

## Expectations For Agents

- Add tests when changing behavior.
- Add deterministic tests for runtime naming, env merge order, redaction, and
  resource isolation.
- Use `vi.mock` sparingly. Prefer explicit dependency injection when a
  dependency is naturally part of the harness boundary.
- Do not add Jest, Mocha, or another unit test runner without documenting the
  exception first.
