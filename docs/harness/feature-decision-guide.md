# Feature Decision Guide

Use this guide before adding a new feature, package, module, provider, route,
workflow, or generator. The goal is not to make every answer mechanical. The
goal is to ask the right questions before code lands in the wrong place.

## First Question

What kind of change is this?

- **Provider plumbing**: SDK clients, env contracts, constants, or adapters for
  a third-party service.
- **Durable primitive**: reusable product state such as audit, documents,
  storage objects, AI generations, evidence, evals, or exports.
- **App-owned domain**: product-specific behavior that belongs to this API but
  is not reusable enough to become a template primitive yet.
- **Transport adapter**: HTTP routes, CLI commands, cron triggers, queue
  consumers, or workflow starters around existing behavior.
- **Runtime harness behavior**: worktree setup, local env, DB provisioning,
  portless URLs, Codex MCP setup, browser profiles, or diagnostics.

If the feature does not fit one of those buckets, stop and name the boundary
before implementing it.

## Distribution Question

Before adding a package or provider, decide how it participates in the template
distribution model from
[`template-distribution.md`](./template-distribution.md):

- `kernel` for behavior required by every generated project;
- `capability` for reusable source-owned product behavior;
- `provider-adapter` for provider-specific integration;
- `example` for reference behavior that is not silently production-complete;
- `pack` for a curated composition with no hidden business logic;
- `full-reference` for behavior composed by this checkout to prove the system.

Do not mark a package installable until its dependencies, runtime requirements,
surface expectations, maturity, and intentional omissions are machine-readable
or explicitly excluded by the package-classification contract.

## Ownership Questions

### Does It Own Durable State?

If yes, identify the lifecycle records before writing code. Durable state
usually needs:

- database schema and migrations;
- an Effect-backed service;
- a repository boundary;
- typed package errors;
- audit events for product-visible transitions;
- testing helpers under `src/testing`;
- package or module docs.

If no, keep it thinner. Provider shell packages should not grow fake services
until they own real operations.

### Is It Reusable Across Products?

If yes, prefer a `packages/*` workspace. Good examples are `packages/audit`,
`packages/documents`, `packages/storage`, `packages/queues`, and future
`packages/ai`, `packages/evidence`, `packages/evals`, or `packages/exports`.

If no, prefer an app-owned API module under `packages/api/src/modules/*`.
Product-specific package extraction can happen later if the module becomes a
real reusable primitive.

### Does an Existing Package Already Own the Lifecycle?

If yes, compose that package instead of duplicating its persistence.

Examples:

- identity/auth policy belongs in `packages/auth`;
- document/version/chunk/source-span behavior belongs in `packages/documents`;
- audit history belongs in `packages/audit`;
- storage object metadata and Blob provider behavior belongs in
  `packages/storage`;
- queue topics, publishing, and consuming helpers belong in `packages/queues`.

API modules should adapt these packages. They should not reimplement their
repositories.

### Is This an API Adapter or a Domain?

Routes should parse input, attach auth context, run an Effect service, map
typed errors, and serialize output. They should not own provider SDK calls,
database queries, or long workflows unless the module is intentionally still an
app-owned domain.

If a route starts coordinating multiple durable packages, strongly consider
creating a package-level service or module-local service that names that use
case.

### Which Public Entrypoint Owns Runtime Composition?

For an architecture-sensitive package, classify every public export before
adding a consumer. Provider-neutral core, policy, fake, memory, and testing
exports belong in `runtimeFree`; provider SDK, env, default service/repository,
and process composition belongs in `runtimeAdapters`; framework-owned exports
belong in `framework`.

Prefer an injected interface on a runtime-free surface and let the app import
the explicit adapter. Do not make the package root convenient by eagerly
pulling an optional provider or server graph into consumers that selected a
narrow operation. Run `pnpm architecture:check` after the export map or its
transitive imports change.

### Does It Need Audit?

Use audit for product-visible lifecycle history, not for every internal read.
Create a package-local `src/audit/` folder when the owner emits more than
trivial one-off audit events. Keep audit action names, record helpers, and audit
failure wrapping there so the service reads like a use-case coordinator instead
of a bundle of audit plumbing.

Audit should be fail-loud when it is part of the product contract. Do not make
required audit writes best-effort unless a repo doc explains why the behavior
is intentionally lossy.

### Does It Need Access?

If the feature reads sensitive product state, mutates durable state, starts a
workflow, publishes a queue event, calls a provider on behalf of a tenant, or
exposes a tool/agent/CLI/SDK surface, decide the service-layer access check
before wiring the surface.

Use `packages/auth` to verify and normalize the caller, `packages/actions` to
declare the product capability and required permissions, and `packages/access`
to evaluate the actor against organization, workspace, action, and resource
facts. API middleware can reject obviously under-permissioned credentials, but
it does not protect tools, workflows, agents, CLI, SDK methods, cron jobs, or
direct service callers.

Add deny-path tests for sensitive operations. The important assertion is that a
denied caller fails before product rows, audit events, storage objects, provider
calls, queue publishes, or workflow starts are created. Add a cross-package
journey when the transport gate can pass but action-specific service access
should deny.

### Does It Need Queues?

