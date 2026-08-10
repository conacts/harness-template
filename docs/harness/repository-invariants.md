# Repository Invariant Report

This document explains the repository classification, advisory report, and
selected mechanical enforcement introduced by HAR-40 and HAR-52.

## Operator Command

Run:

```bash
pnpm invariants:report
```

The command prints JSON. Use the silent pnpm form when another tool needs to
parse stdout directly:

```bash
pnpm --silent invariants:report
```

Output is compact by default. Pass `-- --pretty` for indented JSON. Each surface
includes the total `evidenceCount` and at most five deterministic evidence paths
so the agent-facing report remains bounded as packages deepen.

Use the focused enforcement command when checking whether selected mechanical
drift is allowed:

```bash
pnpm invariants:check
```

`pnpm architecture:check` runs that focused check after the existing package
boundary checks, so it is also part of `pnpm ci:pr`. Invalid classification
JSON, unreadable workspace manifests, report execution failures, and selected
hard findings return a non-zero exit code. Advisory findings are printed in a
separate section without failing the command.

Use the strict handoff gate before completing an architecture/distribution
phase or publishing registry fixtures:

```bash
pnpm invariants:check:strict
```

Strict mode fails on both selected hard findings and advisories. It is not part
of the normal PR gate because new dependency-direction findings should first be
reported and reviewed rather than becoming accidental policy.

## Source Of Truth

[`repository.classification.json`](../../repository.classification.json) is the
machine-readable declaration for current `apps/*` and `packages/*` workspaces.
Every workspace must be classified or explicitly excluded.

Classification contains only intent that cannot be derived reliably:

- implementation kind;
- distribution role;
- core, optional, or reference-only installation status;
- maturity;
- registry eligibility and prospective item name;
- required and intentionally absent surfaces;
- runtime and provider constraints;
- public entrypoint roles and explicitly denied provider/runtime dependencies
  for architecture-sensitive packages;
- explicit exceptions with reasons.

Implementation kind and distribution role are separate. For example, a
`durable-primitive` implementation may still be an optional `capability`; it is
not automatically part of the kernel or ready for registry publication.

Do not copy workspace dependency lists or detected surface files into the
classification. The report derives them from package manifests and source.

For a workspace with `publicEntrypoints`, every package export key must appear
exactly once in `runtimeFree`, `runtimeAdapters`, or `framework`. Node's root
export sugar is classified as `.`, and a valid wildcard export key such as
`./components/*` is classified using that same wildcard key.
`providerDependencies` names non-derivable optional provider or cross-owner
runtime edges that a runtime-free graph must not resolve. A temporary
`publicEntrypoints.exceptions` record names the entrypoint, normalized local
dependency or package specifier, linked `HAR-*` issue, and reason. The reserved
`runtime-graph` dependency is an entrypoint-scoped exception only for a
pre-existing transitive adapter/framework graph overlap owned by its linked
issue; it does not exempt graph targets also owned by another workspace. The
reserved `runtime-graph-overlap` dependency can accompany it when that linked
issue explicitly owns the cross-workspace overlap. Neither exception exempts
provider, local-boundary, or exact target checks. The architecture success
record includes those exceptions as machine-readable debt; they are not silent
allowlists.

## Derived Shape

For each workspace, the report derives runtime workspace dependencies and these
surface categories where practical:

| Surface | Primary evidence |
| --- | --- |
| `actions` | Owning `src/actions.ts`. |
| `access` | Owning access package or non-test `access.ts`. |
| `audit` | Owning audit package or package-local `src/audit/`. |
| `transaction` | `src/service/transactions/` or DB transaction modules. |
| `repository` | Non-test repository files or directories. |
| `service` | Non-test service files or directories. |
| `api` | API owner or package references under `packages/api`. |
| `cli` | CLI owner, package imports, or matching command modules. |
| `journey` | Journeys owner, package imports, or matching journey modules. |
| `queue` | Queues owner or package-local `src/queues/`. |
| `workflow` | Workflows owner or package references under `packages/workflows`. |
| `tool` | Tools owner or package-local `src/tools/`. |
| `env` | Non-test `env.ts`. |

