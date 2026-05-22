# Evidence Package Rules

`packages/evidence` owns reusable package behavior for `@repo/evidence`.

## Do

- Read `docs/harness/architecture.md` before changing package boundaries.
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
- Do not make required audit or queue behavior best-effort unless a repo doc
  explicitly changes the package contract.
