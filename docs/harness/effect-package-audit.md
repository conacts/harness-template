# Effect Package Audit

This document grades Effect adoption package by package. It is intentionally
critical: the goal is not to put Effect everywhere, but to make the packages
that own runtime behavior use Effect consistently, explicitly, and in a way
future modules can copy.

Read this alongside `docs/harness/effect.md`.

## Grading Rubric

- `A`: Effect is the package's internal runtime model. Business operations are
  `Effect.fn`, errors are typed, effects run only at boundaries, and tests use
  `@effect/vitest` where they exercise Effect code.
- `B`: Effect is used in the right parts of the package, but there are still
  compatibility wrappers, weaker error channels, direct dependency imports, or
  mixed testing patterns.
- `C`: Effect is present but not yet the package's dominant model. It mainly
  wraps promises or thrown errors.
- `Deferred`: The package owns provider IO that should become Effect-backed
  when real product behavior is added, but current code is mostly env/client
  setup.
- `N/A`: Effect would be ceremony today. The package is pure config, types,
  React presentation, or static constants.

## Overall Read

Effect is already concentrated in the correct places: `packages/api`,
`packages/auth`, `packages/documents`, `packages/harness`, `packages/workspaces`,
`packages/queues`, and `packages/workflows`. The strongest app-owned pattern is
the `packages/workspaces` domain package plus the thin
`packages/api/src/modules/workspaces` API adapter. It has typed domain failures,
effectful service methods, repository boundaries, audit/queue fan-out, and
focused tests. `packages/documents` is the current reference for package-owned
artifact lifecycle behavior with parser and audit integration.

The largest remaining gaps are cross-cutting:

- Several packages still use `Data.TaggedError` for failures that cross package,
  route, queue, or workflow boundaries. `Schema.TaggedErrorClass` is a better
  long-term default for serializable boundary errors.
- Dependency injection is mostly closure or options based. That is pragmatic,
  but packages with many operational dependencies should graduate to
  `Context.Service` and `Layer`.
- Compatibility promise wrappers remain in a few packages. They are useful at
  framework boundaries, but internal callers should prefer the `*Effect`
  variants.
- Some error channels outside the queue package may still be wider than they
  need to be. Keep narrowing these to named failures as each package is touched.
- Tests are mixed between plain Vitest plus `Effect.runPromise` and
  `@effect/vitest`. Effect-heavy code should use `it.effect` as the default.
- Provider packages like email and payments are intentionally not Effect-backed
  yet. That is correct while they only expose env/client factories. Storage now
  has an Effect-backed metadata lifecycle service; Blob byte mutations should
  add typed provider failures when those operations exist.

## Package Summary

| Package | Grade | Current stance | Highest-value target |
| --- | --- | --- | --- |
| `@repo/analytics` | Deferred | Client/server analytics setup is mostly env and provider wiring. | Add an Effect-backed server analytics service only when server capture or feature evaluation becomes product-critical IO. |
| `@repo/api` | A- | Thin route adapters, app composition, cron, queues, and system modules are solid. | Keep package-backed domains thin and tighten queue error channels. |
| `@repo/workspaces` | A | Reference app-owned domain package with typed errors, Effect service, Drizzle repository, audit emission, queue events, and tests. | Keep this as the package-backed domain standard before adding workspace/product-specific behavior. |
| `@repo/api-client` | N/A | Generated OpenAPI types only. | Add Effect only if this becomes a runtime fetch/decode client. |
| `@repo/auth` | A- | Key use cases use Effect, auth failures are tagged schema errors, and the server service uses a Better Auth dependency layer. | Keep low-level helper options for compatibility; add deeper services only when auth owns more replaceable dependencies. |
| `@repo/cron` | N/A | Pure cron definitions and validation. | Keep pure unless cron generation starts doing runtime IO. |
| `@repo/db` | Deferred | Drizzle schema/client/testing package. No domain repositories live here. | Add Effect only around future transaction helpers or reusable DB services. |
| `@repo/deployment` | N/A | Pure deployment URL/runtime helpers. | Keep pure and fail fast through env contracts at app boundaries. |
| `@repo/documents` | A- | Effect-backed artifact lifecycle package with repository, parser, audit, and API visibility paths. | Add a storage-backed source-input boundary before upload, connector, OCR, or AI parsing flows. |
| `@repo/email` | B+ | Effect-backed organization-invitation delivery, local capture, React templates, and typed Resend failures. | Add message operations only with redacted errors, explicit retry classification, and provider idempotency. |
| `@repo/feature-flags` | N/A | Mostly Vercel Flags and toolbar setup. | Keep pure unless async flag providers are abstracted here. |
| `@repo/harness` | A | Broad Effect adoption across CLI, setup, context, MCP, cleanup, doctor, and focused platform services/layers. | Keep new runtime IO behind platform services; split services only if the single platform file becomes hard to scan. |
| `@repo/next-config` | N/A | Pure Next.js config composition. | No Effect target. |
| `packages/observability` | N/A | Docs-only directory, not a workspace package. | No Effect target. |
| `@repo/payments` | Deferred | Stripe env/client factory only. | Checkout, webhook, and customer operations should introduce `PaymentsService` with typed Stripe failures and idempotency rules. |
| `@repo/queues` | B+ | Good Effect wrappers around Vercel Queue publishing and consuming; dispatch and polling config failures are now typed. | Add service/layer seams only if queue dependencies become more complex. |
| `@repo/seo` | N/A | Pure metadata and JSON-LD helpers. | No Effect target. |
| `@repo/storage` | B+ | Effect-backed storage-object metadata service plus provider-module Blob upload/delete helpers. | Add retries, signed URLs, reads, or listing only when real product flows need them. |
| `@repo/typescript-config` | N/A | Shared config files. | No Effect target. |
| `@repo/ui` | N/A | Presentation components. | Do not introduce Effect. |
| `@repo/vitest-config` | N/A | Shared test config. | No Effect target. |
| `@repo/workflows` | A- | Correct starter shape with Effect Schema contracts, schema-backed errors, a WorkflowRuntime service seam, and a documented dependency standard. | Add module-local dependency services only when real workflow step IO exists. |

