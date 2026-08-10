# Factory Maintenance Automations

The factory maintenance suite replaces the former all-purpose janitor with five
timed workers. Together they repair abandoned automation state, reconcile
external PR facts, recover explicit blockers, promote newly ready work, and
steward daily cycle waves. No maintenance worker implements issues, fixes PRs,
reviews code, or merges.

Read this with
[`autonomous-development.md`](./autonomous-development.md),
[`program-control.md`](./program-control.md),
[`durable-handoffs.md`](./durable-handoffs.md),
[`review-progress.md`](./review-progress.md), and
[`../harness/linear.md`](../harness/linear.md).

## Exclusive Authority

Each worker selects and performs at most one transition from its own row per
run. It must not fall through into another worker's responsibility merely
because its own queue is empty.

| Worker | Schedule | Exclusive mutation family |
| --- | --- | --- |
| Lease reaper | hourly `:00` | Orphan-branch observations and expired builder, responder, or reviewer leases. |
| PR reconciler | hourly `:15` | Reflect an already-merged or closed GitHub PR into Linear and repair its routing labels. |
| Recovery operator | hourly `:30` | Resolve one structured question, ticket blocker, published partial, or systemic circuit breaker. |
| Queue promoter | hourly `:45` | Revalidate and perform one `Backlog -> Todo` promotion. |
| Cycle steward | hourly `:55` | Form a daily wave, record an exit or carryover, or perform one verified rollover. |

The transition family, not a shared “janitor” identity, determines authority.
Workers may read adjacent state needed to prove safety, but only the named owner
may mutate that state. Every state-changing run records its worker identity in
the Linear Harness Automation Operations Ledger.

Legacy systemic blockers with `scope: janitor` route to exactly one worker by
their required recovery action; they do not authorize all five workers. A
cycle-marker, assignment, formation, or rollover blocker belongs to the cycle
steward, which may perform that exact repair and close the matching blocker.
Lease, PR, question, partial, promotion, and provider blockers route to their
corresponding owner above.

## Shared Scope

Inspect a bounded batch of:

- Linear `Todo` issues that already have deterministic branches;
- Linear `In Progress` issues with builder leases;
- Linear `In Review` issues linked to open, merged, or closed PRs;
- open PRs with responder or reviewer leases;
- open PRs with append-only `codex-review-progress` chains;
- `Has Questions` issues with structured answer evidence;
- `Needs Human Assistance` issues, including open PRs with
  `status:needs-human`;
- deterministic `codex/har-*` branches;
- `<!-- codex-published-partial -->` records whose blocker may be resolved;
- open `<!-- codex-systemic-blocker -->` records; and
- `Backlog` issues in active projects whose blockers became `Done`.

The owning worker may update only the Linear state and comments, PR
labels/comments, blocker records, cycle fields, and ledger entries required by
its mutation family. GitHub issue #9 is the ledger fallback only while Linear
is unavailable. Maintenance workers may run read-only repository and preflight
commands. They must not edit tracked files, commit, push code, open an
implementation PR, resolve a review finding, or perform a merge.

## Orphan Branch Recovery

This section belongs only to the lease reaper.

Recover the non-atomic gap between the builder's remote branch push and its
Linear lease, and make retained branches claimable after an abandoned builder
lease. This path applies when the linked issue is `Todo`, when it is an
`In Progress` claim with no active lease, or when it is a `Backlog` issue with
an exact-head `codex-published-partial` whose blocker is objectively resolved
and a pending recovery-operator handoff names that same branch and head:

```md
<!-- codex-partial-orphan-handoff
linear_issue: HAR-N
branch: codex/har-N-short-slug
published_head_sha: <sha>
blocker_key: <stable-key>
status: pending
recorded_at: <timestamp>
-->
```

It also applies to an `In Review` issue only after the PR reconciler records a
closed-without-merge handoff naming the exact closed PR, deterministic branch,
and current branch head:

```md
<!-- codex-closed-pr-orphan-handoff
linear_issue: HAR-N
pr: <url>
branch: codex/har-N-short-slug
branch_head_sha: <sha>
status: pending
recorded_at: <timestamp>
-->
```

The deterministic branch must exist and no open PR may exist. A closed PR is
eligible only through that exact-head handoff. An expired parseable lease is
inactive for this purpose.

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

Do not make the branch adoptable on the same observation. On a later lease-reaper
run, require all of these facts before appending a new marker with
`status: adoptable`:

- the issue still satisfies the Ready Contract and has no blocker;
- no open PR or active builder lease exists;
- the deterministic branch still names the exact observed head;
- the prior `observed` marker is at least one lease-reaper interval old; and
- the branch has no implementation diff from its merge base with current
  `origin/main`, or an exact-head `codex-published-partial` marker satisfies the
  recovery rules below; empty recovery-claim commits are allowed.

