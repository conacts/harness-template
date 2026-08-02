# Development Velocity

This contract describes how multiple developers and agents can safely land
several pull requests per day. The goal is short feedback and low coordination
cost without weakening package ownership, worktree isolation, targeted
verification, or exact-head signoff.

Live work order, ownership, and blockers belong in Linear. This document owns
the durable workflow and the measurements used to improve it; it must not
become a copied ticket queue.

## Baseline

The July 2026 probing session established this comparison baseline:

| Signal | Observed baseline |
| --- | ---: |
| Merged pull requests over 7 days | 55, or 7.86 per day |
| Median pull-request cycle time | 1.05 hours |
| 90th-percentile pull-request cycle time | 14.9 hours |
| Pull requests merged within 24 hours | 98% |
| Median pull-request scope | 396 changed lines across 11 files |
| New worktree checkout | 383 ms |
| Worktree setup | 34 seconds |
| Warm `pnpm ci:pr` | 171 seconds |
| `pnpm generators:check` within that gate | about 135 seconds |

These are directional measurements from one repository state and machine, not
per-developer performance targets. They show that the repository already ships
quickly. The largest opportunity is reducing long-tail feedback and conflicts,
especially when a deterministic proof dominates the full gate.

Measure the same operations with the same warm or cold conditions before
claiming an improvement. Do not make a check faster by dropping proof, hiding
failures, sharing mutable resources, or moving required work outside the
exact-head gate.

The rendered-workspace generator process proof remains part of every
`generators:check`, `ci:pr`, and exact-head signoff. It is isolated as a cached
root Turbo task whose default inputs conservatively cover the complete
unignored repository and whose outputs are empty. A cold or invalidated hash
executes the full proof; an identical warm hash may reuse it. Local signoff
timings and the separate machine-readable generator-proof outcome under
`.harness/logs/` let `pnpm repo:health` distinguish an executed proof from a
Turbo cache hit. An implausibly fast executed proof remains visible instead of
being mistaken for verified cache reuse.

## Two Verification Loops

Use a fast affected loop while editing and the complete exact-head loop when
handing off.

Choose the pull request's real parent ref, then inspect the change:

```bash
pnpm --silent change:plan --base origin/main
pnpm change:check --base origin/main
```

For a stacked pull request, replace `origin/main` with the immediate parent
branch:

```bash
pnpm --silent change:plan --base origin/codex/parent-branch
pnpm change:check --base origin/codex/parent-branch
```

`change:plan` emits a deterministic, secret-free JSON plan derived from the
merge base, changed paths, directly changed workspaces, Turbo's affected graph,
and repository risk surfaces. Keep `--silent` in machine-readable invocations;
pnpm otherwise prints its lifecycle banner before the JSON document. Read the
plan before selecting focused checks. Both commands require the selected
`--head` to resolve to the checked-out `HEAD`; switch to another branch before
planning or checking it so Turbo never selects one ref while executing another
worktree's code.

`change:check` runs the affected typecheck and unit-test loop. Both commands are
development aids: they do not replace the verification layers named by the
Linear issue and do not replace `ci:pr`.

The planner classifies paths, not source contents. It therefore recommends
`pnpm lint` for every JavaScript or TypeScript edit so a newly introduced raw
`process.env` read cannot bypass the environment-access guardrail. It likewise
recommends `pnpm architecture:check` for package source, generator templates,
transaction layouts, and package-local `src/audit/` or `src/queues/` capability
folders. These conservative recommendations keep content-sensitive mechanical
rules visible without putting source-code parsing inside the planner.

Use `pnpm lint` for the fast standard-rule loop and `pnpm lint:type-aware` when
deeper promise and type-driven diagnostics are useful during development.
`pnpm lint:all` runs both warning ratchets in `ci:pr`, `verify`, and exact-head
signoff. The duplicated standard-rule pass is intentional: it independently
prevents the standard warning budget from growing while the larger combined
type-aware budget is reduced. Keep `--type-check` separate until the repository
deliberately changes its TypeScript compiler ownership.

Action verification is similarly catalog-aware. Capability manifests,
journeys, API and generated OpenAPI surfaces, product CLI sources, action
surface catalogs, product tool descriptors, and the repository action coverage
catalog inputs recommend `pnpm actions:check`. This keeps the focused loop's
reverse API and CLI coverage aligned with the sources consumed by the checker.

