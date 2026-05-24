# Examples Package Rules

`packages/examples` owns reusable local/development example scenario contracts for
`@repo/examples`.

Package status: `incubating`.

## Read First

- `README.md` in this package.
- `docs/harness/examples.md`.
- `docs/harness/testing.md`.
- `docs/harness/artifact-workflow-kernel.md` before adding artifact workflow
  example scenarios.
- `docs/harness/architecture.md` before changing package boundaries.

## Do

- Keep this package focused on example scenario composition and manifest output.
- Keep examples importable. Do not add package-local operator commands or
  manifest file writers without a new architecture decision.
- Keep the scenario catalog honest. Do not add a name to
  `exampleScenarioNames` or `exampleScenarioDefinitions` until the scenario has
  a real implementation and tests.
- Import only public package surfaces, such as `@repo/documents/testing`.
- Use package-local typed errors for expected failures.
- Keep example scenarios deterministic and local/development oriented.
- Return a manifest that identifies created resources and cleanup hints.

## Do Not

- Do not add broad harness or CLI commands in this package.
- Do not deep import another package's private `src/*` implementation files.
- Do not create empty `src/scenarios/`, `src/testing/`, `src/audit/`, or
  `src/queues/` folders.
- Do not bypass audited lifecycle services for product-visible state unless the
  README documents why the demo setup is intentionally direct.
- Do not silently target production resources.