Source derivation is intentionally conservative. It proves repository shape,
not that every detected route, command, or journey exercises every action.
Action closure remains owned by `pnpm actions:check`.

## Surface Statuses

Each surface receives one status:

- `present`: source evidence exists;
- `missing`: classification requires the surface but no evidence exists;
- `valid-absence`: classification explicitly says the surface should not exist
  and no evidence exists;
- `unexpected-present`: source evidence contradicts an intentional absence;
- `not-declared`: no expectation was declared and no evidence exists.

This distinction prevents thin provider, configuration, example, and transport
workspaces from looking incomplete merely because a durable-package surface is
not appropriate for them.

Intentional CLI absence is also consumed by action reporting. A classified
workspace that declares `cli` absent must carry an `allow-cli-absence`
exception with the reason. `pnpm invariants:report` exposes the classification,
reason, and `valid-absence` status; `pnpm actions:check` derives the package
owner and rejects a registered command or public action CLI surface that
contradicts the declaration. `packages/payments` is the first checked example:
it remains an optional API-first capability rather than a kernel CLI contract.

## Enforcement Policy

HAR-52 promotes only explicit contract contradictions to hard failures:

- duplicate, unclassified, or orphaned workspace declarations;
- a surface declared both required and intentionally absent;
- missing required surfaces, including declared transaction rails;
- present surfaces declared intentionally absent;
- lifecycle transaction folders whose package README lost its transaction
  matrix;
- registry eligibility/name inconsistencies;
- workspace dependencies without a classified report entry.

The following remain advisory-only:

- kernel packages that depend on optional or reference-only workspaces;
- full-reference dependencies on starter/example workspaces without an
  explicit classification exception;
- any future report code not deliberately added to the hard-failure policy.

These dependency-direction findings can reveal real problems, but resolving
them may require decoupling, reclassification, a documented mount exception, or
accepting the reference composition. That remains architecture review work.

The current distribution baseline, established by the Phase 3 completion gate,
classifies all 40 current workspaces with no findings. The initial
kernel-to-optional advisory was resolved by moving the local-versus-Vercel
harness env decision into `@repo/harness`, removing its runtime dependency on
optional `@repo/deployment`.

## Registry Interpretation

`registry.eligible` means a workspace is a candidate for source distribution.
It does not publish an item by itself and does not promise that dependency
closure, installation fixtures, upgrades, or uninstall behavior are complete.
The first shadcn-compatible installation proof covers one kernel package, one
capability, one provider adapter, and their composed pack. Each additional item
still needs its own dependency closure and disposable installation proof before
publication.

Classification does not currently encode pack membership or a generic package
variant field. Pack composition belongs in explicit registry dependencies, and
source-derived facts stay derived. Add classification metadata only when a
selected distribution variant represents non-derivable intent that an
invariant must compare mechanically.

## Adding Or Removing A Workspace

When adding a workspace:

1. add its `repository.classification.json` entry in the same change;
2. declare non-derivable intent only;
3. run `pnpm invariants:report` and inspect warnings and surface statuses;
4. run `pnpm architecture:check`, `pnpm workspace:check`, `pnpm docs:check`, and
   the normal package tests.

If the workspace participates in the public-entrypoint contract, classify all
generated exports in step 1 and keep provider/runtime composition behind an
explicit adapter or framework role.

When removing a workspace, remove its classification entry. An orphaned entry
is a hard architecture failure.

Generator output does not yet edit the root classification file. A generated
workspace therefore fails `pnpm architecture:check` until the owning change
makes the distribution decision explicitly. Future generator work may make the
root edit mechanical once the distribution policy can be supplied safely.
