# Tools Package Rules

`packages/tools` owns reusable tool primitives for `@repo/tools`.

## Do

- Read `docs/harness/architecture.md` before changing package boundaries.
- Read `docs/ai/package-boundaries.md` before changing how agents or chat use
  tools.
- Use Effect for non-trivial service behavior, dependency access, IO, and typed
  failures.
- Use `Schema.TaggedErrorClass` for package-owned expected failures.
- Keep this package primitive-only: definitions, descriptors, validation,
  registry behavior, AI SDK adapters, AI SDK tool metadata, and typed tool
  errors.
- Keep concrete product tools co-located with the package that owns the
  product behavior.
- Keep reusable test builders and factories under `src/testing/`.
- Keep tool execution history outside this package. Agent tool invocation
  ledgers belong in `packages/agents`; product lifecycle audit belongs in the
  product package.

## Do Not

- Do not read raw environment variables outside package-owned `env.ts` files.
- Do not import framework route, CLI, or app runtime code into this package.
- Do not place product tools such as invoice sending, document parsing, or
  questionnaire answering in this package.
- Do not make dynamic tool execution call arbitrary package services without a
  durable tool id, input schema, output schema, permission metadata, and typed
  failure boundary.
- Do not add `src/audit/` or `src/queues/` unless a repo doc explicitly changes
  this package from a primitive into an owner of durable behavior.
- Do not make required audit or queue behavior best-effort unless a repo doc
  explicitly changes the package contract.
