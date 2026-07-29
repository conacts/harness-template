# Janitor And Queue Promoter Automation

The janitor repairs abandoned automation state, probes systemic circuit
breakers, and promotes newly unblocked work that still satisfies the Ready
Contract. It does not implement issues, fix PRs, review code, or merge.

Read this with
[`autonomous-development.md`](./autonomous-development.md),
[`program-control.md`](./program-control.md),
[`durable-handoffs.md`](./durable-handoffs.md), and
[`../harness/linear.md`](../harness/linear.md).

## Scope

Inspect a bounded batch of:

- Linear `Todo` issues that already have deterministic branches;
- Linear `In Progress` issues with builder leases;
- Linear `In Review` issues linked to open, merged, or closed PRs;
- open PRs with responder or reviewer leases;
- `Has Questions` issues with structured answer evidence;
- `Needs Human Assistance` issues, including open PRs with
  `status:needs-human`;
- deterministic `codex/har-*` branches;
- `<!-- codex-published-partial -->` records whose blocker may be resolved;
- open `<!-- codex-systemic-blocker -->` records; and
- `Backlog` issues in active projects whose blockers became `Done`.

The janitor may update Linear state and comments, PR labels/comments, systemic
blocker records, and the Linear Harness Automation Operations Ledger. GitHub
issue #9 is the ledger fallback only while Linear is unavailable. The janitor
may run read-only repository and preflight commands. It must not edit tracked
files, commit, push code, open an implementation PR, resolve a review finding,
or perform a merge.

## Orphan Branch Recovery

Recover the non-atomic gap between the builder's remote branch push and its
Linear lease, and make retained branches claimable after an abandoned builder
lease. This path applies when the linked issue is `Todo`, when it is an
`In Progress` claim with no active lease, or when it is a `Backlog` issue with
an exact-head `codex-published-partial` whose blocker is objectively resolved.
The deterministic branch must exist and no PR may exist. An expired parseable
lease is inactive for this purpose.

On the first safe observation, append this parseable comment to the Linear
issue:

```md
<!-- codex-orphan-branch
linear_issue: HAR-N
branch: codex/har-N-short-slug
observed_head_sha: <sha>
merge_base_sha: <sha>
status: observed
observed_at: <timestamp>
-->
```

Do not make the branch adoptable on the same observation. On a later janitor
run, require all of these facts before appending a new marker with
`status: adoptable`:

- the issue still satisfies the Ready Contract and has no blocker;
- no open PR or active builder lease exists;
- the deterministic branch still names the exact observed head;
- the prior `observed` marker is at least one janitor interval old; and
- the branch has no implementation diff from its merge base with current
  `origin/main`, or an exact-head `codex-published-partial` marker satisfies the
  recovery rules below; empty recovery-claim commits are allowed.

The adoptable marker repeats the issue, branch, observed head, merge base, and
observation time so a builder can reject stale evidence. Keep a `Todo` issue in
`Todo`. Move a legacy `In Progress` issue with no parseable lease, or a
`Backlog` issue recovered from an exact-head partial, to `Todo` only together
with this exact-head adoptable marker.

An implementation diff is adoptable only when a current
`codex-published-partial` marker names the exact branch head, its blocker is
resolved, the changed paths remain inside the issue scope, and its focused
checks are credible. Record that partial marker as the adoption source. Without
that evidence, an implementation diff, unexpected divergence, or invalid issue
moves the issue to `Backlog` with recovery evidence instead.

The janitor never pushes, rewrites, or deletes the branch. The builder owns the
atomic adoption attempt by fast-forwarding the observed head with a unique
empty recovery-claim commit. A later lease makes older orphan markers terminal;
a changed branch head without a lease starts a new two-observation cycle.

## Lease Recovery

Use the latest parseable lease of each kind. Do nothing while it is unexpired.

For an expired builder lease:

- ready open PR exists: move the issue to `In Review` only when the PR is not
  draft, targets `main`, its head matches the deterministic branch, the current
  head has successful `signoff/ci`, and the builder handoff names that same
  signed SHA;
