# Autonomous Development Automation

This document defines the state machine for unattended work in Linear team
`HAR`. Linear owns work state and dependencies. GitHub owns branch locks, pull
requests, exact-SHA signoff, review decisions, and merge history. The Linear
Harness Automation Operations Ledger records material automation runs and
blocker transitions; GitHub issue 9 is an emergency fallback only while Linear
is unavailable. Local automation memory may suppress duplicate messages, but it
is never authoritative work state.

Implementation roles must also follow
[`durable-handoffs.md`](./durable-handoffs.md). It defines the distinction
between a preflight no-op and publishing an already-complete fix before a late
blocker stops the run.
Independent reviewers also follow
[`review-progress.md`](./review-progress.md) when required evidence needs more
than one bounded read-only pass.

The loop is intentionally a small pipeline of independent roles:

The schedules and portfolio controls around that pipeline are defined in
[`factory-cadence.md`](./factory-cadence.md).
Release-scoped selection and terminal-path invariants are defined in
[`program-control.md`](./program-control.md).

```text
Backlog --promoter--> Todo --builder--> In Progress --builder--> In Review
In Review --reviewer/merger--> Done
In Review --reviewer--> needs response --responder--> In Review
Todo/In Progress/In Review --material question--> Has Questions --recovery operator--> recorded state
In Progress/In Review --ticket blocker--> Needs Human Assistance --recovery operator--> prior state
```

## Linear State Machine

| State | Meaning | Forward-transition owner | Exit condition |
| --- | --- | --- | --- |
| `Backlog` | Needs evidence, a decision, revalidation, or a blocker resolution. | Reviewer after merge or queue promoter. | All blockers are Done and the issue still satisfies the Ready Contract. |
| `Todo` | Ready for autonomous implementation. | Builder. | A deterministic remote branch lock exists and the builder lease is recorded. |
| `In Progress` | One builder owns an active branch. | Builder. | A ready PR exists and `signoff/ci` succeeds on its exact pushed head. |
| `In Review` | GitHub owns the handoff. The PR may be under review or response. | Reviewer/merger. | The reviewed PR is squash-merged and completion evidence is recorded. |
| `Has Questions` | One or more material answers are needed; no hands-on external action is required. | Recovery operator after attributable answers. | Every batched question is answered and the recorded recovery state remains safe. |
| `Needs Human Assistance` | Automation is waiting for one named human decision, credential, approval, or external action. | Recovery operator after objective recovery evidence. | The marker's requested action is proven complete and every blocker is Done. |
| `Done` | The accepted implementation is merged. | Terminal. | None. |
| `Canceled` / `Duplicate` | Work is intentionally closed elsewhere or no longer valid. | Human or bounded triage agent. | None. |

Status is deliberately coarse. Do not add Linear states for `reviewing`,
`changes requested`, or `ready to merge`. Those are transient GitHub PR
sub-states:

- no response label: waiting for independent review;
- `status:needs-review-response`: the responder owns one or more actionable
  findings;
- `status:needs-human`: hands-on intervention or an external action is
  required.

`status:needs-human` mirrors the Linear `Needs Human Assistance` state when an
open PR exists; it is not a substitute for the Linear state or blocker
relations.

Do not add an authoritative “validated” label. Labels are mutable routing
hints and become stale when a PR head changes. Successful `signoff/ci`, the
parseable responder handoff, and the independent reviewer decision each name
the exact SHA they validate; a later commit must earn all applicable evidence
again.

`Has Questions` does not use `status:needs-human`. A parseable Linear question
marker is the source of truth so an answer queue cannot be mistaken for a
credential or external-action request.

Only the listed transition owner may advance an issue. The PR reconciler may
repair state after an externally completed event, such as moving an issue to
`Done` after it confirms that the linked PR already merged; it does not perform
the merge itself.

## Role Boundaries

