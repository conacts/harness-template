# Chat Package Rules

`packages/chat` owns durable AI chat primitives and the repo-local
wrapper around Vercel Chat SDK runtime behavior.

## Do

- Read `docs/harness/architecture.md` before changing package boundaries.
- Use Effect for non-trivial service behavior, dependency access, IO, and typed
  failures.
- Use `Schema.TaggedErrorClass` for package-owned expected failures.
- Keep package-owned behavior in this package; routes and framework adapters
  belong in apps or `packages/api`.
- Keep reusable test builders and factories under `src/testing/`.
- Keep Chat SDK construction helpers under `src/sdk/`.
- Keep Chat SDK and AI SDK runtime imports isolated here even though Chat SDK
  4.34 now shares the repository's AI SDK v7 version. Durable ledger code
  should use repo-owned message schemas, not raw `ai` or `@ai-sdk/*` imports.
- Keep platform adapters lazy and explicit. Do not import Slack, Teams,
  Discord, GitHub, Linear, or other platform adapter packages until this
  package or an app owns the corresponding webhook surface.
- Use the memory Chat SDK state adapter only for tests and local development
  shell behavior.
- Add `src/audit/` only when this package emits audit events. Keep audit
  actions and recorders there.
- Add `src/queues/` only when this package publishes or handles queue events.
  Keep queue publishers and handlers there.

## Do Not

- Do not read raw environment variables outside package-owned `env.ts` files.
- Do not import framework route, CLI, or app runtime code into this package.
- Do not store platform credentials or read raw provider env variables in this
  package shell.
- Do not use Chat SDK state as the app's durable transcript ledger. The
  database-backed chat ledger lives in this package as a separate
  service/repository surface.
- Do not import raw `ai` or `@ai-sdk/*` modules outside `src/sdk/`. Agent
  runtime adapters translate transcripts into AI SDK v7 model messages.
- Do not make required audit or queue behavior best-effort unless a repo doc
  explicitly changes the package contract.
