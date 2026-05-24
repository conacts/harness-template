# Agent Automation

This repository can support scheduled agent work, but the boundary must stay
small and explicit. Cron, workflow orchestration, and agent execution are
separate responsibilities.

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
- AI SDK-backed agents run inside constrained workflow steps when the task needs
  reasoning, tool use, or structured language output.
- Durable application state lives in Postgres, Blob, queues, email, or other
  app-owned resources. Do not rely on an agent filesystem as the source of
  truth.

## First Use Case

The reference use case should be a daily organization intelligence digest.

1. Cron calls an internal API route such as `/api/cron/organization-digest`.
2. The route verifies `CRON_SECRET`.
3. The route starts a durable workflow, not the full agent directly.
4. The workflow loads organization, workspace, and recent activity context.
5. The workflow hydrates bounded reference material from Blob or the database.
6. An agent runtime runs with an allowlisted tool surface.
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

## Runtime Fit

The canonical agent loop is the AI SDK adapter under `packages/agents/src/sdk`.
That adapter translates model and tool loop events into the durable
`packages/agents` ledger.

Shared product tool registration lives in `packages/agent-runtime-tools`.
Runtime hosts should consume that package instead of rebuilding product tool
registries in `apps/api`, `apps/ai`, or future workers.

`apps/ai` is the current long-running AI boundary. It should execute existing
durable `agentRunId` values and report lifecycle progress back through
`packages/agents`. Product APIs and workflows should call that boundary or a
narrower package wrapper instead of embedding Flue, Codex, or AI SDK runtime
code directly in route handlers. `apps/api` dispatches to this boundary with
`AGENT_RUNTIME_URL` and the shared `AGENT_RUNTIME_SERVICE_TOKEN`; that
service-to-service route should stay internal. The executor loads the durable
run, builds the `@repo/agents/sdk` runtime context, exposes only the run's
allowed shared tool definitions, records model/tool progress through
`packages/agents`, and completes or fails the run in the durable ledger.

Flue remains optional runtime infrastructure. Use it when its process host,
session, role, skill, or sandbox behavior is useful, but keep Flue run ids as
runtime metadata rather than durable product ids. Keep Flue behind explicit
facade paths; do not mount its native run API as the product contract. Full
coding agents or browser-heavy jobs should run in a real sandbox provider.
Workflow should orchestrate those sandboxes instead of pretending its durable
state is a mutable filesystem.

## Vercel Cron

Cron job definitions live in `packages/cron` so job ids, route paths, and
schedules have one typed source of truth. The API project's `apps/api/vercel.json`
still declares the Vercel platform cron entries, and the API Nitro config
validates that file against `packages/cron` before emitting Build Output API
configuration. Cron schedules use five-field cron syntax and run in UTC. Vercel
invokes the configured production deployment path.

Keep cron routes thin:

- Verify `CRON_SECRET`.
- Validate fixed route inputs.
- Start or enqueue the durable work.
- Return JSON.

Do not do long-running agent work directly inside the cron request handler.

When adding a cron job:

1. Define the job in `packages/cron` with a stable id, module-local route path,
   and five-field UTC schedule.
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

The API app uses Nitro with `workflow/nitro` so Hono routes and Workflow DevKit
directives compile together. Keep `apps/api/nitro.config.ts` small and route all
requests through `src/server.ts`. Vercel cron definitions remain visible in
`apps/api/vercel.json`; the Nitro config validates them against `packages/cron`
and copies the package definitions into Build Output API during Vercel builds.

## Implementation Order

1. Keep the initial cron route protected by `CRON_SECRET`.
2. Keep workflow definitions inside `packages/workflows`.
3. Implement the daily organization digest workflow with deterministic,
   testable service functions first.
4. Add the AI SDK-backed agent step only after the non-agent workflow path is
   clear.
5. Add provider tools one at a time, with tests and docs for each permission
   surface.

## References

- [Vercel Cron Jobs](https://vercel.com/docs/cron-jobs)
- [Vercel Workflow](https://vercel.com/docs/workflow)
- [Workflow SDK](https://workflow-sdk.dev/)
- [AI SDK](https://ai-sdk.dev/docs)
- [Flue](https://github.com/withastro/flue)
