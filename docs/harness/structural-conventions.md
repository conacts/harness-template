# Structural Conventions

This document owns the narrow Konsistent adoption started by HAR-259. The tool
is for mechanical file and TypeScript structure that can replace simpler
repository-owned scans. It does not replace TypeScript, Oxlint, package export
checks, database constraints, executable consumers, or semantic architecture
tests.

## Operator Commands

Run the machine-readable repository audit with:

```bash
pnpm konsistent:audit
```

Validate the configuration schema without scanning the repository with:

```bash
pnpm konsistent:validate
```

Both commands disable Konsistent's interactive update check. The dependency is
exact-pinned because structural enforcement must not change between installs.
The audit emits JSON and returns non-zero when an error-severity convention is
violated.

`pnpm architecture:check` runs the audit after the repository-specific
architecture and invariant checks. This is a narrow adoption, not permission to
move semantic policy into `konsistent.json`.

## Pilot Evidence

The HAR-259 exploration measured complete cohorts on `origin/main` before
writing the tracked configuration:

| Candidate | Cohort | Conforms | Violates | Decision |
| --- | ---: | ---: | ---: | --- |
| Package `src/actions.ts` imports `defineAction` and `ActionDefinition` from `@repo/actions` | 10 | 10 | 0 | Enforce. This is one unambiguous package boundary. |
| `src/service/transactions/` contains the database, direct, factory, index, and type rails | 9 | 9 | 0 | Enforce only after the directory exists. Do not generate empty transaction folders. |
| Transaction `database.ts` imports `runDatabaseTransactionEffect` from `@repo/db/transaction` | 9 | 9 | 0 | Enforce. The package still owns when a transaction is appropriate. |
| Transaction `index.ts` is a pure barrel | 9 | 9 | 0 | Enforce. Implementation stays in the owned modules. |
| Transaction code lives under `service/transactions/`, never `repository/transactions/` | All package source | 0 misplaced files | 0 | Enforce. This replaces the equivalent recursive scan in `check-architecture-contract.mjs`. |
| A package with root `src/repository.ts` also has `repository.int.test.ts` | 10 | 9 | 1 (`@repo/ai`) | Do not enforce. Generated memory repositories intentionally begin without DB integration tests, and the path alone cannot distinguish that semantic cohort. |
| Package root `src/index.ts` is a pure barrel | 32 | 23 | 9 | Do not enforce globally. Generated packages intentionally declare package status at the entrypoint, and several configuration/provider packages intentionally implement there. |

The non-adopted rules are findings, not exception lists. Do not enumerate the
current outliers in `konsistent.json` merely to make a broad convention pass.
Introduce a narrower rule only when source structure itself identifies the
semantic cohort without duplicating `repository.classification.json` or another
catalog.

## Verification Proof

`scripts/konsistent-pilot.unit.test.mjs` runs the installed CLI against two
disposable fixtures:

- a conforming package must return status zero with an empty JSON diagnostic
  list; and
- a drifted package must return status one with stable convention identifiers
  for action imports, transaction shape, the database transaction primitive,
  and a misplaced repository transaction file.

The misplaced-file fixture is the parity proof for removing the former custom
recursive scanner. The remaining architecture checker still owns audit-write
semantics, capability behavior, app/package direction, and runtime-free public
entrypoint graphs.

On the initial five-rule configuration, ten direct CLI runs on Node 24.15.0
measured 216-231 ms, with a 224 ms median. Treat that as a local baseline, not a
performance guarantee. Measure again before moving a large checker family into
the configuration.

## Fit And Limits

Good Konsistent rules have all of these properties:

- the cohort is selected by its path or by the presence of an owned file;
- the invariant concerns required files, static imports or exports,
  declarations, or barrel purity;
- no compiler, standard linter, package manager, schema, or executable outcome
  already proves it more reliably;
- seeded positive and negative fixtures demonstrate the diagnostic; and
- replacing the old proof removes at least as much custom policy as the rule
  adds over the migration series.

Keep a rule out of Konsistent when it needs data flow, transitive module graph
resolution, dynamic import or CommonJS analysis, Markdown or manifest parsing,
runtime behavior, authorization, tenant scope, audit semantics, transaction
atomicity, provider behavior, or another semantic decision.

Version `1.0.0-beta.5` also has a path-matching limitation relevant to this
repository: a pattern with a named placeholder and a variable-depth `**`
segment does not preserve the variable segment count during placeholder
extraction. The misplaced-transaction rule therefore uses an unnamed `*` for
the package segment. Keep the fixture until the dependency is upgraded and the
upstream behavior is revalidated.

## Promotion And Removal

For each additional checker migration:

1. record the complete cohort and counterexamples;
2. prove the Konsistent rule with a seeded failure;
3. remove the equivalent custom scanner in the same change;
4. run `pnpm konsistent:validate`, `pnpm konsistent:audit`, and the owning
   architecture tests; and
5. compare gate runtime and maintained lines before calling the migration a
   simplification.

Remove Konsistent if the next migrations require mirrored catalogs, broad
exception lists, or repository-specific wrappers. A standard policy engine is
useful here only while it lets the repository delete custom policy machinery.
