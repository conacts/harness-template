# Effect Adoption Plan

This repository should adopt Effect as the default internal programming model
where it makes the system clearer, safer, and easier to test. "Full adoption"
does not mean replacing every framework, schema library, SDK, or app surface.
It means using Effect in every layer where typed failures, explicit
dependencies, resource ownership, retries, schedules, observability, and
testable async workflows improve the code.

## Decision

Adopt Effect deliberately and deeply in the typed core of the repository.
Frameworks and provider SDKs stay at the edge:

- Hono still owns HTTP routing.
- Commander still owns the app CLI command surface.
- Drizzle still owns database schema and query construction.
- Better Auth still owns authentication policy and API key behavior.
- T3 Env still owns environment contracts.
- Zod and OpenAPI stay in API request and response contracts until there is a
  specific reason to change that boundary.
- Vercel Workflow and Vercel Queues stay as the deployment primitives for
  durable workflow and queue execution.

Effect should own the internal execution model behind those edges.

The opinionated end state is:

- Effect is the default for non-trivial internals.
- Frameworks run Effect programs at the edge.
- Provider SDKs are wrapped only where the wrapper adds typed failures,
  dependency injection, retry policy, redaction, or testability.
- `better-result` is a compatibility and value-boundary tool, not the primary
  execution model for new Effect-backed internals.
- Raw throws are defects or framework escape hatches, not routine control flow.

This is intentionally strict. A template should encode the best path by
default so future projects do not rediscover the same error handling,
observability, retry, and testing decisions.

## Why Effect Fits

The harness is mostly operational software. It runs commands, derives runtime
resources, reads and writes local files, validates environment, starts dev
servers, reports diagnostics, manages cleanup, calls APIs, publishes queue
events, and executes scheduled workflows. Those are the exact areas where
Effect's model is strongest:

- expected failures are explicit in the type system
- dependencies are services and layers instead of hidden imports
- resource acquisition and cleanup can be scoped
- retries, schedules, timeouts, and polling are first-class
- logs, spans, metrics, and redaction can be attached consistently
- tests can use deterministic clocks, consoles, and service doubles

The current repository has already been moving toward this shape with
framework-edge, typed-core architecture and `better-result`. Effect is the more
complete version of that direction.

## Effect and Better Result

`better-result` and Effect can coexist, but they should not compete inside the
same internal flow.

Use Effect when the operation has:

- async work
- dependency requirements
- resource acquisition or cleanup
- retries, schedules, timeouts, or polling
- observability needs
- test services, clocks, consoles, or other deterministic runtime concerns

Use `better-result` when the operation is:

- a simple synchronous value transformation
- a compatibility surface for existing callers
- a framework or CLI boundary that should return a plain value instead of an
  Effect program
- a small public package API where exposing Effect would be needless coupling

The clean relationship is Effect inside, `Result` at the boundary when useful.
Do not wrap every Effect failure in `Result` and continue composing inside the
same module; that loses Effect's dependency channel, interruption semantics,
scoped resource model, cause information, schedules, and observability context.

Compatibility wrappers should remain until their callers migrate. Public
`Result` helpers may stay indefinitely when they are a useful consumer contract.
Private `...OrThrow` helpers should be removed package-by-package as soon as the
framework seam no longer needs them.

## Adoption Boundaries

Use Effect in:

- harness runtime commands, doctor checks, cleanup, MCP helpers, process
  execution, file IO, and worktree resource derivation
- CLI internals that call APIs, normalize command errors, and render
  machine-readable output
- API service internals, repositories, event publishers, and use-case
  orchestration
- queues, cron, and workflow modules where retry, scheduling, and step
  composition matter
- provider packages when they wrap network SDKs, verify remote contracts, or
  expose reusable internal services
- tests for Effect code through `@effect/vitest`

Do not force Effect into:

- React components
- Next.js config helpers
- simple metadata helpers
- static template data
- thin exports that do not perform meaningful work
- framework entrypoints that are clearer as plain adapters

The rule is simple: if a module has meaningful IO, failure, dependency
composition, concurrency, scheduling, or cleanup, Effect should be considered
the default. If a module is just a pure formatter or a thin SDK export, keep it
plain TypeScript.

## Pre-Integration Work

Complete these before the first production Effect migration:

1. Keep the local Effect reference clone in `.repos/effect` available for
   agents and maintain the repo-pinned `effect-ts` skill.