| Role | Selects | May change code | State authority |
| --- | --- | --- | --- |
| Scout | One package or app for a maintenance review. | No. | Creates or refreshes evidence-backed `Backlog` findings only. |
| Builder | One unblocked `Todo` issue. | Yes, on the deterministic issue branch. | `Todo -> In Progress -> In Review`. |
| Reviewer/merger | One open Codex PR linked to an `In Review` issue. | No. | Requests response, records a blocker, or merges and moves `In Review -> Done`. |
| Responder | One PR with an actionable review or check signal. | Yes, on the existing PR branch. | Keeps the issue `In Review`; returns the new exact head to reviewer ownership. |
| Lease reaper | Stale leases and deterministic orphan branches. | No. | Makes abandoned claims safely adoptable or returns them to an explicit non-active state. |
| PR reconciler | Open, merged, or closed PR facts for `In Review` issues. | No. | Reflects already-terminal GitHub events and repairs routing labels. |
| Recovery operator | Structured questions, ticket blockers, published partials, and systemic breakers. | No. | Restores only the state proven by the matching recovery contract. |
| Queue promoter | Newly unblocked `Backlog` issues. | No. | Revalidates and owns `Backlog -> Todo`; never assigns a cycle. |
| Cycle steward | The current and next Linear cycles plus cycle-free ready `Todo`. | No. | Forms daily waves, records exits and carryover, and owns verified rollover. |
| Program auditor | One shadow or active program marker and its release graph. | No. | Records read-only graph health; never changes work state. |

Roles define outcomes and forbidden actions, not implementation recipes. A
builder or responder may choose the smallest sound design and verification set
inside the issue boundary. A reviewer may choose additional read-only checks
when risk warrants them. Adjacent findings become linked Linear issues instead
of silently broadening the current PR.

## Locks And Leases

Implementation branches are deterministic:

```text
codex/har-N-short-slug
```

Creating the remote branch is the hard builder lock. The issue remains `Todo`
until that succeeds. The builder then records a two-hour `<!-- codex-lease -->`
comment and moves the issue to `In Progress` only after it re-reads the branch,
issue, and lease. This ordering keeps a crash from producing an `In Progress`
issue with no claim record.

A branch push and Linear lease are not atomic. When that gap leaves a
deterministic branch on a `Todo` issue, the lease reaper must prove the branch is
stable and contains no implementation diff before marking its exact head
adoptable. A later builder acquires that marker with a unique, normal
fast-forward recovery-claim commit. The winning builder re-reads the remote
head, records a new lease, and only then moves the issue to `In Progress`.
Never force-push or delete an orphan branch as part of this recovery.

A recovery path may transition an issue into `Todo` while retaining its
deterministic branch only when a current `status: adoptable` orphan-branch
marker names that exact head. Otherwise it must keep the issue `In Progress`
while establishing that marker or move it to `Backlog` with evidence; recovery
must not publish work that a builder is required to skip.

Responders and reviewers use independent one-hour PR comment leases:

```text
<!-- codex-pr-lease ... -->
<!-- codex-review-lease ... -->
```

A role must skip work protected by another active lease of the same kind. A
lease becomes terminal before its wall-clock expiry when a later parseable
handoff records a terminal result for that lease's selected signal and exact
head. This lets the same role claim a different remaining signal immediately
without allowing two runs to overlap the same work. Leases are append-only
handoff records. They do not override Linear relations, PR state, or exact-SHA
evidence.

For a reviewer lease, a valid later `codex-review-progress` manifest naming the
same PR and exact head is terminal for that one bounded pass. It keeps the issue
`In Review` and makes the remaining inventory available to a later reviewer.
Progress does not reserve a reviewer, add a label, or become a blocker merely
because more passes remain.

## Common Preflight

Before selecting work, every role must:

1. read the root and role-specific repository contracts;
2. confirm the repository resolves to `conacts/harness-template`;
3. confirm the active Node major satisfies the repository engine;
4. inspect GitHub issue #9 for an open fallback marker that declares Linear
   unavailable before making the first Linear call;
5. when Linear is available, inspect the authoritative Linear systemic-blocker
   issues for open breakers that match the role or `all`, before making any
   provider call named by a breaker;
6. stop without work-state mutation when a matching breaker is open, except
   for the exclusive maintenance owner of its named bounded recovery below.
7. confirm required GitHub and Linear reads work only when no matching breaker
   is open;
8. resolve release-scoped program control as defined in
   `program-control.md`; valid `shadow` and `completed` markers have no selection
   effect, while required-but-missing, ambiguous, or invalid active control
   fails closed for new claims, promotions, and cohort formation;
9. before a new builder claim, promotion, or cohort formation under active
   program control, validate every graph invariant across the complete release
   cohort before applying any candidate filter; and
