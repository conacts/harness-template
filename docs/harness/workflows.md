# Workflows

`packages/workflows` owns Vercel Workflow definitions and starter helpers. Use
this document before adding workflow modules, workflow step IO, or workflow
dependency services.

## Module Shape

Each workflow module lives in `packages/workflows/src/modules/<workflow-name>/`.

- `README.md` classifies generated output as workflow starter scaffolding and
  records when action, audit, dependency, and journey closure become required.
- `schemas.ts` owns serializable input, result, trigger, and run contracts
  using Effect Schema.
- `workflow.ts` owns the Vercel `"use workflow"` and `"use step"` functions.
- `service.ts` owns the starter API that calls `workflow/api` through the
  package-local `WorkflowRuntime` service.
- `*.unit.test.ts` files cover starter behavior and Effect-backed step
  programs.
- `dependencies.ts` is optional. Add it only after a workflow step owns real
  dependencies such as storage, email, queues, API clients, or agent execution.

Use `pnpm gen workflow-module --args name=<workflow-name>` for new modules. The
generator intentionally emits no module-local dependency layer because generated
steps are pure placeholders.

## Dependency Standard

Vercel Workflow is the durable outer runtime. Effect is the internal execution
model for validation, step programs, provider calls, typed failures, and tests.

`apps/api` enables the `workflow/nitro` runtime only when `packages/cron`
contains an `enabled-product` job and the app is running on Vercel. Local Nitro
dev keeps it disabled by default so ordinary API and journey tests do not boot
workflow workers. `WORKFLOW_RUNTIME_ENABLED=1` opts in locally only when an
enabled job exists. The organization digest is currently a `disabled-example`,
so the full-reference checkout does not mount its route or boot its workers.

Workflow starters that invoke protected product services must pass a verified
access actor through their serializable input or module-local dependency
context. First-party workflow and system actors are trusted only when the target
action manifest declares the matching `trustedActorTypes` value; otherwise the
service-layer `@repo/access` check must deny the call.

Use this split:

- Starting a workflow run is real IO. Keep that dependency in
  `packages/workflows/src/runtime.ts` as `WorkflowRuntime`.
- Workflow input, result, and run contracts should use Effect Schema and the
  shared helpers in `packages/workflows/src/schemas.ts`.
- Pure step logic does not get a service or layer. Keep it as named
  `Effect.fn` programs in `workflow.ts`.
- Real workflow step IO gets a module-local `dependencies.ts` file with
  `Context.Service` definitions, live layers, and one `provide<Module>...`
  helper.
- Name services by application capability first, not by provider SDK. For
  example, prefer `OrganizationDigestContextStore` over `BlobClient` when the
  workflow needs persisted digest context.
- Do not import provider SDK clients directly inside step programs when a
  package service is the clearer boundary.
- Do not add repo-wide workflow dependency helpers until the same stable
  pattern repeats in at least three modules.

The framework boundary should stay thin:

1. `"use workflow"` validates input, calls `"use step"` functions, and validates
   the final result.
2. `"use step"` functions call `runPromiseEffectOrThrow(...)` once so typed
   workflow failures are preserved at the Promise boundary.
3. The exported `*Effect` step programs contain the actual logic and require
   services only when they perform real IO.

## Adding Real Step IO

When a workflow step needs a dependency, add the smallest module-local service
surface that expresses the behavior:

```ts
import { Context, Effect, Layer } from "effect"

class DigestContextStore extends Context.Service<
  DigestContextStore,
  {
    readonly load: (organizationId: string) => Effect.Effect<DigestContext>
  }
>()("DigestContextStore") {}

const DigestContextStoreLive = Layer.succeed(DigestContextStore)({
  load: Effect.fn("workflows.organizationDigest.contextStore.load")(function* (organizationId) {
    // Call package-owned storage/API services here, not directly from workflow steps.
    return { organizationId }
  }),
})
```

Then provide the layer only at the step boundary or in a module-local starter
helper. Tests should inject services with `Effect.provideService` or a test
layer and should avoid mocking provider modules.

## Retry And Failure Rules

Workflow step retry behavior belongs to Vercel Workflow unless the package code
understands the provider's idempotency and transient failures.

- Retry transport failures only for idempotent operations or operations with a
  real idempotency key.
- Do not retry validation, permission, malformed payload, or missing env
  failures.
- Classify future provider failures as retryable or fatal before adding retry
  policy.
- Keep workflow start failures classified through `WorkflowStartError`.

## Generator Rule

The workflow generator should teach the minimum standard:

- module-local starter status and closure guidance
- schemas
- Effect Schema validation
- workflow and step functions
- Effect-backed step programs
- starter service using `WorkflowRuntime`
- Promise compatibility starter
- Effect-native starter
- `@effect/vitest` tests

Do not update the generator to emit module-local services, layers, or
`dependencies.ts` until generated workflows need a real dependency by default.
Do not emit placeholder action, audit, or journey rails. Add those only when a
named product capability owns the corresponding surface, lifecycle event, or
end-to-end proof.
