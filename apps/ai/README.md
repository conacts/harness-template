# ai

Dedicated AI app for long-running agent processes.

The durable contract is `agentRunId`-based execution owned by
`packages/agents`. This app is the runtime host: it starts long-running work,
executes the canonical `@repo/agents/sdk` loop for durable runs, and reports
progress back to the durable ledger. It should not own product state, agent
policy, tool descriptors, or model-call persistence.

## Flue Decision

Flue is not the product runtime. The critical path is the internal durable-run
worker route backed by `@repo/agents/sdk`; Flue run ids are never product ids,
and product clients should watch durable run state through `apps/api`.

Flue remains only as an optional starter facade for process-oriented
experiments and future sandbox/session evaluation. The app no longer mounts
Flue's native API at the product root. The facade routes lazy-load Flue only
when they are called:

```bash
curl "$HARNESS_AI_URL/processes/default/runs" \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Summarize what this process should do."}'
```

The process start route invokes the `process` Flue agent with `X-Webhook: true`,
so it returns `202` immediately:

```json
{
  "status": "accepted",
  "runId": "run_..."
}
```

The returned `runId` is a Flue runtime id. It is not the durable product run id
that product APIs expose. Inspect the starter run only through the facade
routes:

```bash
curl "$HARNESS_AI_URL/processes/runs/<runId>"
curl "$HARNESS_AI_URL/processes/runs/<runId>/events"
curl "$HARNESS_AI_URL/processes/runs/<runId>/stream"
```

## Internal Dispatch

The main API dispatches durable runs to this service with:

```text
POST /internal/agent-runs/:agentRunId/execute
Authorization: Bearer $AGENT_RUNTIME_SERVICE_TOKEN
```

The body includes the durable `agentRunId`, organization id, optional workspace
id, model profile, allowed tool ids, permission snapshot, and request/correlation
ids. This endpoint acknowledges with `202` after the request is authenticated
and accepted; execution continues in the `apps/ai` process as background work.

The executor loads the run through `packages/agents`, builds an
`@repo/agents/sdk` WorkflowAgent runtime context, adapts the run's allowed
`@repo/agent-runtime-tools` definitions into AI SDK tools, and records model
steps plus tool invocations through the durable agent ledger. Before each
WorkflowAgent model step, it creates a pending `ai_generations` row through
`packages/ai` and links that generation id onto the model step and any tool
invocations produced by the step. Successful model steps complete the
generation; runtime errors fail any pending generation before the durable run is
marked failed.

When an AI SDK tool requires approval, the adapter records a waiting tool
invocation and approval request, moves the durable run to
`waiting_for_approval`, and the background executor polls the durable ledger.
Resolving the approval through the main API resumes the same in-process AI SDK
loop with a `tool-approval-response`; canceling the run through the main API
stops the wait and leaves the run `canceled`. Successful execution completes
the run, while runtime failures mark it failed. Product clients should read
progress through the main API run, event, step, tool invocation, and artifact
endpoints rather than Flue-native process events.

The default executor registers the shared product tool set from
`@repo/agent-runtime-tools`. Concrete tools still live in their owning packages;
this app only consumes the composed definitions and registry.

`AGENT_RUNTIME_SERVICE_TOKEN` must match the token configured in `apps/api`.
Local harness setup derives a per-worktree token. The runtime also requires the
same harness `DATABASE_URL` so it can update the durable agent ledger.

## Commands

```bash
pnpm --filter ai dev
pnpm --filter ai build
pnpm --filter ai start
pnpm --filter ai start:local
pnpm --filter ai typecheck
```

Local development uses harness-derived `HARNESS_AI_URL`, `HARNESS_AI_PORT`, and
`DATABASE_URL` after `pnpm runtime:setup`. `pnpm --filter ai start` is the
deploy-style process entrypoint and reads `PORT`; `pnpm --filter ai start:local`
is the harness-backed local production runner.

Set `FLUE_DEFAULT_MODEL` to choose the model used by the starter Flue process
agent. Provider credentials, such as `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`,
belong in the app runtime environment.

Set `AI_MODE=live` plus `AI_GATEWAY_DEFAULT_MODEL` or
`AI_GATEWAY_MODEL_PROFILES` for the integrated agent-run executor. The executor
uses the `packages/ai` model policy to select the concrete AI Gateway model and
fails the durable run loudly when live model configuration is missing.