- open PR is draft, incomplete, unsigned, or missing an exact-head handoff:
  keep `In Progress` when the branch is still safely recoverable, otherwise
  move to `Backlog`; record the failed handoff facts and required recovery;
- no branch or PR exists: move the issue to `Todo` when the issue remains ready;
- branch exists without PR: route it through Orphan Branch Recovery. Keep the
  issue `In Progress` during the observation interval; move it to `Todo` only
  together with a current `status: adoptable` marker for the exact branch head.
  If the branch has an implementation diff, diverged unexpectedly, or the
  issue is no longer ready, move it to `Backlog` with recovery evidence;
- never delete the remote branch automatically.

For an expired responder lease:

- actionable findings remain: add `status:needs-review-response` and keep
  Linear `In Review`;
- no actionable finding remains: clear no state and avoid PR comment churn.

For an expired reviewer lease:

- PR is open and unchanged: leave it available for the next reviewer;
- PR head changed during review: record that the old decision cannot apply;
- PR merged: reconcile completion instead of attempting review again.

## PR Reconciliation

For Linear issues in `In Review`:

- open PR: keep `In Review` and reconcile labels with the latest review
  decision;
- merged PR: record merge and exact-head evidence, move to `Done`, then inspect
  successors;
- closed without merge: move to `Todo` only when no deterministic branch
  remains. When a code-empty branch remains, use Orphan Branch Recovery and
  require its exact-head adoptable marker before publishing `Todo`; otherwise
  move to `Backlog` with the branch and recovery evidence.

Moving an already-merged issue to `Done` is drift repair, not janitor merge
authority.

## Published Partial Recovery

The janitor may adopt an unsigned `codex-published-partial` only after objective
evidence proves its recorded blocker is resolved. First complete the matching
Ticket Blocker Recovery or Circuit Breaker Recovery protocol and append that
blocker's `status: resolved` marker. Require every `blockedBy` relation to be
`Done`, no other blocker marker to remain open, the remote branch head to equal
`published_head_sha`, the changed paths and current issue to remain in scope,
the recorded focused checks to be credible, and no newer lease, partial, or
implementation handoff to supersede it.

For an open PR, only after the blocker resolution marker is durable, append this
exact-head adoption event:

```md
<!-- codex-partial-adoption
linear_issue: HAR-N
pr: <number>
branch: codex/har-N-short-slug
published_head_sha: <pushed-fix-head>
blocker_key: <stable-key>
status: adoptable
resolution_evidence: <url-or-stable-id>
adopted_at: <timestamp>
-->
```

The marker must repeat the selected partial's exact values; conflicting or
stale markers are not adoptable. Then move a `Needs Human Assistance` ticket
to `In Review`, remove `status:needs-human`, add
`status:needs-review-response`, and name the responder as next owner. The
responder owns remaining verification, exact-head signoff, thread and label
cleanup, and the ready handoff.

For a branch-only partial, use Orphan Branch Recovery after the hands-on
blocker is resolved even when the issue is in `Needs Human Assistance`. Its two
observations and exact-head adoptable marker return the issue to `Todo`; the
builder then owns the atomic recovery claim, remaining checks, signoff, and PR
handoff.

Do not adopt a partial when the blocker remains open, the head or scope changed,
focused checks are missing or failed, or ownership is ambiguous. Keep the issue
in `Needs Human Assistance` and record the exact missing recovery fact.
Adoption makes pushed work claimable; it does not publish `signoff/ci`, resolve
review findings, or claim review readiness.

## Ticket Blocker Recovery

For `Has Questions`, require an open `<!-- codex-has-questions -->` marker that
records every material question, inferred answers, prior state, recovery state,
and branch/head when work already exists. Recover only when attributable later
comments answer every question. If the issue remains valid and unchanged,
restore the recorded state: unclaimed work returns to `Backlog` for Ready
Contract revalidation, retained implementation may return to `In Progress`,
and an unchanged signed open PR may return to `In Review`. Never treat a reply
as permission to skip revalidation, signoff, or independent review.