10. stop when any required preflight fails.

Reviewers, responders, and the applicable maintenance worker do not apply step
9 as a stop gate while finishing or reconciling an already claimed PR, branch,
lease, or blocker target. They report program drift and complete that bounded
reconciliation. Any later promotion or cohort mutation is new-work selection
and must pass step 9 independently.

The exclusive maintenance owner must not treat a matching breaker, including
`scope: all`, as a reason to skip its named safe recovery test. It may bypass
the breaker only to run that test and record whether the breaker remains open
or is resolved. While the breaker is open, it must not perform unrelated work.
General provider and cross-role breakers belong to the recovery operator;
cycle-marker, assignment, formation, and rollover breakers belong to the cycle
steward. Legacy `scope: janitor` markers route by that required action rather
than authorizing every maintenance worker.

### Linear request budget

All automations share the authenticated Linear user's request budget. Treat it
as a constrained control-plane resource rather than a polling surface:

- keep Linear requests serial, with at most one in flight per run;
- use one state-filtered candidate query with `limit <= 25`, and stop cheaply
  when it is empty;
- hydrate relations and comments only for the one selected issue or the small
  reconciliation record being acted on;
- reuse fields already returned by a query instead of re-reading the same
  team, status, issue, or comments in one run;
- never use `limit: 250` for preflight, breaker discovery, queue selection, or
  routine reconciliation; and
- do not retry a rate-limited request in the same run.

Program graph validation is the sole exception to the single candidate query
and selected-record hydration limits above. Before selecting new work under an
active marker, read its bounded scope manifest and exact release cohort through
serial cursor pages with `limit <= 25`, at most eight pages and 200 issues
total. Each page must include the issue identity, state type, release
membership, duplicate metadata, and the complete blocker relation projection
needed by `program-control.md`. Every blocker relation must project both
endpoint identities, each endpoint's state type and duplicate state, and each
endpoint's release identity even when the endpoint is outside the governed
release. Request at most 25 blocker relations per release issue in the same
cohort-page query. A nested relation connection with another page, or an
endpoint without the required fields, is incomplete and fails closed; do not
paginate it with per-issue hydration. Do not make per-issue hydration reads for
active or completed records.

Disposition comments are a second bounded part of the same exception. For at
most 25 canceled or duplicate release records, read comments serially,
newest-first, with `limit <= 25` and at most two pages or 50 comments per issue.
Stop reading an issue at the first valid matching `codex-program-disposition`
marker. Do not read comments for other cohort issues. A missing, duplicate,
unsorted, over-limit, or release-mismatched scope manifest; more than 25
disposition records; a missing disposition marker inside that envelope; an
incomplete required field, endpoint-state field, or relation projection; a
ninth cohort page; more than 200 release issues; or any rate-limit response is
a fail-closed preflight result. Reuse the graph and disposition data for
candidate eligibility. The later role-specific candidate query remains one
state-filtered query with `limit <= 25`.

On a Linear rate-limit response, record the server-provided request limit,
remaining count, and reset time when available. Open or refresh the shared
`linear-rate-limit` breaker on GitHub issue #9 with
`retry_not_before: <requestsResetAt>`, then stop. Other roles must read that
GitHub marker and exit without calling Linear while it remains open.

The builder, reviewer, and responder must also confirm GitHub write access. The
reviewer must confirm merge access. A missing optional provider, preview
deployment, or manual cloud-parity run is not systemic unless the selected
issue explicitly requires it.

A blocker observed during this preflight is a strict no-op except for its
exclusive maintenance recovery path: do not lease, edit, commit, push, label,
or change Linear state. Use the deduplicated ledger comment contract. If a
blocker is discovered only after an implementation role has completed a
focused, validated fix, follow the publish-then-stop exception in
`durable-handoffs.md`.

## Interruption Model

Use four interruption classes.

### Material question

A product or implementation answer would materially change the safe outcome,
but no credential, permission, or external action is required. First infer
reversible details from the issue, repository contracts, and current source.
Then batch every remaining material question in one comment and move the issue
to `Has Questions`.

```md
<!-- codex-has-questions
linear_issue: HAR-N
prior_state: Todo
recovery_state: Backlog
branch: none
head_sha: none
status: open
recorded_at: <timestamp>
-->

## Inferred answers

- <answer and source>

## Material questions

1. <one decision-ready question>

## Recovery test

Every numbered question has an attributable answer.
```