Documentation-only changes skip the affected package check and broad
behavior-prefix checks. They retain only documentation-safe owning risk checks;
for example, Markdown inside a capability folder still recommends architecture
validation and a changeset still recommends registry validation. Top-level
app/package manifests also recommend `pnpm docs:check`, and package-producing
generator templates recommend `pnpm workspace:check`. That workspace check also
enforces Sherif manifest consistency and rejects a lockfile that
`pnpm dedupe --check` can still simplify. Changes under the
`actions`, `logger`, or `queues` registry pilots preserve the required
`pnpm registry:sync` → `pnpm registry:validate` → `pnpm registry:check` →
`pnpm invariants:check:strict` sequence because those source-derived
inventories include package documentation. Distribution records, registry
fixtures, package-local registry manifests, and changesets also retain the
strict invariant handoff proof. The root license and security policy, root and
top-level workspace manifests, distribution record, and source provenance
records additionally recommend `pnpm registry:validate` because the
distribution policy report reads those files directly. Strict mode remains
explicit because the normal PR gate intentionally does not fail on advisory
dependency-direction findings.

The working-tree overlay preserves both the source and destination of detected
renames. The planner compares workspace manifests from the merge base, the
committed head, and the current graph. When a dirty path has no current
workspace owner, a changed workspace no longer exists, or its package name
changed in place, the supplemental explicit-filter pass conservatively selects
every remaining workspace. This prevents uncommitted or clean committed
workspace deletion and identity changes from producing a false green check.

Add the smallest risk-specific proof needed by the change. Database,
transaction, auth, provider, API, journey, browser, deployment, distribution,
and security behavior still needs its owning integration or e2e check even when
the affected loop passes.

The durable handoff order remains:

```text
focused checks -> commit -> push -> pnpm signoff:ci -> ready handoff
```

`pnpm signoff:ci` runs the repository-owned full gate and publishes
`signoff/ci` for the exact pushed commit. A later commit, parent update, merge,
or conflict resolution creates a new head and requires a new signoff. See
[`signoff.md`](./signoff.md) and
[`durable-handoffs.md`](../automation/durable-handoffs.md).

## Pull Request Shape

Prefer one coherent outcome per pull request. A useful slice has one owner,
one reason to change, and one verification story. Line and file counts are
diagnostic rather than hard limits: a generated artifact may be large but
coherent, while a small edit spanning unrelated ownership boundaries may be
difficult to review and merge.

Split work when the pieces can be validated and merged independently,
especially when one piece changes a high-conflict root or generated file. Do
not split a required schema migration from the code that makes it safe, an
audited transition from its audit proof, or a public contract from the
generated artifact needed to validate it.

Keep exploratory cleanup out of a feature pull request. When an investigation
finds a broader architectural improvement, record the durable problem and
acceptance boundary in Linear instead of enlarging the current change.

## Stacked Pull Requests

Stack only when a child genuinely needs an unmerged parent. Set the child's
GitHub base to its immediate parent branch so the review shows only the child's
delta. Record that dependency in the pull request and Linear rather than asking
reviewers to infer it from commit history.

Before editing and before every push:

1. fetch remote refs and inspect the parent and owned branch;
2. stop if the remote child head advanced unexpectedly;
3. update the child when its parent changes, then rerun the change plan and
   focused checks; and
4. push without force and verify the remote SHA before exact-head signoff.

After the parent merges, retarget the child to the parent's destination branch,
incorporate the current destination head without rewriting a shared published
branch, resolve conflicts once, and sign the resulting pushed head. Do not leave
a child based on a deleted or stale parent merely because its original diff was
clean.

Update from the parent or destination promptly when:

- the parent merged or gained commits;
- another merged change touched the same shared conflict surface;
- a failing check is already fixed on the parent;
- generated output or a lockfile must be recomputed from the current base; or
- the pull request is about to enter final review after sitting behind an
  active branch.

Avoid repeatedly merging unrelated upstream churn into a short-lived,
conflict-free branch. The planner, targeted tests, and final exact-head gate
should provide the evidence needed between meaningful base updates.

## Shared Conflict Surfaces

Recent history identified these frequently changed fan-in files:

- `pnpm-lock.yaml`;
- root `package.json`, `README.md`, and `AGENTS.md`;
- generated OpenAPI artifacts;
- API application and wire-error registries; and
- other root manifests that aggregate package-owned declarations.

### Agent-Map Locality Baseline

Before the progressive-disclosure split, root `AGENTS.md` contained 379 lines
at `2cae5820988137545dba8b407dedfefab76cd57f` and appeared in 14 of the latest
100 first-parent commits. The split reduces the root map to 53 lines and moves
the detailed change routing and operating contract to
[`agent-guidance.md`](./agent-guidance.md). The historical 14% touch rate cannot
change retroactively; retain it as the comparison baseline and remeasure after
future feature work has had time to use the detailed document instead of the
root fan-in file.

Use the same commands for a comparable measurement:

```bash
wc -l AGENTS.md
git log --first-parent --format= --name-only -n 100 |
  awk '$0 == "AGENTS.md" { count++ } END { print count + 0 }'
```