## Package Details

### `@repo/analytics`

Grade: `Deferred`

Current depth: no Effect dependency. The package owns T3 env validation,
PostHog/Vercel/Google Analytics wiring, and a server PostHog client export.

What looks right:

- Current code is mostly declarative setup, so adding Effect now would add
  ceremony.
- Analytics initialization is optional and app-facing. Missing PostHog token
  disables PostHog rather than failing the app, which matches analytics as a
  non-critical provider.

Targets:

- If server analytics grows beyond client construction, add an
  `AnalyticsService` with operations like `captureEffect` and
  `isFeatureEnabledEffect`.
- Provider calls should fail with typed analytics errors and use retry only for
  idempotent telemetry writes.
- Keep browser instrumentation free of Effect. Client boot code should stay
  minimal.

### `@repo/api`

Grade: `A-`

Current depth: Effect is the dominant model in product modules. `workspaces` is
the current reference module. `cron`, `queues`, and `system` use Effect at the
route/service boundary. Middleware remains Hono-native and mostly exception
based.

What looks right:

- `workspaces` has a strong route/service/repository/event split.
- Domain service operations are named with `Effect.fn`.
- Route-specific error translators keep HTTP wire errors separate from domain
  errors.
- Routes run effects at the framework boundary instead of pushing Hono through
  the domain.
- `@effect/vitest` is already used in the most important module tests.

Targets:

- Keep route-crossing domain errors schema-backed where the error shape is part
  of the module contract. `workspaces` and the API module generator now use
  `Schema.TaggedErrorClass`; lighter infrastructure modules can keep local
  `Data.TaggedError` until their error payloads become boundary contracts.
- Keep `runPromiseEffectOrThrow` aligned with the harness runtime helper so
  typed failures and defects are unwrapped through `Exit`/`Cause` consistently.
- Keep workspace repositories Effect-only. `workspaces` and the API module
  generator should remain the reference shape for repository dependencies.
- Avoid throwing inside repository `Effect.tryPromise` blocks when a typed
  failure is easy to return directly. The workspaces repository now models missing
  insert results as a `WorkspaceRepositoryError`.
- Keep workspace repository and event dependencies behind module-local
  `Context.Service`/`Layer` seams. `workspaces` and the API module generator now
  provide the reference dependency shape.
- Keep `ApiQueueEventDispatchEffect` narrowed to the named queue/API dispatch
  error union.
- Keep `system` readiness as dependency-report data unless it starts owning
  policy. A readiness failure does not need to be a typed domain failure today.
- Keep `identity` simple. It is Better Auth metadata and API key context wiring,
  not a real domain service yet.
- Consider an Effect-native middleware helper only if multiple middleware
  functions need typed policy failures. Hono-native middleware is acceptable at
  the framework edge.

### `@repo/documents`

Grade: `A-`

Current depth: Effect is the package's internal model for document lifecycle,
repository operations, parser validation, and audit integration. The package
owns typed errors, Effect-backed service methods, Drizzle persistence, memory
repositories for tests, and a deterministic parser boundary. The API adapter in
`packages/api/src/modules/documents` runs the package service through Hono
routes and maps typed failures to stable API error codes.