When work already exists, record the exact branch/head and the safe recovery
state. Continue independent work before stopping, but do not make a choice that
could invalidate the requested answer. `Has Questions` never receives
`status:needs-human` merely because a reply is needed.

### Ticket blocker

A credential, permission, dependency, legal approval, external-system change,
or other hands-on action prevents one issue from completing safely.

- add or preserve the real Linear `blockedBy` relation when an issue owns the
  dependency;
- move the blocked issue to `Needs Human Assistance`;
- add `status:needs-human` to an open PR when human action is required;
- comment with evidence, links, and the exact requested action;
- mention `@Connor Sheehan`; and
- stop the current run without pausing unrelated roles.

When no PR exists, the blocker comment must still name the prior state, exact
requested action, and objective recovery test. After recovery, the recovery operator may
complete a decision-only issue or return an implementation issue to `Backlog`
for Ready Contract revalidation and normal promotion.

When a pushed deterministic branch or open PR is involved, make the blocker
append-only and parseable:

```md
<!-- codex-ticket-blocker
blocker_key: HAR-N:<stable-short-key>
linear_issue: HAR-N
prior_state: In Progress|In Review
pr: <number-or-none>
branch: codex/har-N-short-slug
head_sha: <sha>
status: open
recorded_at: <timestamp>
-->
```

Use `pr: none` for branch-only pushed work so blocker recovery can still append
the matching resolved marker before orphan adoption. The prose next to the
marker names the evidence and exact external action. The recovery operator owns
recovery after that action is independently observable. It may
append a matching `status: resolved` marker and restore the issue directly from
`Needs Human Assistance` to `In Review` only when every Linear blocker is
`Done`, no other ticket blocker remains open, the issue and acceptance criteria
are still valid, the PR is open on the recorded branch, and `signoff/ci`
succeeds on its unchanged exact head. This is drift restoration for retained
review work, not a new forward-transition owner. The recovery operator removes
`status:needs-human`, restores `status:needs-review-response` only when an
actionable code signal remains, and otherwise returns ownership to the
reviewer. Ambiguous evidence, a changed head, or work that now requires
implementation leaves the issue in `Needs Human Assistance` with the exact
next action recorded.

When the unchanged head instead has an unsigned `codex-published-partial`, the
recovery operator follows Published Partial Recovery in
`janitor-automation.md`. It makes
an open PR claimable by the responder, or routes a branch-only partial through
the two-observation orphan path, without signing or claiming readiness itself.

### Recoverable run failure

A transient timeout, interrupted process, isolated test flake, or expired lease
can be retried without a new decision.

After a claim, immediately add a parseable `<!-- codex-run-degraded -->`
comment to the Linear issue when a required implementation or verification
dependency becomes unavailable. Include the failing command, redacted
evidence, the one documented recovery action being attempted, and a recovery
deadline no more than ten minutes in the future. Make at most one bounded
recovery attempt unless new evidence materially changes the diagnosis.

When recovery succeeds before the deadline, append a matching resolved marker
and continue only while the existing lease remains valid. When recovery fails
or the deadline expires, preserve the current stage when the lease still
supports continuation, record enough evidence for the next role or lease reaper,
and stop the current run. Do not create a systemic breaker for an isolated
recoverable failure.

The recoverable classification is temporary, not a way to hide environment
failures inside a long-running agent session. After a failed recovery,
classify the condition again. A product decision, credential, or issue-owned
dependency is a ticket blocker. A required repository, database, runtime,
browser, or signoff capability unavailable to the scheduled role across
candidates is a systemic blocker. Record that blocker through the matching
protocol and stop.

Use this marker shape for the transient interval:

```md
<!-- codex-run-degraded
issue: HAR-N
run_id: <run-id>
stage: implementation|verification|signoff
failure_key: <stable-short-key>
status: recovering|resolved
recovery_deadline: <timestamp>
-->
```

### Systemic blocker

Shared GitHub or Linear authentication, repository access, branch writes,
merge permission, Node/runtime setup, or exact-SHA signoff is unavailable in a
way that prevents a role from operating safely across candidates.