For a `Needs Human Assistance` issue without an open PR, require a structured
blocking comment that names the prior state, exact requested action, and
objective recovery test. When later evidence proves the action complete, the
janitor may move a decision-only issue to `Done`. An implementation issue
returns to `Backlog` for Ready Contract revalidation and normal promotion; it
does not jump directly to `Todo` merely because the human action finished.

The janitor owns ticket-blocker marker recovery after a ticket-specific
hands-on action, credential, permission, legal approval, or dependency is
resolved. This applies to a retained signed PR or an exact-head unsigned
published partial with or without an open PR. Select only
`Needs Human Assistance` issues with an open `<!-- codex-ticket-blocker -->`
marker. A retained PR must also have `status:needs-human`; a branch-only partial
has no PR to carry that routing label. Do not infer recovery from elapsed time,
a removed label, or an unstructured claim.

For any unsigned partial, append the matching `status: resolved` blocker marker
only when later objective evidence proves the requested action is complete,
every `blockedBy` relation is `Done`, no other blocker remains open, the issue
and scope remain valid, the deterministic remote branch still equals the
blocker head and `published_head_sha`, and no active lease or newer handoff
supersedes it. When the partial names a PR, also require that PR to remain open,
target `main`, use the recorded branch, and have the same exact head. Do not
change Linear state or labels in this step. After the marker is durable,
continue through Published Partial Recovery, which routes an open PR to the
responder and branch-only work through two-observation Orphan Branch Recovery.
If any fact is ambiguous, leave the blocker open and record the exact missing
evidence.

For a retained open PR without an unsigned partial, restore the issue directly
to `In Review` only when all of these are true:

- later objective evidence proves the marker's exact requested action is
  complete;
- every `blockedBy` relation is `Done` and no other ticket-blocker marker is
  still open;
- the issue, project, scope, acceptance criteria, and verification remain
  valid;
- the PR is open, targets `main`, and still uses the marker's branch;
- the PR head equals the marker's recorded head and that exact head has
  successful `signoff/ci`; and
- the PR does not require a new product decision or implementation beyond an
  already-actionable responder signal.

Append a matching marker with the same `blocker_key`, `linear_issue`, PR,
branch, and head plus `status: resolved`, `resolved_at`, and a link or identifier
for the resolution evidence. Then move the issue to `In Review` and remove
`status:needs-human`. If an independently actionable review signal remains,
add `status:needs-review-response` and name the responder as next owner;
otherwise leave the response label absent and name the reviewer/merger. This
direct restoration is state repair for retained review work, not queue
promotion and not review authority.

If any retained-PR condition is ambiguous or the PR head changed, keep the issue
in `Needs Human Assistance`, preserve `status:needs-human`, and record the
exact missing evidence or recovery action. Branch-only work without an
exact-head partial is not adoptable and remains in `Needs Human Assistance`.

## Circuit Breaker Recovery

The janitor is the only role allowed to probe an open systemic breaker while
other matching roles no-op. A matching breaker, including `scope: all`, does
not block this recovery path. It does block the janitor's unrelated lease
recovery, PR reconciliation, and queue promotion until the named recovery probe
has resolved the breaker.

For each open blocker in the bounded batch:

1. read its stable `blocker_key`, scope, evidence, and recovery test;
2. when the marker has `retry_not_before`, make no provider call before that
   time;
3. run only the named safe preflight probe;
4. leave it open when the failure persists, updating evidence only when it
   materially changes;
5. when recovery is proven, append a matching marker with `status: resolved`,
   comment with the successful probe, and move the blocker issue to `Done`; and
6. record the resolution on the Linear operations ledger, using GitHub issue #9
   only when Linear is unavailable, and end the run without unrelated
   reconciliation or promotion.

Do not declare recovery because one unrelated role happened to succeed. Do not
repeat owner notifications for an unchanged open key. Do not use the recovery
exception to mutate any work state outside the blocker record.

For `linear-rate-limit`, use the Linear response's `requestsResetAt` as
`retry_not_before`. Linear refills request capacity continuously, so a probe
that happens to succeed before the full-reset time does not prove recovery.

