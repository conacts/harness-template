# Effect Adoption Plan

This repository should adopt Effect as the default internal programming model
where it makes the system clearer, safer, and easier to test. "Full adoption"
does not mean replacing every framework, schema library, SDK, or app surface.
It means using Effect in every layer where typed failures, explicit
dependencies, resource ownership, retries, schedules, observability, and
testable async workflows improve the code.

For a package-by-package adoption grade and target list, see
`docs/harness/effect-package-audit.md`.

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
- Do not add a separate Result library to new packages unless the package API
  explicitly needs that consumer contract.
- Raw throws are defects or framework escape hatches, not routine control flow.

This is intentionally strict. A template should encode the best path by
default so future applications do not rediscover the same error handling,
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

The current repository has already been moving toward this shape with a
framework-edge, typed-core architecture. Effect is the complete version of that
direction because it covers typed failures, dependencies, interruption,
resource lifecycles, observability, and deterministic tests in one model.

## Effect and Plain Result Boundaries

Effect should be the default model for application internals. A plain Result
type can still be useful at an intentional public boundary, but it should not
compete with Effect inside the same flow.

Use Effect when the operation has:

- async work
- dependency requirements
- resource acquisition or cleanup
- retries, schedules, timeouts, or polling
- observability needs
- test services, clocks, consoles, or other deterministic runtime concerns

Use a plain Result boundary only when the operation is:

- a simple synchronous value transformation
- a compatibility surface for existing callers
- a framework or CLI boundary that should return a plain value instead of an
  Effect program
- a small public package API where exposing Effect would be needless coupling

The clean relationship is Effect inside, `Result` at the boundary when useful.
Do not wrap every Effect failure in `Result` and continue composing inside the
same module; that loses Effect's dependency channel, interruption semantics,
scoped resource model, cause information, schedules, and observability context.

Compatibility wrappers should remain only while callers migrate. Public Result
helpers may be added later if they are genuinely the clearest consumer contract,
but that should be a deliberate API decision rather than a default.

Do not add `better-result` or another Result library to a new package or module
unless the API intentionally exposes a plain value result for compatibility or
consumer ergonomics. The current codebase no longer depends on `better-result`;
keep that as the default until a real public API need proves otherwise.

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

## Style Rules

Effect code in this repository should be direct, explicit, and boring to
operate. The final product should feel stricter than normal TypeScript, not more
mysterious.

Follow these rules:

- Prefer `Effect.fn("package.module.operation")` for reusable business and
  runtime operations. The name should be stable enough to appear in logs and
  traces.
- Keep Effect programs at the use-case level. A service method may compose many
  smaller Effects, but each helper should still have a clear domain name and
  failure type.
- Keep errors local to the package or module that owns them. Use
  schema-backed errors when an error crosses a boundary or needs stable
  serialization. Use local tagged errors for in-memory control flow.
- Model dependencies as services and layers when the dependency is real:
  database access, process execution, file-system access, clocks, provider SDKs,
  or external HTTP clients. Do not create a service that only hides one pure
  function.
- Decode or validate external data at the boundary before it enters internal
  Effect code.
- Redact secrets at the boundary where data becomes logs, diagnostics, CLI
  output, spans, or errors.
- Use Effect schedules, retries, timeouts, and scoped resources instead of
  hand-rolled loops, ad hoc timers, and manual cleanup when the behavior is
  operationally meaningful.
- Keep framework adapters thin. Hono, Commander, Vercel Queues, and Vercel
  Workflow should translate into and out of Effect programs; they should not
  become the home for domain behavior.
- Make tests deterministic. Use test services, controlled clocks, captured
  output, and explicit dependency injection instead of global mocks when Effect
  gives us the cleaner tool.

## Runtime Boundary Rule

Effect programs should be run only at framework, process, or compatibility
boundaries.

Allowed places to call runtime functions such as `Effect.runPromise`,
`Effect.runSync`, or `Effect.runPromiseExit`:

- Commander command handlers
- Hono route adapters
- Vercel Queue handlers
- Vercel Workflow steps or workflow entrypoints
- process entrypoints such as package CLI files
- public compatibility wrappers that deliberately expose `Result`, Promise, or
  throwing APIs
- tests

Do not run Effects inside lower-level service functions, repositories, provider
wrappers, or module internals. Those functions should return Effects and let the
edge decide how to execute and translate them.

## Anti-Patterns

Avoid these even if they appear to make a migration faster:

- Do not create a global `packages/effect` helper package until repeated,
  stable cross-package needs prove it is worth the shared abstraction.
- Do not convert pure helpers just to use Effect.
- Do not use Effect to hide unclear control flow behind generic helper names.
- Do not wrap an Effect failure in `Result` and then continue composing inside
  the same internal module.