What looks right:

- Lifecycle operations are named with `Effect.fn`.
- Parser failures, parse-result validation failures, repository failures, and
  audit failures are typed.
- Parser implementations do not write directly to the database.
- Parse runs are marked failed when parser execution rejects after the run
  starts.
- Tests cover parser behavior, service lifecycle state, audit events,
  repository persistence, and API route behavior.

Targets:

- Add a storage-backed source-input boundary before implementing upload,
  connector, OCR, or AI parser flows.
- Keep raw source content out of document rows. Store large source inputs and
  parser artifacts through `packages/storage`.
- Consider a package-local dependency layer only after document parsing owns
  multiple replaceable IO dependencies such as storage, OCR, or provider-backed
  parsing.
- Keep the API module as an adapter. Package behavior should remain in
  `packages/documents`.

### `@repo/api-client`

Grade: `N/A`

Current depth: no Effect dependency. The package exports OpenAPI-generated
types and type utilities.

Targets:

- Do not add Effect while this package is type-only.
- If it becomes a runtime client, the client should expose operations like
  `getWorkspaceEffect` with typed HTTP/decode failures and optional promise
  wrappers for scripts.
- Decode responses with schema-backed validation instead of trusting generated
  types at runtime.

### `@repo/auth`

Grade: `A-`

Current depth: managed API key and verification use cases expose Effect
operations and promise wrappers. Expected auth failures are schema-backed
tagged errors, and tests use `@effect/vitest`.

What looks right:

- Public use cases have `*Effect` variants.
- Better Auth calls and DB calls are wrapped at the IO boundary.
- Better Auth dependencies are provided through the server service dependency
  layer. Low-level helper options remain available for focused tests and
  compatibility.
- The stable `code` field is preserved for API and integration consumers while
  individual errors now have concrete tags.
- Tests already load and run Effect operations explicitly.

Targets:

- Keep `createAuthServerService` on the module-local dependency layer. Do not
  push low-level helper options into ambient services until auth owns more
  replaceable dependencies than Better Auth API clients.
- Keep pure validation helper throws only at plain TypeScript boundaries. Effect
  internals should continue returning typed failures directly.
- Keep promise wrappers only at package boundaries. Internal callers should use
  `createManagedApiKeyEffect`, `listManagedApiKeysEffect`,
  `revokeManagedApiKeyEffect`, and `verifyApiKeyEffect`.
- Consider exporting schema codecs for auth errors only if another package needs
  to encode/decode them.

### `@repo/cron`

Grade: `N/A`

Current depth: no Effect dependency. The package defines cron IDs, paths,
schedules, and Vercel cron config validation.

What looks right:

- This package is pure data and pure validation. Throwing in definition-time
  assertions is reasonable because bad cron definitions should fail immediately.

Targets:

- Keep Effect out unless cron setup begins reading files, calling Vercel APIs,
  or scheduling runtime work.
- Do not confuse this package with Effect's `Cron` and `Schedule` modules.
  Vercel cron definitions are deployment config, not retry schedules.

### `@repo/db`

Grade: `Deferred`

Current depth: no Effect dependency. The package owns Drizzle schema, client
creation, migrations, and test builders/factories.

What looks right:

- Keeping Drizzle schema and table types pure is the right boundary.
- Repositories live in domain packages, not the DB package.

Targets:

- Add Effect only if this package grows reusable transaction/session helpers or
  database lifecycle operations.
- If added, model the database as a `DbService` layer instead of replacing
  Drizzle.
- Keep schema definitions, builders, and factories pure.
- `cleanupTestDatabaseResources` could become Effect-backed if it starts being
  reused by e2e suites that already run inside Effect, but it does not need that
  today.

### `@repo/deployment`

Grade: `N/A`

Current depth: no Effect dependency. The package contains pure Vercel runtime
and related project URL helpers.

What looks right:

- Keeping deployment detection as pure functions makes apps deterministic and
  easy to test.
- Effect would not improve this package unless it starts calling Vercel APIs.

Targets:

- Keep URL/environment validation at application env boundaries.
- If remote deployment inspection is added later, isolate it as an Effect
  service separate from these pure helpers.

### `@repo/email`

Grade: `B+`

Current depth: the package owns an Effect-backed `EmailService`, typed input,
configuration, render, and Resend failures, deterministic local capture, React
Email templates, and a hashed provider idempotency key.

Targets:

- Add new message operations only when a real product flow owns them.
- Keep provider errors free of recipients, acceptance URLs, rendered bodies,
  invitation tokens, API keys, and full provider payloads.