2. Decide the first package target. The recommended first target is
   `packages/harness` because it has the most operational complexity and the
   smallest product-facing blast radius.
3. Add only the needed Effect dependencies to the first package. Start with
   `effect@beta`; add `@effect/platform-node` only when Node platform services
   are used; add `@effect/vitest` when tests are migrated. Keep all
   `@effect/*` packages version-aligned.
4. Define the boundary rule in code reviews: Effect programs may exist inside
   packages, but framework adapters run them at the edge and translate failures
   into HTTP responses, CLI output, `Result` values, or thrown compatibility
   errors.
5. Pick one compatibility strategy for existing `better-result` code. During
   migration, unsuffixed internal functions should become Effect programs,
   `Result` wrappers may remain as compatibility adapters, and `...OrThrow`
   wrappers should remain only at framework or legacy seams.
6. Add a small reference migration before touching broad surfaces. The first
   slice should be one contained harness subsystem, such as MCP command
   construction or a doctor check.
7. Document the resulting pattern before applying it to API modules or
   generators.

## Migration Scope

The first real migration should be broad enough to prove the model, but not so
broad that Effect becomes an unreviewable rewrite.

By the end of the first migration push, the repository should have:

- `effect@beta` installed only where it is actively used
- `@effect/vitest` installed only when tests need Effect test helpers
- one Effect-backed harness subsystem with stable public compatibility wrappers
- one Effect-backed API or CLI internal path only after the harness slice is
  proven
- documentation showing how an Effect program is run at a framework, CLI, or
  package boundary
- tests for both success and expected failure paths

Do not migrate React UI, Next.js config, metadata packages, or thin provider
exports during the first push. Those areas are not the source of the repo's
error handling or runtime complexity.

The strong target after the full adoption effort is:

- `packages/harness` is Effect-native internally
- `apps/cli` uses Effect internally behind Commander handlers
- `packages/api/src/modules/projects` becomes the Effect-backed gold-standard
  domain module
- queue, cron, and workflow modules use Effect inside handlers and steps while
  keeping Vercel Queues and Vercel Workflow as the outer runtimes
- provider packages use Effect for network SDK wrappers only where retry,
  typed errors, redaction, and deterministic tests are valuable
- `better-result` remains only for compatibility surfaces, simple value
  results, and public APIs where exposing Effect would be heavier than useful

## Migration Phases

### Phase 1: Harness Reference Slice

Goal: prove the pattern in the package where Effect is most obviously useful.

Target `packages/harness` first:

- convert one contained subsystem to Effect internals
- define schema-backed or tagged errors for expected failures
- keep public compatibility wrappers stable
- test with `@effect/vitest`
- document how the wrapper translates Effect failures at the command boundary

Good first candidates:

- `mcp.ts`, because it validates local-only database URLs and builds process
  commands
- one `doctor/*` check, because checks have typed diagnostics, timeouts, and
  external process or network IO

Avoid migrating the entire harness CLI in one pass. The first slice should be
small enough to judge the resulting code honestly.

### Phase 2: Harness Runtime Model

Goal: make `packages/harness` the reference implementation for operational
Effect code.

After the first slice is proven:

- model runtime dependencies as services and layers
- move process execution behind a service
- move file-system access behind a service where tests need isolation
- represent doctor checks as composable Effect programs
- use schedules and timeouts for polling instead of hand-rolled loops
- use scoped resource cleanup for processes, temporary files, and browser state
- keep command output deterministic and redacted

This phase should make the harness easier to reason about, not more abstract.
If a service only forwards one function and hides the actual behavior, do not
add it.

### Phase 3: CLI Internals

Goal: make `apps/cli` a clean adapter over Effect-based client operations.

Keep Commander. The CLI framework is not the problem Effect is solving.
Instead:

- model API calls, response decoding, and command failures as Effect programs
- keep JSON output as the default command contract
- run Effect programs at the command handler boundary
- translate failures into stable exit codes and machine-readable error payloads
- keep direct database access out of CLI commands

This should reduce bespoke `try`/`catch` paths while preserving the simple CLI
surface.

### Phase 4: Queues, Cron, and Workflows

Goal: use Effect for orchestration logic while keeping Vercel as the runtime.

Use Effect inside queue, cron, and workflow modules for:

- event validation and normalization
- typed handler failures
- retry classification for lower-level provider calls
- reusable workflow services
- provider SDK wrappers
- test doubles for publishers and consumers