- Do not run Effects deep in the call stack because a caller wants a Promise.
  Add a deliberate adapter at the package or framework boundary instead.
- Do not introduce layers for dependencies that are not dependencies.
- Do not retry operations without proving they are idempotent or explicitly
  safe to duplicate.
- Do not catch all failures and collapse them into generic errors. Preserve
  cause, operation name, relevant identifiers, and retryability.
- Do not use Effect to replace Vercel Queues, Vercel Workflow, Hono, Commander,
  Better Auth, Drizzle, T3 Env, or Zod/OpenAPI. Effect structures our internal
  work behind those tools.

## Final Success Metrics

The Effect migration is successful when the repository consistently satisfies
these conditions:

- Non-trivial package internals return `Effect<A, E, R>` instead of throwing,
  returning nullable sentinels, or using untyped Promise rejection for expected
  failures.
- Framework and process entrypoints are visibly thin adapters that run Effect
  programs and translate outcomes into HTTP responses, CLI JSON, queue
  acknowledgement behavior, workflow step behavior, or compatibility wrappers.
- Expected failures are typed, local, documented by tests, and serializable when
  they cross process or network boundaries.
- Runtime dependencies are explicit through services, layers, or constructor
  parameters instead of hidden global imports.
- Operational behavior such as retries, polling, timeout, cleanup, and
  redaction is expressed once in the owning module and covered by tests.
- Plain Result wrappers are absent by default and may be reintroduced only for
  deliberate public boundary contracts.
- New generated modules follow the hand-written gold standard after it is
  proven, rather than creating weaker code than humans would write.
- A developer can inspect a module and quickly answer: what can fail, what it
  depends on, where it runs, how it is tested, and how failures leave the
  boundary.

## Current State

The first migration has landed. Effect is active in the operational core, and
`better-result` is no longer a dependency. The current standard is:

- keep `effect@beta` installed only where it is actively used
- keep `@effect/vitest` installed only where tests need Effect helpers
- keep framework adapters as the only routine Effect runners
- keep generated package, API module, and workflow module output aligned with
  the hand-written Effect standards
- keep `...OrThrow` wrappers only at framework, CLI, process, or compatibility
  boundaries

Do not migrate React UI, Next.js config, metadata packages, or thin provider
exports unless they gain meaningful IO, typed failure, resource ownership, or
testability concerns.

## Ongoing Hardening Areas

### Harness Runtime Model

Goal: make `packages/harness` the reference implementation for operational
Effect code.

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

### CLI Internals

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

### Queues, Cron, And Workflows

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

### API Gold Standard Domain

Goal: keep `workspaces` and generated API modules aligned around the
Effect-backed reference shape.

`workspaces` is the hand-written reference API module. It is Effect-first and no
longer keeps temporary Result compatibility wrappers. New generated API modules
should follow that shape instead of creating weaker service internals.

The current standard is:

- keep `workspaces` service functions Effect-native
- model repository dependencies with services or explicit layer boundaries
- keep Hono routes as adapters that run Effect programs and serialize API
  errors
- preserve Zod/OpenAPI route contracts
- keep module-local error definitions in `errors.ts`

The `workspaces` module should remain the example future API modules copy.

### Database, Auth, And Provider Packages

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

- stay plain while they only expose env contracts, constants, templates, SDK
  client factories, or direct SDK re-exports
- introduce Effect only when the package owns a real provider operation such as
  send, checkout, upload, delete, signed URL creation, status lookup, or webhook
  verification
- use package-local services such as `EmailService`, `PaymentsService`, and
  `StorageService` only once those services express real behavior and typed
  provider failures
- keep retry and idempotency policy next to the operation that understands the
  provider semantics

### Observability And Testing

Goal: make the new execution model visible and testable.

Add observability after migrated code paths are stable enough to benefit from
it:

- use `Effect.fn` names or spans for meaningful operations
- use structured logs for harness and provider behavior
- add metrics where counts or durations matter
- use `@effect/vitest` for Effect code
- use `TestClock`, `TestConsole`, and service doubles for deterministic tests
- add property tests only for pure invariants with enough value to justify them

Do not add `@effect/opentelemetry` just to prove we can. Start with named
`Effect.fn` operations, span annotations, and structured logs. Add
`@effect/opentelemetry` once there are enough Effect-native internals that
exporting Effect spans, logs, metrics, and context propagation to normal
OpenTelemetry providers is valuable.

`@effect/opentelemetry` is not a replacement for OpenTelemetry. It is the
bridge between Effect's runtime observability model and standard OpenTelemetry
exporters and providers.

## Error Model Transition

Current state:

- Effect is used for expected typed failures in migrated packages.
- throwing wrappers exist only for compatibility and framework seams.
- package and domain errors are co-located with their owner.

Target state:

- internal operations return `Effect<A, E, R>`
- expected errors live in the `E` channel
- errors are schema-backed when they cross boundaries or benefit from encoding
- `Data.TaggedError` is reserved for local in-memory errors
- framework adapters run Effects and translate failures into transport-specific
  output
- Result wrappers are absent by default and require a deliberate public API
  reason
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
| `packages/email` | Medium, active | Owns Effect-backed organization-invitation delivery with local capture and typed Resend failures. |
| `packages/payments` | Medium, deferred | Add Effect only when real Stripe operations replace the current env/client shell. |
| `packages/storage` | Medium | Owns Effect-backed storage-object metadata plus typed Blob upload/delete helpers. Add read, signed URL, or listing operations only when real flows need them. |
| `packages/deployment` | Medium | Useful for URL/environment resolution if logic grows. |
| `packages/analytics`, `packages/seo`, `packages/next-config`, `packages/ui` | Low | Keep mostly plain unless meaningful IO or failure handling is added. |
| `apps/app`, `apps/web`, `apps/email`, `apps/studio`, `apps/api` | Low to medium | Apps stay framework shells. Use Effect only behind package calls, not as the app framework. |

## Generator Impact

Generators should encode the current standard, not yesterday's migration
scaffolding. The package and API module generators should emit Effect-backed
service internals and Effect-native errors by default. They should not add
`better-result` or another Result library to new packages or modules unless the
generated API explicitly exists to expose a plain-value compatibility contract.

Keep generated code conservative, explicit, and easy to delete. The workflow
module generator should stay aligned with the hand-written workflow module
shape: Effect inside the domain service and workflow boundary code only where it
clarifies the Vercel Workflow contract.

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

For workflow modules, `packages/workflows/src/runtime.ts` is the package-local
service boundary for starting workflow runs through `workflow/api`. Generated
workflow modules should not emit module-local dependency layers. Add
`dependencies.ts` only when a workflow step owns real IO such as storage, email,
queues, API clients, or agent execution. See `docs/harness/workflows.md` for
the full workflow dependency standard.

## Retry Policy

Retry policy belongs where the failure semantics are understood.

Do not add generic retries to every provider package. Retry only when the
operation is idempotent or has a real idempotency key, and only when the error
class is known to be transient.

First useful candidates:

- API client fetches with transport failures and response decoding failures
- Resend sends only when the operation has an idempotency strategy or safe
  duplicate behavior
- Blob uploads and reads with clear retryable network failures and deterministic
  object semantics
- Stripe API calls only when mutating operations use Stripe idempotency keys
- queue and workflow internal provider calls, while leaving Vercel to own queue
  delivery and workflow step durability

Do not retry permission errors, validation errors, malformed payloads, missing
environment variables, or deterministic provider rejections. Those should fail
loudly.

## Provider Package Trigger Rule

Do not add a placeholder Effect service to `packages/payments`; its current env
contract and SDK factory are already clear. `packages/email` now owns its first
real operation through the organization-invitation `EmailService`. Keep that
service bounded to real messages, typed failures, capture/provider transports,
and idempotency policy. `packages/storage` also owns DB-backed storage-object
metadata lifecycle.

When a real operation is added, the implementation must include:

- a package-local service named for the application capability, such as
  `EmailService`, `PaymentsService`, or `StorageService`;
- typed provider failures with safe, redacted context;
- explicit retry classification;
- an idempotency rule for every retried mutation;
- `@effect/vitest` tests for success, provider failure, missing credential, and
  non-retryable failure paths;
- promise or framework wrappers only at application, route, workflow, queue, or
  compatibility boundaries.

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

- Public Result helpers can exist only when they are the clearest public
  contract. Private compatibility wrappers should be removed as each package
  becomes Effect-native.
- Package and API module generators emit Effect-backed internals by default.
  Workflow generator output should continue tracking the hand-written workflow
  module shape.
- Queue and workflow modules should keep Effect runtime helpers module-local or
  package-local until repeated code proves a shared helper is worth the
  abstraction.
- Provider retries should start at API clients and idempotent provider calls,
  not at Vercel Queue or Workflow boundaries where Vercel already owns durable
  retry behavior.
- Named `Effect.fn` spans and structured logs are enough for now.
  `@effect/opentelemetry` should be added when there are meaningful Effect
  internals to export to standard OpenTelemetry infrastructure.

The recommended next implementation step is a package-by-package audit that
tightens existing Effect usage, removes stale compatibility seams, and keeps
generators aligned with the hand-written gold standards.
