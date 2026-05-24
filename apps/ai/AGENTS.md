# AI App Rules

`apps/ai` is a dedicated runtime shell for long-running AI and agent processes.
The durable `agent_run` ledger belongs to `packages/agents`; this app executes
existing runs and reports progress back. The canonical loop is
`@repo/agents/sdk`. Flue is an optional starter executor; leave room for Codex,
sandbox workers, and other runtime adapters.

## Do

- Keep Flue agents, roles, and app composition in `.flue/` while Flue remains a
  starter executor.
- Use existing `agentRunId` values as the durable product id once internal
  dispatch is wired. Runtime ids from Flue or sandbox providers are metadata.
- Keep durable product state outside runtime sandboxes. Persist application
  records through packages, workflows, queues, storage, or the main API.
- Route agent-visible model/tool loops through `@repo/agents/sdk` and registered
  `@repo/tools` descriptors when a process graduates beyond the starter facade.
- Keep provider credentials in app environment variables and pass them through
  Flue's trusted `env` object. Do not write secrets into prompts, files, or
  agent payloads.

## Do Not

- Do not put main Hono API domain logic here; that belongs in `packages/api`.
- Do not make the agent filesystem the source of truth for product state.
- Do not make Flue run ids, Codex session ids, or sandbox ids the public product
  run contract.
- Do not expose broad host filesystem or shell access without documenting the
  isolation boundary.
