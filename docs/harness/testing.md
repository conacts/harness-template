# Testing Standard

Vitest is the standard test runner for TypeScript and React code in this
repository.

## Commands

```bash
pnpm test
pnpm test:unit
pnpm test:int
pnpm --filter <workspace> test
pnpm --filter <workspace> test:unit
pnpm --filter <workspace> test:int
```

Use watch mode during local development:

```bash
pnpm test:watch
pnpm --filter <workspace> test:watch
```

## Conventions

- Name fast isolated tests `*.unit.test.ts` or `*.unit.test.tsx`.
- Name tests that require real harness resources `*.int.test.ts` or
  `*.int.test.tsx`.
- Reserve `*.e2e.test.ts` and `*.e2e.test.tsx` for future browser or full-stack
  flows.
- Keep package-local `vitest.config.ts`, `vitest.unit.config.ts`, and
  `vitest.int.config.ts` files as thin re-exports from `@repo/vitest-config`.
  Do not encode filename logic in package scripts.
- Keep fast unit tests close to the code they cover.
- Before hand-assembling test records, check for a package-local factory,
  builder, or scenario helper.
- Put reusable test factories, builders, and scenario helpers in explicit
  `testing` or `test-support` modules.
- Keep scalable helper categories in directories. Prefer
  `testing/factories/<entity>.ts` and `testing/builders/<entity>.ts` over
  growing a single catch-all helpers file.
- Prefer real parsing and typed fixtures over ad hoc object probing.
- Do not use shared mutable external resources in tests unless they are
  selected and validated through the harness for the current worktree.
- Browser and auth tests must use a worktree-specific browser profile or cookie
  store once that harness layer exists.

## Test Data Helpers

Use the smallest helper that makes the test clearer:

- **Factories** create a valid record in one call with optional overrides. Use
  them for compact setup where the object shape is not the point of the test.
- **Builders** create readable scenario setup through a fluent API. Use them
  when the values communicate test intent, such as
  `userBuilder().email("owner@example.test").emailVerified().build()`.
- **Scenario helpers** create relationship graphs. Add them only after the same
  multi-record setup appears in multiple tests or expresses a durable domain
  concept.

Builders must keep side effects explicit. `.build()` should return data only.
Use `.insert(db)` or another clearly named method when a helper writes to an
external resource.

Keep builders aligned with the package domain. For example, DB user builders
should model database user columns; Better Auth credential setup should live in
an auth testing helper instead of adding password behavior to a DB user builder.

## Where Test Helpers Belong

- `packages/db/src/testing`: typed database factories and DB-specific test
  builders. Import from `@repo/db/testing` instead of re-declaring auth-backed
  identity objects in tests. Prefer `buildUser(...)` for terse valid records and
  `userBuilder().email(...).build()` when the setup should read like a
  scenario. Keep the public export in `packages/db/src/testing/index.ts`, with
  implementation files split by helper type and entity.
- `packages/auth/src/**/*.unit.test.ts`: auth policy and actor-context tests
  should live beside the helpers they cover. Keep Better Auth server integration
  tests in `*.int.test.ts` files, load the worktree harness env, and create real
  Better Auth-backed records through the current worktree database.
- `packages/api/src/**/*.unit.test.ts`: API route and module tests should live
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