The adoptable marker repeats the issue, branch, observed head, merge base, and
observation time so a builder can reject stale evidence. Keep a `Todo` issue in
`Todo`. Keep a closed-PR handoff in `In Review`; the PR reconciler consumes its
exact-head adoptable marker and owns the later `In Review -> Todo` transition.
Move a legacy `In Progress` issue with no parseable lease, or a `Backlog` issue
recovered from an exact-head partial, to `Todo` only together with this
exact-head adoptable marker. Append the matching partial-orphan handoff with
`status: completed` in the same `Backlog -> Todo` transition.

An implementation diff is adoptable only when a current
`codex-published-partial` marker names the exact branch head, its blocker is
resolved, the changed paths remain inside the issue scope, and its focused
checks are credible. Record that partial marker as the adoption source. Without
that evidence, an implementation diff, unexpected divergence, or invalid issue
gets a `status: rejected` orphan marker with recovery evidence. For a
closed-PR handoff, leave the issue `In Review` for the PR reconciler to consume
that rejection and move it to `Backlog`; for every other orphan path, the lease
reaper moves it to `Backlog` directly. Append a rejected partial-orphan handoff
with `status: completed` and the rejection evidence so it cannot be selected
again without a new recovery-operator handoff.

The lease reaper never pushes, rewrites, or deletes the branch, and it never
reconciles the closed PR or changes the state of its `In Review` handoff. The
builder owns the atomic adoption attempt by fast-forwarding the observed head
with a unique empty recovery-claim commit. A later lease makes older orphan
markers terminal; a changed branch head without a lease starts a new
two-observation cycle.

## Lease Recovery

This section belongs only to the lease reaper.

Use the latest parseable lease of each kind. Do nothing while it is unexpired.
When an expired lease assessment leaves the issue `In Progress` or `In Review`,
append this exact-state handoff after performing the recovery action:

```md
<!-- codex-expired-lease-handoff
linear_issue: HAR-N
lease_kind: builder|responder|reviewer
expired_at: <timestamp>
branch: <deterministic-branch-or-none>
observed_head_sha: <sha-or-none>
pr: <url-or-none>
disposition: carry-recoverable
next_owner: lease-reaper|builder|responder|reviewer|pr-reconciler
status: completed
recorded_at: <timestamp>
-->
```

The handoff is valid only for the exact current branch head and PR fact observed
after the lease expired. A changed head, changed PR state, newer lease, or
different issue state invalidates it. The handoff does not make the old lease
active and does not authorize another role's mutation; it proves only that the
lease reaper evaluated the stale claim and that carrying the issue into a
successor wave will not strand unexamined work on the closed wave.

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

- PR is open and unchanged: leave it available for the next reviewer. A valid
  later progress marker for the lease's exact head proves that one bounded pass
  ended normally; incomplete coverage, remaining cursors, or a multi-pass size
  estimate does not create `status:needs-human` or change Linear state;
- PR head changed during review: record that the old decision cannot apply;
- PR merged: append this exact handoff, keep the issue `In Review`, and stop:

  ```md
  <!-- codex-merged-pr-reconciliation-handoff
  linear_issue: HAR-N
  pr: <url>
  reviewed_head_sha: <sha>
  merge_commit_sha: <sha>
  status: pending
  recorded_at: <timestamp>
  -->
  ```

  Dedupe it by issue, PR, reviewed head, and merge commit. The PR reconciler
  owns terminal readback, completion evidence, and the later
  `In Review -> Done` transition.

## PR Reconciliation

This section belongs only to the PR reconciler. It repairs Linear after a
GitHub event that has already become terminal; it never performs the GitHub
transition itself.

For Linear issues in `In Review`:

- open PR: keep `In Review` and reconcile labels with the latest review
  decision. An `in_progress` or `complete` review-progress marker is evidence,
  not a review decision or routing label; only a cited finding plus the normal
  `changes_requested` decision adds `status:needs-review-response`;
- merged PR: record merge and exact-head evidence, move to `Done`, then inspect
  successors. If a matching `codex-merged-pr-reconciliation-handoff` exists,
  append it with `status: completed` in the same transition;
- closed without merge and no deterministic branch: move to `Todo` only when
  the issue remains ready;
- closed without merge and a deterministic branch remains: append the exact
  `codex-closed-pr-orphan-handoff` marker and keep the issue `In Review`. Do not
  perform orphan recovery. On a later run, consume the lease reaper's
  exact-head `status: adoptable` marker by moving the issue to `Todo`, or
  consume its `status: rejected` marker by moving the issue to `Backlog` with
  the branch and recovery evidence. Append a handoff marker with
  `status: completed` and the consumed orphan marker in the same transition.

