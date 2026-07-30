# Release-Scoped Program Control

This document defines how Linear initiatives, releases, blocker relations, and
terminal issues constrain unattended delivery. Read it with
[`autonomous-development.md`](./autonomous-development.md),
[`factory-cadence.md`](./factory-cadence.md), and
[`../harness/linear.md`](../harness/linear.md).

Linear remains the live source of truth. This document defines how automation
interprets that state; it does not copy a release's issue list into the
repository.

## Control Model

A governed delivery program has four layers:

1. **Initiative:** owns the product outcome and the machine-readable program
   marker.
2. **Release:** names the exact issue cohort that contributes to one supported
   product release.
3. **Blocker graph:** defines dependency order and connects every active
   release issue to one terminal issue.
4. **Cycle cohort:** limits near-term work in progress without redefining
   release scope or dependency order.

Projects and milestones organize the release into durable lanes. They do not
make an issue eligible by themselves. Priority breaks ties between eligible
issues; it never overrides a blocker, release boundary, or fixed cycle.

## Initiative Marker

The initiative description contains exactly one marker:

```text
<!-- codex-program
schema: 1
program_key: customer-software-factory-v1
release_id: <linear-release-uuid>
release: Customer Software Factory v1
terminal_issue_id: <linear-issue-uuid>
scope_revision: <positive-integer>
scope_issue_ids: <sorted-comma-separated-linear-issue-uuids>
status: shadow|active|completed
-->
```

Fields have these meanings:

- `schema` selects this contract version. Unknown schemas fail closed.
- `program_key` is a stable lowercase identifier. Renaming the initiative or
  release does not change it.
- `release_id` is the authoritative Linear release identity.
- `release` is a human-readable cross-check and must match the resolved release.
- `terminal_issue_id` is the immutable Linear identity of the only issue that
  certifies the release. Use the UUID instead of an issue identifier because
  Linear may rewrite identifiers in descriptions as rich issue references.
- `scope_revision` increases whenever an issue is admitted to the release.
- `scope_issue_ids` is the sorted, append-only admission manifest for the
  release. It uses immutable Linear UUIDs, contains at most 200 entries, and
  must equal the issues currently assigned to `release_id`. An admitted issue
  is never removed from this field or unassigned from the release; canceled or
  duplicate scope remains visible and uses the disposition contract below.
- `status` controls whether the program may affect unattended selection.

The initiative's Linear state must be `Active` while the marker is `shadow` or
`active`. A completed marker requires the terminal issue and release to be
complete before the initiative is marked `Completed`.

Every governed initiative must contain exactly one well-formed marker.
Automation may discover any number of valid `shadow` or `completed` markers;
they are non-selecting, and the absence of an active marker in that case is not
an error. At most one marker may have `status: active` in the HAR workspace.
When deployed selectors require a `program_key`, a missing expected marker,
duplicate marker, multiple active markers, or malformed active control fails
closed for new program-scoped claims, promotions, and cohort formation. It does
not abandon an already pushed branch or open pull request.

## Program States

### Shadow

`shadow` records and audits a proposed program without changing delivery
selection. Existing cycle markers, durable branches, pull requests, and role
handoffs keep their current authority. A shadow issue must not displace, top up,
or replace an open cycle cohort merely because it belongs to the release.

Shadow validation compares the proposed release-scoped result with current
selection and reports drift. It may repair Linear metadata when explicitly
authorized, but it does not deploy selector changes or activate the marker.

### Active

`active` makes the release and terminal path mandatory eligibility gates for
new builder claims, queue promotion, planning, and cycle formation. Existing
in-flight work outside the release remains owned by its branch and PR until it
reaches a safe handoff; program activation must reconcile such work explicitly
instead of orphaning it.

### Completed

`completed` is terminal and non-selecting. It is valid only after every
non-canceled, non-duplicate issue in the release cohort is in a completed state,
including the terminal issue in `Done`; the Linear release is completed; all
required release evidence is durable; and no program-owned PR, lease, or blocker
remains open. A completed terminal issue does not certify unfinished upstream
release scope.

## Release Cohort

The release cohort is valid only when the issues assigned to `release_id`
exactly equal the marker's append-only `scope_issue_ids` admission manifest.
Initiative projects and milestones provide context, but neither expands that
set. A manifest issue missing from the release, an assigned issue missing from
the manifest, a duplicate manifest entry, an unsorted manifest, or more than
200 admitted issues is program drift and fails the complete graph preflight.

The manifest makes release-scope loss visible. Once an issue is admitted, it
stays in both the manifest and the Linear release even when its outcome is
canceled, duplicated, or replaced. No automation may delete a manifest UUID or
unassign an admitted issue. The disposition marker below explains why the
outcome stopped or moved; it never erases the historical membership record.

