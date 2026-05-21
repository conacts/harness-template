# AI Package Rules

`packages/ai` owns the sanctioned server-side AI operation layer for the
harness template.

## Do

- Read `docs/harness/ai.md` before changing AI operation, provider, recording,
  prompt, or model profile behavior.
- Read `docs/harness/architecture.md` before changing package boundaries.
- Use Effect for non-trivial service behavior, dependency access, IO, and typed
  failures.
- Use `Schema.TaggedErrorClass` for package-owned expected failures.
- Keep product prompts in product packages. This package owns execution,
  recording, validation, provider boundaries, and fake/recorded/live modes.
- Route server-side model calls through this package instead of importing AI SDK
  provider clients in downstream packages.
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
- Do not add live provider calls that skip durable operation recording.
- Do not make required audit or queue behavior best-effort unless a repo doc
  explicitly changes the package contract.