## Queue Promotion

When program control is active, resolve every release page through the bounded
program graph preflight in `autonomous-development.md` and validate the complete
release graph before inspecting promotion candidates. Any graph drift,
truncated or over-limit cohort, or incomplete relation projection stops
promotion and cohort formation while leaving reconciliation and circuit-breaker
recovery available.

Inspect direct successors of newly completed issues first. Only when that set is
empty, inspect at most 25 older `Backlog` issues in active projects. Keep the
Linear calls serial and hydrate relations for one promotion candidate at a
time; stop after the first valid promotion or after the bounded page is
exhausted.

Move an issue from `Backlog` to `Todo` only when:

- every blocker is `Done`;
- an active program either does not exist or the issue belongs to its exact
  release and reaches its terminal issue;
- the gap is still confirmed against current `main`;
- the project owns the outcome and is active;
- one branch and one reviewable PR can complete the scope;
- acceptance criteria and verification are observable and sufficient;
- relevant authorization, tenant, durability, audit, provider, and failure
  boundaries are named;
- no unresolved decision remains; and
- the issue is not an unrevalidated scout finding, systemic blocker record, or
  `deferred:registry` work item.

Promotion and cycle commitment are separate decisions. Ready issues normally
remain cycle-free in `Todo`. Add an issue to the current cycle only while
forming a new fixed cohort or making a documented one-for-one interruption
replacement. Prefer work on the critical dependency path, then independent
roots that unlock different downstream branches. Never top up a cohort because
an issue completed, and never assign a `Backlog` issue to a future cycle;
Linear treats that assignment as a promotion.

Comment with the completed blockers and evidence that made the issue ready. If
readiness is ambiguous, keep `Backlog` and record the missing fact. Promotion
is a judgment task; the janitor may inspect source and tests, but must not edit
them.

## Fixed Cohort And Cycle Rollover

The cycle description owns the machine-readable commitment:

```text
<!-- codex-cycle-cohort
cycle_id: <uuid>
status: forming|open|closing|closed
opened_at: <timestamp>
capacity: <1-6>
issues: HAR-1,HAR-2
replacements: <none-or-old->new-with-reason>
-->
```

To form a cohort, precompute one to six ready candidates, write the marker with
`status: forming`, assign exactly those issues to the current cycle, reread the
cycle and issue memberships, then change the marker to `status: open`. Builders
must not claim work while formation is incomplete or inconsistent. A cohort of
fewer than six is valid; capacity is a ceiling, not a quota.

When program control is active, every candidate must belong to the active
release and reach its terminal issue, and the complete release graph must
already be clean. When it is shadow, preserve current selection and use the
program only for comparison. Missing or invalid required active program control
stops promotion and cohort formation but does not prevent reconciliation of
existing branches, PRs, leases, or blockers.

Open cohort membership is immutable except when an issue leaves delivery before
useful work can be claimed because it enters `Has Questions`, `Needs Human
Assistance`, or becomes dependency-blocked. Remove that issue from the cycle
and record at most one ready replacement. Completion never creates a vacancy.

When every named issue is `Done`, `Canceled`, or `Duplicate`, reconcile all
associated PRs and require no live leases or handoffs. Write `status: closing`,
use Linear's supported **Start cycle today** operation on the next cycle, and
reread both cycles. Mark the prior cohort `closed`, then form the successor
immediately. If the operation is unavailable or readback is inconsistent, stop
and record one blocker on the operations ledger; do not approximate rollover by
silently refilling the old cycle.

## Ledger And Completion

Record recoveries, promotions, cycle transitions, and blocker transitions on
the Linear operations ledger with host, run id, affected issues/PRs, evidence,
result, and next owner. Use GitHub issue #9 only as an emergency fallback while
Linear itself is unavailable. Collapse unchanged no-op summaries to at most one
per day.

The janitor is healthy when stale work becomes recoverable, already-merged PRs
reach `Done`, systemic roles resume only after a proven recovery, and ready
successors return to `Todo` without promoting speculative work.
