# Demo Data Package Rules

`packages/demo-data` owns reusable local/development demo scenario contracts for
`@repo/demo-data`.

Package status: `incubating`.

## Read First

- `README.md` in this package.
- `docs/harness/demo-data.md`.
- `docs/harness/testing.md`.
- `docs/harness/artifact-workflow-kernel.md` before adding artifact workflow
  demo scenarios.
- `docs/harness/architecture.md` before changing package boundaries.

## Do

- Keep this package focused on demo scenario composition and manifest output.
- Keep `@repo/demo-data/seed` and `src/seed-cli.ts` as the package-owned local
  seed adapter for `packages/harness` delegation only. The harness remains the
  user-facing command surface.
- Import only public package surfaces, such as `@repo/documents/testing`.
- Use package-local typed errors for expected failures.
- Keep demo scenarios deterministic and local/development oriented.
- Return a manifest that identifies created resources and cleanup hints.

## Do Not

- Do not add broad harness or CLI commands in this package.
- Do not deep import another package's private `src/*` implementation files.
- Do not create empty `src/scenarios/`, `src/testing/`, `src/audit/`, or
  `src/queues/` folders.
- Do not bypass audited lifecycle services for product-visible state unless the
  README documents why the demo setup is intentionally direct.
- Do not silently target production resources.