An issue is active for graph checks unless its state type is completed or
canceled. Completed historical prerequisites may remain in the release.
Canceled or duplicate scope must name its disposition before final
certification and must name a release-owned replacement when its outcome
remains required.

Record that proof in an issue comment before closing:

```text
<!-- codex-program-disposition
program_key: <key>
release_id: <uuid>
issue_id: <uuid>
outcome_required: true|false
replacement_issue_id: <release-owned-uuid-or-none>
reason: <concise-reason>
recorded_at: <timestamp>
-->
```

Use immutable Linear UUIDs. The newest valid marker matching the exact program,
release, and issue controls. `outcome_required: true` requires a non-canceled,
non-duplicate replacement in the same release; `false` requires
`replacement_issue_id: none`. Free-form closing prose may explain the decision
but does not replace the marker.

Changing program scope requires updating all affected facts together:

- append the issue UUID to `scope_issue_ids`, increment `scope_revision`, and
  add the issue to the release;
- place it in the correct project and milestone;
- add or repair its blocker path to the terminal issue;
- record bounded acceptance and verification;
- set `Backlog` unless it already satisfies the Ready Contract and every
  blocker is complete; and
- rerun the graph audit before any promotion or cycle commitment.

Removing an issue from active delivery does not remove its durable release
membership. Mark it canceled or duplicate, record whether its outcome is no
longer required or is owned by a named replacement, keep downstream relations
truthful, and verify that all remaining active issues still reach the terminal
issue. Unassigning it from the release or deleting its manifest UUID is invalid.

Release membership is not a permission for implementation. The issue must also
satisfy its state, readiness, cycle, lock, and role-specific contracts.

## Graph Invariants

For a valid `shadow` or `active` program:

1. The marker resolves one existing release and one terminal issue.
2. The assigned release cohort exactly matches the marker's append-only scope
   manifest.
3. The terminal issue belongs to that release, is neither canceled nor
   duplicate, and has no release-owned successor.
4. Every active release issue reaches the terminal issue by following one or
   more `blocks` relations through release issues. The terminal reaches itself.
5. The release-owned blocker graph is acyclic.
6. Every active blocker of a release issue also belongs to the release.
   A completed external prerequisite may remain as historical evidence. A
   canceled external blocker relation must be removed or replaced by a
   release-owned prerequisite.
7. A `Todo` release issue has no unresolved blocker and satisfies the Ready
   Contract.
8. A `Backlog` issue may carry future scope or unresolved blockers but is not
   selectable.
9. A `Needs Human Assistance` issue may be a legal, credential, approval, or
   external-action gate. It remains visible in the terminal path but is never
   selected by an implementation builder.
10. `Done` means the accepted outcome and required evidence are durable under
   the normal Linear and GitHub contracts. Merely producing code or a document
   does not satisfy a release gate.

An active blocker outside the release, an unreachable active issue, a cycle, or
a blocked `Todo` issue is program drift. New program-scoped claims and
promotions stop until the graph is repaired and reread. Reviewers, responders,
and the applicable maintenance workers still reconcile already claimed durable
work.

## Role Eligibility

All roles keep their existing authority. Program control narrows selection; it
does not grant new mutation rights.

- **Planner:** may shape scope only inside the active release and terminal
  graph. Adding, removing, or replacing release scope must preserve the graph
  invariants. It does not use target dates or cycle assignment as dependency
  substitutes.
- **Queue promoter:** may promote only an active release issue that can reach
  the terminal issue when the program is active. It does not assign cycles,
  silently admit new release scope, or change the terminal issue.
- **Lease reaper, PR reconciler, and recovery operator:** repair only their
  evidence-backed state families. Existing durable work remains reconcilable
  despite later program drift.
- **Cycle steward:** may admit only release issues that reach the terminal
  issue. It owns daily-wave formation and rollover but never changes release
  membership or the terminal issue.
- **Builder:** may claim only an unblocked `Todo` issue that belongs to both the
  active release and the open daily wave and can reach the terminal
  issue. Shadow mode adds no builder filter.
- **Reviewer and responder:** finish or reconcile a valid existing PR
  regardless of later program membership changes. They must report the mismatch
  rather than abandon durable work. A reviewer's optional post-merge successor
  promotion is new-work selection and must pass the complete active-program
  graph gate independently.
- **Scout:** remains read-only and may investigate outside the release when
  security, tenant, durable-data, or delivery risk warrants it. During an
  active program it prefers surfaces on the terminal path. A scout finding
  starts outside the program in `Backlog` until planning explicitly admits it.
- **Program auditor:** reads program state and records findings. Its only
  mutation authority is creating or updating the deduplicated run record in the
  Linear Harness Automation Operations Ledger, with GitHub issue #9 as fallback
  only while Linear is unavailable. It never changes program work issues,
  relations, releases, initiatives, source, branches, or PRs.