Moving an already-merged issue to `Done` is drift repair, not reconciler merge
authority.

## Published Partial Recovery

This section belongs only to the recovery operator. The recovery operator may
route an unsigned `codex-published-partial` toward adoption only after objective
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

For a branch-only partial, after the blocker-resolution marker is durable,
append the exact `codex-partial-orphan-handoff` marker, move the issue from
`Needs Human Assistance` to `Backlog`, and remove `status:needs-human` if it is
present. The recovery operator does not observe or classify the branch. The
lease reaper selects only that exact pending handoff and applies Orphan Branch
Recovery; its two observations and exact-head adoptable marker return the issue
to `Todo`. This `Needs Human Assistance -> Backlog` handoff is recovery routing,
not queue promotion. The builder then owns the atomic recovery claim, remaining
checks, signoff, and PR handoff.

Do not route a partial when the blocker remains open, the head or scope changed,
focused checks are missing or failed, or ownership is ambiguous. Keep the issue
in `Needs Human Assistance` and record the exact missing recovery fact. Recovery
routing makes pushed work eligible for the next independent adoption step; it
does not publish `signoff/ci`, resolve review findings, or claim review
readiness.

Review-progress continuation never enters Published Partial Recovery. A valid
large-review manifest keeps the issue in `In Review` for the next reviewer; it
is neither unsigned implementation nor an external blocker. The janitor never
derives routing labels, status, verdict, or merge behavior from change size or
a reviewer staging recommendation.

## Ticket Blocker Recovery

This section belongs only to the recovery operator.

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
recovery operator may move a decision-only issue to `Done`. An implementation issue
returns to `Backlog` for Ready Contract revalidation and normal promotion; it
does not jump directly to `Todo` merely because the human action finished.

The recovery operator owns ticket-blocker marker recovery after a ticket-specific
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
responder and moves branch-only work to `Backlog` with the exact pending
partial-orphan handoff required by two-observation Orphan Branch Recovery.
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

Do not open or resolve a ticket blocker solely because review-progress coverage
is incomplete or exceeds one pass. The recovery operator acts only on a real
unreadable/integrity failure or external action recorded by the reviewer; size
and remaining work stay with reviewer ownership.

## Circuit Breaker Recovery

The recovery operator owns general provider and cross-role systemic probes.
The cycle steward owns cycle-specific systemic recovery as defined above.
Other matching roles no-op. A matching breaker, including `scope: all`, does
not block its exclusive owner's named recovery path. It does not grant that
owner authority to perform unrelated work after the probe.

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

This section belongs only to the queue promoter.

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
  `deferred:registry` or `delivery:discovery` work item.

Promotion and cycle commitment are separate decisions. Ready issues remain
cycle-free in `Todo`; only the cycle steward assigns a current cycle. Prefer
work on the critical dependency path, then independent roots that unlock
different downstream branches. Never assign a `Backlog` issue to a future
cycle; Linear treats that assignment as a promotion.

Comment with the completed blockers and evidence that made the issue ready. If
readiness is ambiguous, keep `Backlog` and record the missing fact. Promotion
is a judgment task; the queue promoter may inspect source and tests, but must
not edit them.

## Daily Wave Formation And Cycle Rollover

This section belongs only to the cycle steward.

The cycle description owns the machine-readable commitment:

```text
<!-- codex-cycle-cohort
cycle_id: <uuid>
status: forming|open|closing|closed
opened_at: <timestamp>
turnover_after: <opened-at-plus-24-hours>
capacity: <1-8>
issues: HAR-1,HAR-2
carried_in: <none-or-issue<-prior-cycle-with-state>
exits: <none-or-issue@timestamp:reason:disposition>
replacements: <none-or-old->new-with-reason>
carried_out: <none-or-issue->next-cycle-with-state>
-->
```

The marker is append-only history. `issues` names every original admission and
is never rewritten to conceal a later interruption. Add exit, replacement, and
carryover events without deleting earlier events. The active set is derived
from original admissions plus replacements, less terminal issues and recorded
exits.

The cycle steward may repair a legacy rewritten marker only when durable
evidence proves the original admission and later disposition. Restore the
missing identifier to `issues`, append the historical exit with its timestamp,
reason, and disposition, and leave the closed issue-to-cycle assignments
unchanged. Record the evidence sources and exact before/after marker on the
operations ledger. Ambiguous history remains a human blocker; objective repair
does not.