- Keep retry decisions with the caller; the service classifies retryability and
  supplies a provider idempotency key but does not retry sends itself.
- Keep templates pure React. Do not push Effect into template components.

### `@repo/feature-flags`

Grade: `N/A`

Current depth: no Effect dependency. The package wraps Vercel Flags, toolbar
setup, flag discovery, and flag secret validation.

What looks right:

- Flag definitions and toolbar wiring are framework-level declarations.
- Missing `FLAGS_SECRET` disables the toolbar wrapper rather than breaking core
  application behavior.

Targets:

- Keep current code pure unless the package begins owning a general asynchronous
  flag evaluation service.
- If PostHog flag evaluation becomes critical domain behavior, that belongs in
  analytics or a feature-flag provider service with typed provider failures.

### `@repo/harness`

Grade: `A`

Current depth: broad Effect adoption across the CLI runner, workspace context,
runtime file generation, MCP command construction, dev cleanup, doctor
reporting, and package-local platform services for filesystem, process, git,
TCP port checks, HTTP HEAD checks, and Postgres operations.

What looks right:

- CLI commands are named `Effect.fn` programs.
- Effects run at CLI boundaries.
- The package has a better `Exit`/`Cause` runtime helper than the API package.
- Harness errors are tagged and domain-specific.
- Runtime IO now routes through package-local `Context.Service`/`Layer` seams
  instead of being embedded directly in every command or doctor checker.
- Postgres doctor checks use scoped client acquisition/release inside the
  platform service.
- Tests use `@effect/vitest` in important areas.

Targets:

- Keep new runtime IO behind platform services. This remains the best package
  for deeper `Context.Service` and `Layer` adoption.
- Split `platform.ts` into focused files only if the single platform file
  becomes hard to scan.
- Continue converting any remaining doctor helper into composable Effect
  programs when it starts owning meaningful IO or policy.
- Keep Git metadata fallbacks explicit. Workspace context and manifests now
  record whether repo root came from Git or the current working directory, and
  whether the branch was resolved, unavailable, or detached.
- Consider `Schema.TaggedErrorClass` for errors that are rendered into JSON
  diagnostics. CLI-only local failures can stay `Data.TaggedError`.
- Keep the CLI framework-light. The current custom parser is acceptable while
  the command surface is small.

### `@repo/next-config`

Grade: `N/A`

Current depth: no Effect dependency. The package composes shared Next.js
configuration.

Targets:

- No Effect target. Keep it pure and easy to import from Next config files.

### `packages/observability`

Grade: `N/A`

Current depth: docs-only directory, not a workspace package.

Targets:

- No Effect target.
- If observability grows code later, prefer small helpers that integrate with
  Vercel Observability first. Add Effect only for structured logging, spans, or
  telemetry services that are reused across runtime packages.

### `@repo/payments`

Grade: `Deferred`

Current depth: no Effect dependency. The package owns Stripe env validation,
key helpers, and Stripe client construction.

Targets:

- The first checkout, customer, subscription, or webhook operation should be
  Effect-backed through `PaymentsService`.
- Model Stripe SDK failures as typed payment errors with operation names and
  safe public context.
- Add idempotency and retry policy deliberately. Do not retry non-idempotent
  payment operations without a Stripe idempotency key.
- Keep env key helpers pure. They already fail loudly through T3 Env and typed
  prefix schemas.

### `@repo/queues`

Grade: `B+`

Current depth: publisher and consumer paths use Effect around Vercel Queue
publishing and callback dispatch. Handler, unknown-event, publish, invalid
event, and polling config failures have named error types. Tests cover the
effectful publisher and dispatcher paths with `@effect/vitest`.

What looks right:

- Vercel Queue SDK callbacks are treated as framework boundaries.
- Queue publish validation, handler failures, provider send failures, and
  polling client config failures are typed.
- Event envelope construction is centralized and deterministic.

Targets:

- Add service/layer seams only if queue publishing or consuming needs more
  replaceable dependencies than the current explicit options.
- Add more Effect-native tests when new event families introduce payload-level
  behavior.
- Consider Effect Schema for queue envelopes if the repo moves boundary
  schemas from Zod to Effect Schema. Until then, Zod is acceptable because
  Hono/OpenAPI already depends on it.

### `@repo/seo`

Grade: `N/A`

Current depth: no Effect dependency. The package creates metadata and JSON-LD
helpers.

Targets:

- No Effect target. Keep SEO helpers pure.
- If remote CMS metadata lookup is added, that belongs in a separate provider
  service, not in these pure helpers.

### `@repo/storage`

