# Examples Package Rules

`packages/examples` owns reusable local/development example contracts for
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

- Keep this package focused on example composition and resolved-example output.
- Keep examples importable. Do not add package-local operator commands or
  resolved-example file writers without a new architecture decision.
- Keep the scenario catalog honest. Do not add a name to
  `exampleNames` or `exampleDefinitions` until the scenario has
  a real implementation and tests.
- Import only public package surfaces, such as `@repo/documents/testing`.
- Use package-local typed errors for expected failures.
- Keep example scenarios deterministic and local/development oriented.
- Return a `ResolvedExample` that identifies created resources through
  `graph` and keeps cleanup hints under `metadata.cleanupHints`.
- Keep selectable examples complete by construction. Scenario options may add
  flavors or tune scale, but they must still return a coherent complete graph.
- Let future seed or materializer commands consume examples. Do not put operator
  command behavior in this package.
- Keep any DB materialization helpers under scenario-local `testing/` folders.
  They exist only to prove example graphs can be created through real package
  services, not as reusable seed commands.
- Require a validated local/development materializer target before any
  scenario-local testing helper writes durable state.

## Do Not

- Do not add broad harness or CLI commands in this package.
- Do not write files, durable receipts, or materialized state from this package.
- Do not seed databases directly from package runtime exports.
- Do not execute cleanup from this package. Cleanup hints are metadata for a
  future consumer.
- Do not deep import another package's private `src/*` implementation files.
- Do not create empty `src/scenarios/`, `src/testing/`, `src/audit/`, or
  `src/queues/` folders.
- Do not bypass audited lifecycle services for product-visible state unless the
  README documents why the example setup is intentionally direct.
- Do not silently target production resources.
- Do not let a write-capable materializer accept only a raw DB client as its
  safety boundary.