To form a wave, precompute eligible carryovers and enough ready candidates to
fill the measured capacity. Write the marker with `status: forming`, assign
exactly those issues to the current cycle, reread the cycle and issue
memberships, then change the marker to `status: open`. Builders must not claim
work while formation is incomplete or inconsistent. A wave below capacity is
valid; capacity is a ceiling, not a quota.

When program control is active, every candidate must belong to the active
release and reach its terminal issue, and the complete release graph must
already be clean. When it is shadow, preserve current selection and use the
program only for comparison. Missing or invalid required active program control
stops promotion and cohort formation but does not prevent reconciliation of
existing branches, PRs, leases, or blockers.

When an issue enters `Has Questions`, `Needs Human Assistance`, gains an
unresolved dependency, is shelved, or fails the delivery scope audit, append one
exit event and remove its live cycle assignment. A pre-work exit may receive at
most one ready replacement without increasing capacity; completion never
creates a vacancy. Recovered interrupted work returns through normal readiness
and future selection rather than automatically re-entering an open wave.

Rollover is eligible as soon as either:

- no active issue has a valid next builder, responder, reviewer, merger, or PR
  reconciliation transition; or
- `turnover_after` has passed.

The first condition permits immediate early rollover. The second creates a soft
daily scheduling boundary, not a delivery deadline. At daily turnover:

- carry `In Progress` work only with a valid deterministic branch and either a
  current builder lease or an exact current-head
  `codex-expired-lease-handoff` naming the recovery owner;
- carry `In Review` work only with a live linked PR and coherent current-head
  routing evidence; if its latest role lease expired, require the same
  post-expiry handoff for the current PR fact;
- record each carry-out on the old marker and carry-in on the new marker;
- count carryovers against the successor's capacity before selecting fresh
  `Todo`; and
- return unclaimed `Todo` to the cycle-free ready horizon for re-ranking.

Do not carry `Has Questions`, `Needs Human Assistance`, dependency-blocked,
`deferred:registry`, or `delivery:discovery` work. Do not cancel, downgrade, or
mark an issue late because 24 hours passed.

Before unattended rollover, require every expired lease affecting an active issue to have
a valid post-expiry `codex-expired-lease-handoff`, and require every
already-terminal PR fact to have been reconciled by the PR reconciler. If an
expired lease lacks exact current-state evidence, leave the wave open, record
the lease reaper as next owner, and stop without changing cycle state. If a
terminal PR is still awaiting reconciliation, do the same with the PR
reconciler as next owner. The cycle steward never performs either
reconciliation. Once both prerequisites are clear, compute the complete
carryover plan, write `status: closing`, then call Linear's authenticated
`linear_cycle_start_upcoming_today` tool once for the explicitly selected
upcoming cycle. Read both cycles and every assignment back, using
`linear_cycle_update_description` only for the complete marker. These
`cs-box`-only tools hardcode `cycleStartUpcomingCycleToday` and
description-only `cycleUpdate`, perform their own post-write readback, and are
not available to other unattended roles. Mark the prior cohort `closed`, then
form the successor immediately.

An explicitly authorized interactive operator may use Linear's UI when no
upcoming cycle exists, same-day provider semantics would idle ready work, or
the authenticated helper is unavailable. The operator may repair cycle dates,
activate the successor, or retain the current cycle and append a fresh cohort
event before admitting the next ready wave. Preserve every prior marker event,
use active-work capacity rather than lifetime cycle membership, and read back
the exact current/next cycles plus every assignment through the authenticated
connector. If readback is inconsistent, stop before further assignment and
repair the visible partial state; otherwise continue delivery without opening
a systemic blocker solely for the missing automation path.

Linear's native editor may flatten a multiline cohort marker. When it does,
discard the draft and preserve the marker. Record the fresh admission as a
chained `codex-cycle-event` on the Operations Ledger instead. The event must
name the current cycle, point back to the marker's current event, list the
complete admitted cohort, and match exact live non-terminal membership after
assignment. That proven event extends the derived active set for builders even
when the description-only helper is unavailable.

## Ledger And Completion

Record recoveries, promotions, cycle transitions, and blocker transitions on
the Linear operations ledger with host, run id, affected issues/PRs, evidence,
result, and next owner. Use GitHub issue #9 only as an emergency fallback while
Linear itself is unavailable. Collapse unchanged no-op summaries to at most one
per day.

The maintenance suite is healthy when each transition has one observable owner,
stale work becomes recoverable, already-merged PRs reach `Done`, systemic roles
resume only after a proven recovery, ready successors return to `Todo` without
promoting speculative work, and daily waves roll without historical cohort
loss or avoidable downtime when browser-assisted recovery is required.
