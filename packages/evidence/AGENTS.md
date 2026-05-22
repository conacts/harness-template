# Evidence Package Rules

`packages/evidence` owns durable claim, citation, support-status, and source-link
behavior for `@repo/evidence`.

## Do

- Read `docs/harness/architecture.md` before changing package boundaries.
- Read `docs/harness/evidence.md` before changing evidence behavior.
- Use Effect for non-trivial service behavior, dependency access, IO, and typed
  failures.
- Use `Schema.TaggedErrorClass` for package-owned expected failures.
- Keep evidence behavior in this package; routes and framework adapters belong
  in apps or `packages/api`.
- Keep reusable test builders and factories under `src/testing/`.
- Keep package-local audit actions and recorders under `src/audit/`.
- Add `src/queues/` only when this package publishes or handles queue events.
  Keep queue publishers and handlers there.
- Validate organization consistency before linking evidence to documents,
  chunks, source spans, AI generations, or product resources.

## Do Not

- Do not read raw environment variables outside package-owned `env.ts` files.
- Do not import framework route, CLI, or app runtime code into this package.
- Do not make required audit or queue behavior best-effort unless a repo doc
  explicitly changes the package contract.
- Do not put product-specific questionnaire, proposal, answer, export, or eval
  semantics in this package.
