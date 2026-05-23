# Exports Package Rules

`packages/exports` owns reusable export artifact lifecycle behavior for
`@repo/exports`.

Package status: `durable-primitive` (Durable Primitive).

## Read First

- `README.md` in this package.
- `docs/harness/artifact-workflow-kernel.md`.
- `docs/harness/storage.md` before linking export artifacts to bytes.
- `docs/harness/audit.md` and
  `docs/harness/transactional-lifecycle-process.md` before adding required
  audit writes or transaction runners.
- `docs/harness/architecture.md` before changing package boundaries.

## Do

- Keep the package generic: export lifecycle, artifact metadata, storage
  linkage, renderer boundary, and auditability.
- Use JSON and Markdown as the only first formats.
- Keep renderers pure: no DB, storage, API, provider, queue, workflow, or AI
  calls inside renderer functions.
- Keep storage byte writes outside database transactions.
- Keep required audit writes fail-loud and transactional with the matching
  export row transition once audit integration lands.
- Keep product-specific packet, questionnaire, compliance, and close-report
  semantics in product packages.
- Use Effect for service behavior, dependency access, IO, and typed failures.
- Use `Schema.TaggedErrorClass` for package-owned expected failures.
- Keep reusable test builders and factories under `src/testing/`.

## Do Not

- Do not add PDF, DOCX, XLSX, CSV, HTML, signed URLs, sharing, or download
  behavior in the first pass.
- Do not import framework route, CLI, or app runtime code into this package.
- Do not parse documents, score evidence, or execute AI prompts here.
- Do not read raw environment variables outside package-owned `env.ts` files.
- Do not put transaction runner code in repository modules.
- Do not hold a database transaction open while rendering, uploading storage
  bytes, calling providers, publishing queues, starting workflows, sending
  email, or invoking AI.