Use queues for internal asynchronous work inside the API deployment boundary,
not for public webhook ingress. Frontend applications and external providers
should call authenticated API routes first; those routes or package services may
then publish internal queue events.

Create a package-local `src/queues/` folder when the owner publishes or handles
queue events. Keep payload schemas, publisher interfaces, provider adapters, and
handlers there. Services should depend on that package-local queue boundary, not
directly on the provider package.

Local and test behavior should default to no-op or memory queue publishers
unless a test explicitly opts into hosted Vercel Queues behavior.

### Does It Need a Flow Diagram?

Add a module-local `flows.md` when a module coordinates multiple packages,
provider calls, audit events, queues, workflows, or state transitions. Keep the
diagram near the code it explains.

Good homes:

- `packages/api/src/modules/<module>/flows.md` for HTTP adapter flows;
- `packages/<package>/flows.md` for package-internal lifecycle flows;
- `packages/workflows/src/modules/<workflow>/flows.md` for durable workflow
  step flows.

Do not add flow files for simple CRUD unless the diagram clarifies a real
boundary.

## Organization vs Workspace

Use these words consistently:

- **Organization**: tenant, auth, membership, permission, audit, and billing
  boundary. Organizations come from Better Auth and scope most durable product
  data.
- **Workspace**: app-owned work container inside an organization. A workspace is
  not an auth tenant. It is a product resource that groups work.

Prefer `organizationId` for ownership and authorization. Prefer `workspaceId`
only when the feature is genuinely scoped to a workspace within an organization.

If a future product needs a narrower name than `workspace`, introduce that
product-specific resource above or beside the workspace. Do not blur
`organization` and `workspace` to avoid another migration.

## Generator Questions

Read `docs/harness/generator-contract.md` before changing generator behavior or
using a generator as the architectural precedent for a new package shape.

Use generators when they encode the current standard:

- `pnpm gen product-domain` for product slices that need package + API +
  journey + docs rails;
- `pnpm gen package` for reusable packages that own behavior;
- `pnpm gen api-module` for app-owned API modules;
- `pnpm gen workflow-module` for workflow modules;
- `pnpm gen tool` for product-owned AI SDK tools inside an existing package.

Generated packages include a README and local `AGENTS.md`. Generated API
modules include local `AGENTS.md`. Generators do not create empty `src/audit/`
or `src/queues/` capability folders; add those folders only with real behavior.
Generated product domains include audit rails and a journey because those are
part of the product-domain contract, but they do not create database schema or
migrations.

Generators should also say what is intentionally absent. For durable packages
and product domains, that includes scenario, example, seed/materializer, tool,
and transaction folders until the owning behavior exists.

If hand-written reference code has moved ahead of generator output, update the
generator before using it for more work.

## Decision Outcomes

### Create a Product Domain

Choose this when the feature is a new product slice that should be visible
across package service, API adapter, audit history, journey/e2e proof, and
product docs. Start with `pnpm gen product-domain`, then replace the generated
starter lifecycle with real domain behavior. Do not treat the generated
in-memory repository as durable storage.

### Create or Extend a Package

Choose this when the feature owns reusable durable behavior or provider-backed
operations. The package should own service, errors, repository/provider
boundary, tests, docs, and local `AGENTS.md`.

### Create or Extend an API Module

Choose this when the feature is app-owned product behavior or a thin HTTP
adapter around a package. If the module only adapts a package, keep it thin and
do not add duplicate persistence.

### Create or Extend a Provider Package

Choose this when the feature exposes third-party SDK setup, env validation, or
remote operations. Keep it plain until it owns real IO with typed failures.

### Publish a Registry Item or Pack

Choose this only after the workspace is classified as registry-eligible and the
selected install shape is closed across dependencies, authorization, durable
links, side effects, and relevant journeys. Eligibility is a candidate signal,
not permission to publish.

Use an atomic item for one source-owned workspace. Use a pack for a supported
composition whose dependencies are explicit and which owns no hidden business
logic. Add a disposable clean-target fixture and run `pnpm registry:sync`,
`pnpm registry:validate`, and `pnpm registry:check`. Do not invent a package
variant field when item or pack manifests already express the distinction.

### Create or Extend a Workflow Module

Choose this when the work is durable, asynchronous, scheduled, or long-running.
Workflow modules should keep step inputs/outputs explicit and should not hide
product logic in cron handlers.

### Create or Extend Harness Behavior

Choose this only when the work changes how a developer, agent, or worktree
operates. Harness behavior should be idempotent, inspectable, and isolated per
worktree.

## Before Opening the Editor

Answer these questions in plain language:

1. What is the lifecycle this feature owns?
2. Which package or module owns that lifecycle today?
3. Does this create durable state?
4. Does it need an audit event?
5. Which action id and permission requirement protect it?
6. Where does the service-layer access check run, and what deny-path test proves
   it fails before side effects?
7. Does it need an API route, CLI command, queue consumer, cron trigger, or
   workflow starter?
8. Which generator should create or update the starting shape?
9. What test proves the feature works at the right boundary?
10. What document should change with the code?
11. If it will be distributed, which atomic item or pack owns the supported
    install shape, and what disposable fixture proves it?

If the answers are unclear, write the boundary down before implementing.
