# Agents Package Rules

`packages/agents` owns durable delegated-work behavior for `@repo/agents`.

## Do

- Read `docs/ai/agents.md` and `docs/ai/package-boundaries.md` before changing
  this package.
- Read `docs/harness/architecture.md` before changing package boundaries.
- Treat `.repos/pi` as a reference for harness/session ideas, not as a package
  dependency.
- Align runtime adapter vocabulary with the Vercel AI SDK when adding agent loop
  behavior.
- Keep runtime adapters under `src/sdk/`. The core service and repository
  should stay a durable ledger and policy boundary, not an AI SDK façade.
- Import runtime adapters through `@repo/agents/sdk`. Do not re-export SDK
  runtime code from the package root; app and workflow hosts import the root
  ledger package and must not accidentally load provider/runtime adapters.
- Keep organization scope explicit on every durable run-owned record.
- Snapshot permissions, allowed tool ids, approval policy, and budget state on
  every run.
- Keep product tools co-located with their owning package and registered through
  `@repo/tools`.
- Use Effect for non-trivial service behavior, dependency access, IO, and typed
  failures.
- Use `Schema.TaggedErrorClass` for package-owned expected failures.
- Keep package-owned behavior in this package; routes and framework adapters
  belong in apps or `packages/api`.
- Keep reusable test builders and factories under `src/testing/`.
- Add `src/audit/` only when this package emits audit events. Keep audit
  actions and recorders there.
- Add `src/queues/` only when this package publishes or handles queue events.
  Keep queue publishers and handlers there.

## Do Not

- Do not read raw environment variables outside package-owned `env.ts` files.
- Do not import framework route, CLI, or app runtime code into this package.
- Do not store durable chat messages here; use `@repo/chat`.
- Do not execute models directly here when the behavior belongs in `@repo/ai`.
- Do not call arbitrary product services from agent runs without a registered
  `@repo/tools` descriptor.
- Do not add AI SDK imports to service or repository files. Keep AI SDK types and
  runtime mechanics in `src/sdk/`.
- Do not make agent permissions implicit or derived only from current user
  state.
- Do not make required audit or queue behavior best-effort unless a repo doc
  explicitly changes the package contract.