Human-only gates do not stop unrelated engineering roots. They block only their
actual successors and final certification.

## Selection Order

When the marker is active, a role selecting new program work applies gates in
this order:

1. complete common repository, provider, and circuit-breaker preflight;
2. resolve and validate the unique active program marker;
3. resolve the exact release cohort and terminal issue through the bounded
   program graph preflight in `autonomous-development.md`;
4. validate every graph invariant across the complete release cohort;
5. apply the role's state and readiness filter;
6. require open-cycle membership for a new builder claim;
7. apply priority and age ordering; and
8. acquire the role-specific lock or lease.

No later step may compensate for a failed earlier gate. In particular, cycle
membership, assignment, priority, or an existing local checkout cannot make an
out-of-program or blocked issue selectable.

The graph gate is global, not candidate-local. A healthy candidate is not
selectable while any part of the active release has a cycle, unreachable active
issue, active external blocker, blocked `Todo`, or other graph-invariant
failure. Resolve every release page and required relation before declaring the
gate clean. A truncated or over-limit cohort, incomplete relation projection,
or other breach of the bounded graph preflight is an invalid result.

Reviewer and responder reconciliation, maintenance recovery of already claimed
durable work, and the auditor's read-only inspection do not select new program
work and therefore do not stop on this gate. They report the drift while
finishing or reconciling their existing bounded target.

## Audit Contract

The program auditor is a bounded, read-only control-plane check. It reports:

- program key, marker status, initiative ID, release ID, and terminal issue;
- scope revision, manifest count, assigned release issue count, exact
  manifest-membership equality, and active/completed counts;
- missing or duplicate markers;
- unresolved release references or name mismatches;
- missing, duplicate, unsorted, over-limit, or mismatched scope manifest
  entries;
- a missing, canceled, or duplicate terminal issue;
- release-owned blocker cycles;
- active issues that cannot reach the terminal;
- active external blockers;
- canceled external blocker relations;
- `Todo` issues with unresolved blockers;
- canceled or duplicate issues without a durable disposition and, when their
  outcome remains required, a release-owned replacement;
- when the marker is `completed`, any non-canceled, non-duplicate release issue
  that is not in a completed state;
- human-only gates and their direct successors;
- in-flight branches or PRs outside the active program; and
- a final `clean`, `drift`, or `invalid` result.

The auditor uses the same release-scoped pagination, field projection, bounded
disposition-comment reads, and fail-closed size limits as the common program
graph preflight. Its daily run does not authorize unbounded Linear reads.

The auditor must not report `clean` while any required release outcome can
disappear through an unexplained cancellation or duplicate disposition, or
while a completed marker has unfinished required release scope.

Routine reads stay inside the shared Linear request budget. Record newly opened,
changed, or resolved material findings in the Linear Harness Automation
Operations Ledger. Unchanged clean results and repeated drift are deduplicated
under the normal ledger noise contract. GitHub issue 9 is an emergency fallback
only while Linear is unavailable.

An audit finding is evidence, not mutation authority. The planner or human
repairs scope; each maintenance worker repairs only its bounded state family;
implementation roles repair source through normal issues and PRs.

## Activation Gate

Change `shadow` to `active` only when all of the following are true:

- repository contracts and deployed selector logic implement the same schema;
- planner, queue-promoter, cycle-steward, and builder shadow selection is
  recorded;
- the program auditor reports no cycle, unreachable active issue, active
  external blocker, canceled external blocker relation, blocked `Todo`,
  invalid terminal issue, or malformed marker;
- every canceled or duplicate release issue has a durable disposition and any
  still-required outcome has a release-owned replacement;
- the append-only scope manifest exactly matches assigned release membership;
- every human-only gate is classified and connected to its true successors;
- the existing cycle and every in-flight branch or PR have a safe recorded
  disposition;
- the release terminal issue and completion contract are still correct;
- the source automation configuration passes its validation and host-diff
  checks; and
- the installed automation commit is verified after guarded deployment.

Activation is a deliberate Linear marker change after those facts are durable.
Deploying automation code alone does not activate a program.

## Factory V1 Boundary

The Customer Software Factory v1 program uses catalog/version identity
`1.0.0`. An earlier immutable pre-1.0 candidate may support internal creation
and upgrade proof, but it is not the certified v1 release.

Vercel is the first supported generated-customer deployment target. Self-hosted
factory operations and LAN staging remain separate unless an issue is
explicitly admitted to the release and terminal graph.

The representative product proof is a product-neutral service-request or
work-order workflow with lifecycle status, assignment, authorization,
persistence, audit, UI, and end-to-end verification.

Counsel-approved customer source-delivery terms are a human-only certification
gate. Their absence blocks the terminal release issue without preventing
independent internal engineering roots from advancing.