Keep most behavior and tests inside the owning package. Make the narrow
aggregation edit last, avoid unrelated formatting, and do not casually reorder
central lists. When several pull requests need the same fan-in file, agree on
merge order and let each later branch incorporate the merged predecessor before
regenerating output.

One contributor or agent owns a shared branch push at a time. Parallel helpers
may prepare disjoint commits, but each publisher must fetch, confirm the remote
head it started from, integrate intervening commits without force, and verify
the pushed SHA. A merge conflict is resolved by the contributor who has the
package context, then reviewed as new code and reverified.

Over time, prefer package-local descriptors with checked or generated
aggregation over hand-maintained central registration. That architectural move
should be made one registry at a time with compatibility proof; it is not a
reason to couple every current feature to a repository-wide refactor.

## Why There Is No Merge Queue Yet

The current seven-day throughput and 98% under-24-hour merge rate do not show
that queueing is the primary constraint. The repository also signs a real
pushed branch head locally, while a hosted merge queue normally tests a
synthetic commit. Adding a queue now would introduce another commit identity
and policy path without addressing the measured generator latency or shared
file conflicts.

Reconsider a merge queue when measured merge-time invalidation, same-file
conflicts, or default-branch failures become a material fraction of pull
requests and the queue can preserve an equally clear exact-commit evidence
model. Until then, use small coherent changes, explicit stack bases, prompt
base updates, and exact-head signoff.

## Improvement Measures

Review these signals periodically as repository-wide changes land:

- median and 90th-percentile pull-request cycle time;
- percentage merged within 24 hours;
- median changed lines and files, interpreted alongside change coherence;
- checkout and worktree-setup time, split by setup phase;
- affected-loop time and full `ci:pr` time;
- time spent in each full-gate phase;
- signoffs invalidated by a later source change;
- conflict frequency by path; and
- default-branch regressions after a successful signoff.

Near-term directional targets are to preserve at least the current daily
throughput and under-24-hour rate, keep warm worktree setup below 45 seconds,
make the affected loop useful within about one minute for ordinary package
changes, and bring warm full-gate latency below two minutes after deterministic
generator work can be safely reused. Treat a slower result as a prompt to
inspect the phase breakdown, not as permission to skip proof.

## Deterministic Reference Organization

Repeated auth, API, app, CLI, journey, and example tests should not each invent
a slightly different organization graph. The durable testing scenario should
live behind `@repo/auth/testing` and create:

- an organization owner;
- an organization admin;
- a regular member; and
- an authenticated outsider as a negative control.

IDs, email addresses, organization names, and slugs should derive from a
caller-provided worktree or test scope. Browser session cookies should be
created lazily and never logged. Cleanup must be idempotent and tolerate
partially completed setup. The privileged Better Auth test context remains
private to the auth testing package.

Adopt that scenario one consumer at a time, starting with a high-value
authorization or settings flow. A tracked reference-organization document can
name its roles and expected permissions, but tests should import the scenario
rather than copy its values.

Do not start with a standalone seed script or fixed shared credentials. A
future browser-ready local materializer may compose the auth scenario with an
`@repo/examples` graph only after it strictly proves that the target is the
current worktree's local database. Persistent setup must remain idempotent,
inspectable, cleanable, and impossible to point at preview or production
resources.

## Experiment Promotion

`.repos/` is only for ignored checkouts of external repositories being read or
compared. It is not an application laboratory.

Use the ignored experiment areas according to their intent:

```text
.experiments/scripts/  disposable PR diagnostics and one-off probes
.experiments/apps/     lightweight package consumers and learning apps
.experiments/output/   generated reports and temporary evidence
```

An experiment should answer a question cheaply. It does not need a shared
runner, generator, permanent architecture, or admission to the pnpm workspace.
The package-lab runner used during broad probing should not be promoted
wholesale; doing so would turn a disposable learning boundary into another
framework to maintain.

Promote only the stable behavior learned from a probe:

| Finding | Durable destination |
| --- | --- |
| Deterministic package rule or error policy | Package unit test |
| Persistence, auth, transaction, or adapter contract | Package integration test and public testing helper |
| Cross-package public behavior and side effects | Journey or browser e2e test |
| Reusable local product graph | `@repo/examples` scenario |
| Repeatable operator task | Idempotent command with machine-readable, redacted output |
| Public consumer import or packaging guarantee | Export-boundary or packed-consumer test |
| Architecture or usage guidance | Owning package or harness documentation |

Keep one-off diagnostics, uncertain provider/live probes, performance
measurements, and reproduction scripts ignored while the contract is still
changing. Once the useful assertion is promoted, record the finding in tracked
docs, Linear, or the pull request and allow the experiment to be deleted.
Ignored probes are learning evidence, never required merge evidence.