When Linear is writable, create or update exactly one
`Needs Human Assistance` issue in Harness Contract Enforcement for the stable
`blocker_key`. Assign Connor and use `source:automation` with the closest type
label. Include this marker:

```md
<!-- codex-systemic-blocker
blocker_key: github-auth
scope: all
status: open
detected_at: 2026-07-17T00:00:00Z
retry_not_before: 2026-07-17T01:00:00Z
-->
```

The issue must contain evidence, affected roles, relevant issue/PR/branch
links, the exact recovery action, and how to verify recovery. If Linear itself
is unavailable, write the same marker to GitHub issue #9 when possible. Local
memory may deduplicate repeat attempts until an external record is possible.

An open marker is a circuit breaker: matching roles wake on schedule, make no
work-state changes, and exit. Its exclusive maintenance owner is the exception
only for the bounded recovery probe and blocker-record updates defined above.
This logical pause is preferable to disabling the schedule because the owner
can probe the failing preflight. When the condition is demonstrably healthy, it
records a matching `resolved` marker, marks the blocker issue `Done`, and normal
work resumes.

For `linear-rate-limit`, the recovery operator must not probe before
`retry_not_before`.
The timestamp is the server-provided full-reset time, not the first moment the
leaky bucket happens to admit one request. A successful probe resolves the
breaker and ends that recovery run; ordinary reconciliation resumes on the next
scheduled role pulse. This prevents one partially refilled request from being
misclassified as a restored request budget.

Notify only when a blocker key opens or materially changes. The primary notice
is the assigned Linear issue and `@Connor Sheehan` comment. Also send a
best-effort Gmail message to `me` when Gmail is available, with subject
`[HAR blocked] <scope> - <summary>` and links to Linear, the PR, and the ledger.
Notification failure never changes workflow state.

## Builder Handoff

A builder commits and pushes each coherent focused fix immediately, before
broad signoff. It then runs `pnpm signoff:ci`, verifies
`signoff/ci` success on the exact pushed head, opens a ready PR, and only then
moves the issue to `In Review`. The PR body records the Linear issue, signed
head, targeted verification, and any intentionally unrun checks.

App work follows the same Ready Contract as package work. Do not maintain an
`apps/app` exclusion or require a hidden automation-ready phrase.

## Independent Review And Merge

The reviewer must not edit implementation code or push to the PR branch. It
independently reads the issue, diff, relevant contracts, PR discussion,
review threads, checks, and exact-head status.

When those required inputs exceed one pass, the reviewer appends and validates
the chained `codex-review-progress` manifest defined in
`review-progress.md`. The 10,000-token item, 120,000-token total, and collection
page limits bound each pass only. Size never makes the PR ineligible, requests
human assistance, or forces a split. A finding still routes immediately to the
normal responder loop; no-finding approval or merge waits for 100% current-hash
coverage and exhausted collections.

A PR is mergeable only when:

- the linked Linear issue is `In Review` and its acceptance criteria are met;
- the PR head still matches the reviewed SHA;
- the latest review-progress manifest is complete for the refreshed current
  base/head and required collections;
- `signoff/ci` is successful for that exact head;
- required targeted evidence named by the issue is present and credible;
- no required checks are failing or pending;
- no unresolved actionable review thread remains;
- the PR is mergeable against current `main`; and
- authorization, tenant, durability, audit, and browser boundaries named by
  the issue are honestly covered.

Optional previews and the manual cloud-parity workflow are signals, not merge
gates, unless their failure is caused by the change or the issue requires them.

For fixable findings, the reviewer leaves a parseable decision comment, adds
`status:needs-review-response`, and keeps Linear `In Review`. For a ticket
blocker it follows the blocker protocol. For a valid PR it squash-merges, then
records the PR, reviewed head, merge commit, signoff, and acceptance evidence
in Linear before moving the issue to `Done`.

## Response Loop

The responder selects one actionable PR, fixes only the selected signal,
commits and pushes the focused fix immediately, and runs `pnpm signoff:ci` for
the new exact head. It leaves
Linear `In Review`, removes `status:needs-review-response` only after the
handoff is ready, and returns control to the independent reviewer. A responder
never merges its own changes.

Response state is monotonic per signal, not per PR. Review findings, threads,
checks, and explicit requests receive stable signal keys. GitHub event order and
commit ancestry determine whether each key is current; a parseable successful
responder handoff makes only its addressed key terminal. Labels route work but
do not revive an already-terminal ancestor signal or clear unresolved sibling
signals.