Do not replace Vercel Workflow with Effect's experimental workflow or cluster
APIs in this template. Vercel Workflow remains the deployment primitive. Effect
can structure the work performed inside workflow steps when it keeps the code
clear.

Vercel Queues already provide at-least-once delivery, visibility timeouts, and
consumer retry behavior. Vercel Workflow already provides durable step retries
and replay. Do not duplicate those runtimes with custom Effect supervision at
the boundary. Use Effect inside the work being performed, then translate the
final outcome back into the Vercel contract:

- queue handlers return normally to acknowledge
- queue handlers throw only at the final Vercel boundary when Vercel should
  retry delivery
- workflow steps use Effect for typed provider work, then convert retryable and
  fatal outcomes into the Workflow SDK's expected step behavior

### Phase 5: API Gold Standard Domain

Goal: update `projects` into the Effect-backed reference API module.

Once the harness and queue patterns are stable:

- convert `projects` service functions from `Result` to Effect internals
- model repository dependencies with services or explicit layer boundaries
- keep Hono routes as adapters that run Effect programs and serialize API
  errors
- preserve Zod/OpenAPI route contracts
- keep module-local error definitions in `errors.ts`
- update the API module generator only after the hand-written `projects`
  module feels right

The `projects` module should remain the example future API modules copy.

### Phase 6: Database, Auth, and Provider Packages

Goal: adopt Effect where package logic has meaningful behavior, not where SDKs
already provide a clean boundary.

Database:

- keep Drizzle schema and query construction
- consider Effect repositories after the API service pattern is proven
- do not adopt `@effect/sql-pg` until Drizzle creates a real limitation

Auth:

- keep Better Auth as the authority
- consider Effect for managed API key helpers, permission checks, and reusable
  auth services
- do not wrap Better Auth configuration just to make it look Effect-shaped

Provider packages:

- use Effect for network SDK wrappers, verification, retries, and typed failure
  handling
- keep simple exports and pure helpers plain

### Phase 7: Observability and Testing

Goal: make the new execution model visible and testable.

Add observability only after the first migrated code paths are stable:

- use `Effect.fn` names or spans for meaningful operations
- use structured logs for harness and provider behavior
- add metrics where counts or durations matter
- use `@effect/vitest` for Effect code
- use `TestClock`, `TestConsole`, and service doubles for deterministic tests
- add property tests only for pure invariants with enough value to justify them

Do not add `@effect/opentelemetry` in the first migration just to prove we can.
Start with named `Effect.fn` operations, span annotations, and structured logs.
Add `@effect/opentelemetry` once there are enough Effect-native internals that
exporting Effect spans, logs, metrics, and context propagation to normal
OpenTelemetry providers is valuable.

`@effect/opentelemetry` is not a replacement for OpenTelemetry. It is the
bridge between Effect's runtime observability model and standard OpenTelemetry
exporters and providers.

## Error Model Transition

Current state:

- `better-result` is used for expected typed failures in several packages.
- throwing wrappers exist for compatibility and framework seams.
- package and domain errors are co-located with their owner.

Target state:

- internal operations return `Effect<A, E, R>`
- expected errors live in the `E` channel
- errors are schema-backed when they cross boundaries or benefit from encoding
- `Data.TaggedError` is reserved for local in-memory errors
- framework adapters run Effects and translate failures into transport-specific
  output
- `Result` wrappers remain only where needed for compatibility during migration
- `...OrThrow` wrappers remain only at framework seams, CLI process seams, or
  legacy compatibility boundaries

Do not create a global error package as part of this migration. Keep errors
co-located unless duplication proves a small shared primitive is necessary.

## Package Priority

| Area | Fit | Adoption Notes |
| --- | --- | --- |
| `packages/harness` | Very high | First target. Operational IO, process control, doctor checks, cleanup, and MCP behavior are natural Effect code. |
| `apps/cli` | High | Keep Commander. Use Effect behind command handlers for API calls, decoding, and exit-code decisions. |
| `packages/queues` | High | Event envelopes, publisher failures, consumers, retries, and handler tests fit well. |
| `packages/cron` | High | Schedules and recurring command contracts fit Effect's schedule and error model. |
| `packages/workflows` | High | Use Effect inside workflow steps and services while keeping Vercel Workflow as the runtime. |
| `packages/api` | High | Migrate after harness patterns are proven. Keep Hono and OpenAPI at the edge. |
| `packages/db` | Medium | Keep Drizzle. Consider Effect repositories after API services are Effect-backed. |
| `packages/auth` | Medium | Keep Better Auth. Use Effect for supporting helpers only where typed failures improve clarity. |
| `packages/payments`, `packages/storage`, `packages/email` | Medium | Useful for provider SDK wrappers, retries, and verification. Avoid wrapping simple exports. |
| `packages/deployment` | Medium | Useful for URL/environment resolution if logic grows. |
| `packages/analytics`, `packages/seo`, `packages/next-config`, `packages/ui` | Low | Keep mostly plain unless meaningful IO or failure handling is added. |
| `apps/web`, `apps/email`, `apps/studio`, `apps/api` | Low to medium | Apps stay framework shells. Use Effect only behind package calls, not as the app framework. |