Grade: `B+`

Current depth: Effect-backed metadata lifecycle service, typed storage-object
and Blob provider errors, provider-module Vercel Blob upload/delete helpers, a
Blob client subpath for future browser upload flows, and
`BLOB_READ_WRITE_TOKEN` validation.

Targets:

- Keep `StorageService` focused on object metadata and lifecycle. Keep external
  SDK adapters under `packages/storage/src/providers/<provider>`.
- Use typed storage errors and safe redaction. Never include blob tokens in
  failures.
- Add retry policy only for idempotent operations.
- Add signed URL, read, or listing helpers only when a product flow needs them.

### `@repo/typescript-config`

Grade: `N/A`

Current depth: shared TypeScript config files.

Targets:

- No Effect target.

### `@repo/ui`

Grade: `N/A`

Current depth: React presentation components and CSS.

Targets:

- Do not introduce Effect into shared UI components.
- Effects belong in app/server/module logic, not button variants or style
  utilities.

### `@repo/vitest-config`

Grade: `N/A`

Current depth: shared Vitest config helpers.

Targets:

- No runtime Effect target.
- Keep exporting config profiles that make `@effect/vitest` easy to use in
  packages that own Effect code.

### `@repo/workflows`

Grade: `A-`

Current depth: workflow starter and organization digest workflow steps expose
Effect operations. The workflow itself runs Effect at Workflow SDK step
boundaries. Workflow startup now goes through a package-local `WorkflowRuntime`
service, so tests and future modules can inject workflow-start behavior without
mocking `workflow/api`. The workflow dependency standard now explicitly keeps
generated modules free of module-local services/layers until step code owns real
IO. Workflow input, result, and run contracts now use Effect Schema instead of a
second validation library.

What looks right:

- Workflow SDK remains the outer durable runtime.
- Effect is used inside workflow and starter steps rather than replacing the
  workflow framework.
- Starter input/result validation errors are typed and schema-backed.
- Workflow contracts use Effect Schema and shared workflow schema helpers.
- Workflow start failures include retry/fatal classification.
- Starter dependencies have a concrete `Context.Service`/`Layer` pattern.
- The package has one shared starter-runtime provider instead of repeating the
  same provider helper in every module.
- Generator insertion points exist for future workflow modules.

Targets:

- Add module-local `dependencies.ts` files for data loading, storage, email,
  queues, and agent execution only once those dependencies become real workflow
  IO.
- Keep workflow SDK functions as framework boundaries. Do not import provider
  clients directly into workflow modules when a package service is the clearer
  dependency.
- Add retry/fatal classification around future provider calls. Workflows may
  retry at the platform level, but package code still needs to identify
  retryable versus non-retryable failures.
- Add `@effect/vitest` coverage for failure paths, not just successful starter
  and step flows.

## Recommended Migration Order

1. Keep `@repo/harness` strict about platform services and scoped resources.
   This is the strongest candidate for real `Context.Service` and `Layer`
   adoption.
2. Revisit `@repo/api` after those patterns are clearer. Workspaces should then
   become the formal generator standard with typed services, typed boundary
   errors, and no unnecessary promise wrappers.
3. Extend the `@repo/workflows` module-local dependency pattern only as
   workflows gain real product IO.
4. Add Effect to provider packages only when they own real operations:
   `@repo/email` for sending, `@repo/payments` for Stripe calls, and
   `@repo/storage` for blob mutations. Do not create placeholder services just
   to make thin provider packages look Effect-native.

## Final Product Rules

- Effect is for runtime behavior, IO, dependencies, typed failures, retries,
  interruption, scoped resources, and testable services.
- Pure config, schema declarations, React components, metadata helpers, and
  static constants should stay pure.
- Internal business operations should be named with `Effect.fn`.
- Frameworks run effects at the boundary: Hono routes, Vercel Queue callbacks,
  Workflow SDK steps, CLI entrypoints, and scripts.
- Error channels must be explicit. Avoid `unknown` unless the effect is
  immediately normalized before leaving the function.
- Use `Schema.TaggedErrorClass` for errors that cross process, API, queue,
  workflow, or JSON diagnostic boundaries. Use `Data.TaggedError` for local
  in-memory failures.
- Use `Context.Service` and `Layer` when a package has real replaceable
  dependencies. Do not create layers for tiny pure helpers.
- Provider packages should stay plain until they own real provider operations.
  At that point, add package-local services with typed provider failures,
  retry classification, and explicit idempotency rules.
- Tests for Effect internals should default to `@effect/vitest`.
- Promise wrappers are acceptable at external boundaries, but they should not be
  the internal standard.
