# Documents Package Rules

`packages/documents` owns durable document, version, parse-run, chunk, and
source-span behavior.

## Do

- Read `docs/harness/documents.md` before changing document behavior.
- Keep documents organization-scoped.
- Treat document versions and chunks as append-oriented history.
- Keep raw source content out of document rows; use checksums and storage
  references for source identity.
- Keep document-owned Drizzle queries in this package.
- Keep document audit event construction inside `src/audit/`.
- Use Effect for service behavior, repository operations, and typed failures.
- Keep audit emission fail-loud for document lifecycle transitions.
- Keep parser implementations behind a package-owned boundary.
- Mark parse runs failed when parser execution fails after the run starts.
- Keep AI-backed parsing generic and fake-first. Use `@repo/ai` through
  `AiService`; do not import provider SDKs or add product prompts here.
- Use the deterministic fake parser for tests that need parser output without
  testing parser rules.
- Use package-local builders, factories, and memory repositories for tests.

## Do Not

- Do not store large raw document files directly in document tables.
- Do not import Blob provider SDKs directly here; use `packages/storage` when
  bytes need provider-backed storage.
- Do not add HTTP routes here; route adapters belong in `packages/api`.
- Do not add product-specific questionnaire, proposal, evidence, or finance
  semantics here.
- Do not let parser implementations write directly to the database.