## Generator Impact

Do not update generators until the hand-written reference modules are stable.
After `packages/harness` and `packages/api/src/modules/projects` demonstrate a
clean pattern:

- update `pnpm gen api-module` to emit Effect-backed service internals
- update `pnpm gen workflow-module` only if the workflow module pattern has
  proven better with Effect
- keep generated code conservative, explicit, and easy to delete

Generators should encode a proven standard, not an experiment.

The API module generator should eventually emit Effect-backed services only
after `projects` is migrated by hand and accepted as the gold standard. The
workflow module generator should follow the same rule. Generator output should
be authoritarian only after the hand-written pattern proves it is truly better.

## Effect Runtime Placement

Do not create a repo-wide `packages/effect` package at the start. That would
become a dumping ground too quickly.

Prefer this extraction order:

1. module-local helpers, such as `effect.ts`, `runtime.ts`, or `layers.ts`, when
   the module needs them
2. package-local helpers, such as `packages/harness/src/runtime.ts`, when
   several modules in the same package repeat the same boundary code
3. shared cross-package helpers only after the same stable pattern repeats in at
   least three packages

Some duplication is acceptable while the repo learns the right shape. Premature
centralization is worse than a little local repetition because it hides
ownership and makes the blast radius unclear.

Queue and workflow modules should not share a generic Effect runtime helper
until the code proves the need. Vercel owns the outer queue and workflow
runtimes. Effect should first live in the local operation being performed by the
handler or step.

## Retry Policy

Retry policy belongs where the failure semantics are understood.

Do not add generic retries to every provider package. Retry only when the
operation is idempotent or has a real idempotency key, and only when the error
class is known to be transient.

First useful candidates:

- API client fetches with transport failures and response decoding failures
- Resend sends when the operation has an idempotency strategy or safe duplicate
  behavior
- Blob uploads and reads with clear retryable network failures
- Stripe API calls that use Stripe idempotency keys
- queue and workflow internal provider calls, while leaving Vercel to own queue
  delivery and workflow step durability

Do not retry permission errors, validation errors, malformed payloads, missing
environment variables, or deterministic provider rejections. Those should fail
loudly.

## Acceptance Criteria

Each migration slice should satisfy these conditions:

- public command, API, and package contracts stay stable unless the change is
  intentionally documented
- expected failures are typed, tested, and translated at the boundary
- raw throws are removed from internals or justified as programmer invariants
- resource cleanup is explicit
- tests cover both success and failure paths
- the code is simpler to reason about than the pre-Effect version
- root checks relevant to the changed package pass

If a migration does not make the code clearer, stop and keep that area plain
TypeScript.

## Resolved Planning Questions

- `better-result` wrappers remain until callers migrate. Public Result helpers
  can stay when they are the clearest public contract. Private compatibility
  wrappers should be removed as each package becomes Effect-native.
- API and workflow generators should eventually emit Effect-backed internals,
  but only after hand-written reference modules prove the shape.
- Queue and workflow modules should keep Effect runtime helpers module-local or
  package-local until repeated code proves a shared helper is worth the
  abstraction.
- Provider retries should start at API clients and idempotent provider calls,
  not at Vercel Queue or Workflow boundaries where Vercel already owns durable
  retry behavior.
- Named `Effect.fn` spans and structured logs are enough for the first
  migration. `@effect/opentelemetry` should be added when there are meaningful
  Effect internals to export to standard OpenTelemetry infrastructure.

The recommended next implementation step is the Phase 1 harness reference
slice. The first serious target should be `packages/harness/src/mcp.ts` because
it has clear validation, typed failures, compatibility wrappers, and contained
tests without requiring process supervision or framework changes.