## Successor Promotion

After a merge, the reviewer inspects issues directly blocked by the completed
issue. The queue promoter periodically performs the same readiness inspection
across active projects. This inspection does not inherit the existing PR's
graph-gate exemption. Under an active program, run the complete bounded program
graph preflight before promoting any successor; graph drift stops the promotion
but does not invalidate the completed merge. Promote a `Backlog` successor to
`Todo` only when:

- every `blockedBy` relation is `Done`;
- the issue has neither `deferred:registry` nor `delivery:discovery`;
- an active program either does not exist or the successor belongs to its
  release and reaches its terminal issue;
- the gap remains confirmed against current `main`;
- project, scope, acceptance criteria, and verification still satisfy the
  Ready Contract;
- no open decision or systemic blocker changes the work; and
- the issue is not a raw scout finding awaiting revalidation.

Record why the issue became ready. Leave ambiguous or speculative work in
`Backlog` and comment with the missing readiness fact.

## Ledger And Noise Control

The Linear Harness Automation Operations Ledger records state-changing runs,
newly opened or resolved blockers, and useful no-work summaries. GitHub issue
#9 receives the same marker only when Linear is unavailable. Detailed
implementation and review discussion belongs on the Linear issue or PR.

- always record claims, PR handoffs, review decisions, merges, recoveries, and
  blocker transitions;
- deduplicate blocker messages by `blocker_key` and status;
- collapse unchanged no-work results to at most one comment per role per day;
- include host, run id, role, selected issue/PR, result, evidence, and next
  owner; and
- use local automation memory only to suppress duplicates.

## Schedule

Use one predictable handoff window in local time. The reviewer runs twice in
each builder window: the first pulse can review a newly signed builder handoff,
and the second can merge a head returned by the responder. This is schedule
affinity, not shared execution authority; every reviewer remains independent
and must rerun the complete merge gate for the exact current head.

| Minute | Role |
| --- | --- |
| `:00` hourly | Lease reaper |
| `:05` hourly | Builder |
| `:15` hourly | PR reconciler |
| `:20` and `:50` hourly | Reviewer/merger |
| `:30` hourly | Recovery operator |
| `:35` hourly | Responder |
| `:45` hourly | Queue promoter |
| `:55` hourly | Cycle steward |
| `08:00` Monday, Wednesday, Friday | Scout |

All unattended roles run only on the active `cs-box` host. Delivery and repair
roles use `gpt-5.6-sol` with high reasoning. The backlog curator, scout, program
auditor, sprint review/retro, and weekly planner preserve their deployed
`gpt-5.6-terra` with xhigh reasoning profiles. Each role's rendered
`automation.toml` is authoritative for its model profile; the runner must not
override it. Developer-machine automation overlays remain paused. Each role
handles at most one owned transition per run. A role that misses its intended
handoff because the prior run is still active simply no-ops or picks another
eligible item; clock position never bypasses a lease, blocker, exact-head
signoff, or review requirement.

## Flow

```mermaid
flowchart LR
  BL["Backlog"] -->|"ready and unblocked"| TD["Todo"]
  TD -->|"builder branch lock"| IP["In Progress"]
  IP -->|"PR plus exact-head signoff"| IR["In Review"]
  IR -->|"review findings"| RR["Needs response"]
  RR -->|"responder fix plus new signoff"| IR
  IR -->|"independent squash merge"| DN["Done"]
  DN -->|"promote ready successors"| TD
  HA["Needs Human Assistance"]
  IP -->|"ticket blocker"| HA
  IR -->|"ticket blocker"| HA
  HA -->|"resolved retained-PR blocker"| IR
  CB["Systemic circuit breaker"] -. "matching roles no-op" .-> TD
  CB -. "matching roles no-op" .-> IR
```

## Completion Standard

The loop is healthy when one issue can move from `Todo` to merged `Done`
without human coordination, a reviewer can reject unsafe work without editing
it, a responder can return a new signed head for re-review, ticket blockers do
not stop unrelated work, systemic blockers pause safely without notification
spam, newly unblocked ready successors re-enter `Todo` automatically, and an
active release cannot select work outside its terminal dependency graph.
