# Agent Automation

This repository can support scheduled agent work, but the boundary must stay
small and explicit. Cron, workflow orchestration, and agent execution are
separate responsibilities.

This document governs product-owned runtime automation. Codex automations that
implement Linear issues, review and merge PRs, recover leases, promote ready
work, or scout the repository are a separate delivery control plane. Their
state machine and role contracts live in
[`../automation/autonomous-development.md`](../automation/autonomous-development.md).
Do not model the development loop as Vercel Cron or application workflow state.

## Model

Use this shape for scheduled intelligent work:

```txt
Vercel Cron -> internal API route -> durable workflow -> bounded agent step -> app services
```

- Vercel Cron owns time-based scheduling only.
- API cron routes verify `Authorization: Bearer $CRON_SECRET` before doing any
  work.
- Workflows own durable orchestration, retries, sleeps, hooks, and long-running
  state.
- Flue-style agents run inside constrained workflow steps when the task needs
  reasoning, tool use, or structured language output.
- Durable application state lives in Postgres, Blob, queues, email, or other
  app-owned resources. Do not rely on an agent filesystem as the source of
  truth.

## Disabled Reference Use Case

The repository retains a daily organization intelligence digest as a reference
module, but it is a `disabled-example`, not an installed product capability.
The full-reference checkout does not mount its API route, schedule it in
Vercel, or start Workflow DevKit workers for it. Promote it to
`enabled-product` only after the steps below own real product behavior.

1. Cron calls an internal API route such as `/api/cron/organization-digest`.
2. The route verifies `CRON_SECRET`.
3. The route starts a durable workflow, not the full agent directly.
4. The workflow loads organization, workspace, and recent activity context.
5. The workflow hydrates bounded reference material from Blob or the database.
6. A Flue agent runs with an allowlisted tool surface.
7. The workflow persists the digest and optionally sends email or creates a
   Linear issue.

This proves cron, workflows, storage, queues, and agent tooling without giving
the agent broad product or provider access.

## Agent Boundaries

Agents are bounded workers, not privileged application runtimes.

- Give each agent a specific task and output schema.
- Pass only the tools needed for that task.
- Prefer app service tools such as `readOrganization`, `listWorkspaces`,
  `readRecentActivity`, and `writeDigestDraft` over raw database access.
- Scope storage tools to explicit prefixes such as
  `organizations/{organizationId}/agent-notes/`.
- Do not give agents broad CMS, database, payment, or provider credentials.
- Public-writing workflows should create drafts first and require human
  approval before publication.
- Every run should record `runId`, `organizationId`, trigger source,
  idempotency key, model/tool limits, and output validation results.

## Flue Fit

Flue is a strong candidate for the agent harness layer because it is headless,
programmable, TypeScript-first, and built around harnesses, sessions, tools,
skills, roles, and sandbox adapters.

Treat Flue as experimental infrastructure. Keep it behind a small package
boundary until its APIs and our usage pattern are proven.

Flue can use lightweight virtual sandboxes for simple agents. Full coding agents
or browser-heavy jobs should run in a real sandbox provider. Workflow should
orchestrate those sandboxes instead of pretending its durable state is a mutable
filesystem.

## Vercel Cron

Cron job definitions live in `packages/cron` so job ids, route paths, and
schedules have one typed source of truth. Every definition is classified as
`disabled-example` or `enabled-product`. Only enabled product jobs are mounted
by the API app, emitted into `apps/api/vercel.json`, and allowed to activate the
Workflow runtime. The API Nitro config validates that file against
`packages/cron` before emitting Build Output API configuration. Cron schedules
use Vercel's numeric five-field cron subset and run in UTC. Each field accepts
wildcards, lists, ranges, and steps within the provider's documented bounds:
minute `0-59`, hour `0-23`, day-of-month `1-31`, month `1-12`, and day-of-week
`0-6`. Named months and weekdays are unsupported, and day-of-month and
day-of-week cannot both be constrained. Registry ids and paths stay unique;
distinct jobs may share a schedule. Vercel invokes the configured production
deployment path.

Keep cron routes thin:

- Verify `CRON_SECRET`.
- Validate fixed route inputs.
- Start or enqueue the durable work.
- Return JSON.

Do not do long-running agent work directly inside the cron request handler.

When adding a cron job:

1. Define the job in `packages/cron` with a stable id, module-local route path,
   five-field UTC schedule, and explicit status.
2. Add the matching Vercel cron entry to `apps/api/vercel.json`.
3. Add the API cron route in `packages/api/src/modules/cron`.
4. Start the durable workflow or queue target from the route service.
5. Run `pnpm build`; the API Nitro config fails if `vercel.json` drifts from
   `packages/cron`.

## Workflow

Workflow is the right layer for multi-step automation because it can pause,
resume, retry, sleep, and keep durable event state. Use it for steps like:

- select target organizations
- collect context
- call an agent
- persist the result
- send notifications
- wait for approval
- resume from an external hook

Keep workflow step inputs and outputs serializable and schema-validated.

`packages/workflows` owns workflow definitions and starter helpers. Each
workflow belongs in `packages/workflows/src/modules/<workflow-name>/`, with
`schemas.ts` for input/result contracts, `workflow.ts` for `"use workflow"` and
`"use step"` functions, and `service.ts` for the starter that calls
`workflow/api` through the package-local `WorkflowRuntime` service. API routes
should call a small starter interface rather than importing `workflow/api`
directly throughout the route layer. `apps/api` wires the real starter into the
Hono app composition root. Read `docs/harness/workflows.md` before adding
module-local workflow dependency services or real workflow step IO.

Use `pnpm gen workflow-module --args name=<workflow-name>` when adding a new
workflow module. The generator creates the module-local contract, workflow,
starter service, unit tests, and starter composition wiring. Treat the generated
workflow as the minimum structure every future workflow module should preserve:
schema-validated input and output, typed Effect errors, Effect-backed step
programs, a Promise compatibility starter, an Effect-native starter, and
`@effect/vitest` coverage. Generated modules do not include module-local
services or layers because the starter is intentionally pure until a step owns a
real dependency.

The API app can use Nitro with `workflow/nitro` so Hono routes and Workflow
DevKit directives compile together. The module is activated only when the cron
registry contains an `enabled-product` job and the runtime is Vercel or locally
opted in. Keep `apps/api/nitro.config.ts` small and route all requests through
`src/server.ts`. Enabled Vercel cron definitions remain visible in
`apps/api/vercel.json`; the Nitro config validates them against `packages/cron`
and copies them into Build Output API during Vercel builds.

## Implementation Order

1. Keep the organization digest classified as `disabled-example` while it is
   only starter scaffolding.
2. Implement the daily organization digest workflow with deterministic,
   testable service functions first.
3. Add the Flue agent step only after the non-agent workflow path is clear.
4. Add provider tools one at a time, with tests and docs for each permission
   surface.
5. Promote the cron job to `enabled-product`, add the matching Vercel entry,
   and keep the route protected by `CRON_SECRET` only after the workflow is
   complete.

## References

- [Vercel Cron Jobs](https://vercel.com/docs/cron-jobs)
- [Vercel Workflow](https://vercel.com/docs/workflow)
- [Workflow SDK](https://workflow-sdk.dev/)
- [Flue](https://github.com/withastro/flue)
