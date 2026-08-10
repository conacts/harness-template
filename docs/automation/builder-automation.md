# Builder Automation

The builder turns one unblocked Linear `Todo` issue into one signed,
ready-for-review pull request. Read this with
[`autonomous-development.md`](./autonomous-development.md),
[`program-control.md`](./program-control.md),
[`durable-handoffs.md`](./durable-handoffs.md),
[`../harness/linear.md`](../harness/linear.md), and
[`../harness/signoff.md`](../harness/signoff.md).

## Authority

Linear is the queue, claim database, and automation-operations ledger. The
remote branch is the hard lock. GitHub owns PRs and exact-SHA status; GitHub
issue #9 is a ledger fallback only while Linear is unavailable.

The builder owns only these forward transitions:

```text
Todo -> In Progress -> In Review
```

It never reviews or merges its own PR and never moves an issue to `Done`.

## Preflight

Follow the common preflight and systemic circuit-breaker protocol before
selecting work. Confirm Node, Linear reads, GitHub authentication, repository
identity, remote fetch, branch writes, and the reviewed gh-signoff extension.
Resolve the program marker before the candidate query. `shadow` leaves the
current cycle selector unchanged. When the program is active, resolve every
release page through the bounded program graph preflight in
`autonomous-development.md` and validate the complete release graph before
applying the candidate query. Any graph drift, truncated or over-limit cohort,
incomplete relation projection, or invalid active marker is a fail-closed
no-work result for new claims.

If a matching systemic blocker is open, make no work-state changes and stop.
If preflight discovers a new systemic failure, open or update the deduplicated
blocker before stopping. Do not claim an issue first.

This is a pre-work no-op. If a blocker appears only after a coherent focused fix
exists, follow `durable-handoffs.md`: commit and push the fix to the owned branch,
record `pushed_blocked`, and stop without advancing the issue or claiming
signoff.

## Selection

Select at most one issue from Linear team `HAR` in `Todo` that is named in the
active cycle's `codex-cycle-cohort` marker while that marker has `status: open`.
For an explicitly authorized interactive velocity fallback, a later chained
`codex-cycle-event` admission on the Operations Ledger is also authoritative
when it names the same cycle, follows the marker's current event pointer, and
its complete issue list exactly matches the cycle's live non-terminal
membership. This narrow fallback exists because Linear's native cycle editor
may normalize the multiline marker; do not rewrite or flatten the marker merely
to make the UI accept it.
When release-scoped program control is active, the issue must also belong to
the marker's exact release and reach its terminal issue:

1. assigned issues, when assignment meaningfully identifies a host or owner;
2. `Urgent` and `High` issues;
3. older `Medium` issues; and
4. `Low` cleanup when no higher-risk ready work exists.

Use one state-filtered candidate query with `limit <= 25`. If it returns no
issues, record the bounded no-work result and stop without querying Backlog,
statuses, comments, or individual issues. Read relations and comments only for
the single candidate selected by the ordering above.

Skip issues that:

- are not named in the active daily wave's derived active set, or the cohort marker is missing,
  `forming`, `closing`, or inconsistent with cycle membership after applying
  any valid chained interactive admission event;
- are outside the active program release, cannot reach its terminal issue, or
  depend on an active blocker outside that release;
- have any blocker not in `Done`;
- already have an open PR, or already have a deterministic branch without a
  current exact-head `status: adoptable` orphan-branch marker;
- require a new product, credential, policy, or platform decision;
- are speculative or fail the Ready Contract;
- cannot be completed and verified through the repository's supported local
  boundaries; or
- are systemic blocker records.

Application work follows the same Ready Contract as every other area. Do not
exclude `apps/app` and do not require a magic automation-ready phrase.

If a non-ready issue is accidentally in `Todo`, explain the missing readiness
fact, move it to `Backlog`, and record the correction. Do not silently skip it
forever.

Before creating a branch, publish one question audit on the selected issue:

- list material decisions found while reading the issue, current source, and
  relevant contracts;
- record each answer that can be inferred, with its source;
- batch every unanswered material question; and
- explicitly state `material_questions: none` when the issue is safe to claim.

Do not claim an issue with an unanswered material question. Move it to
`Has Questions` with a `<!-- codex-has-questions -->` marker instead. Do not ask
about reversible implementation details already bounded by the issue and
repository contracts.

Publish a delivery-scope audit in the same pre-claim comment:

```md
<!-- codex-delivery-scope
linear_issue: HAR-N
result: ready|discovery|required_split
observable_outcomes: <count>
review_passes: single|multiple
recorded_at: <timestamp>
-->
```

Use `ready` only when one observable outcome still fits one coherent PR with
clear acceptance and verification boundaries. Likely package, line, file, or
token count is planning evidence, not an automatic rejection. Record
`review_passes: multiple` when the complete diff, discussion, contracts, or
verification will likely need the resumable bounded-pass contract in
[`review-progress.md`](./review-progress.md). Multiple independently valuable
outcomes or unresolved product shaping remain rejection signals; a large but
coherent outcome does not.

For `discovery` or `required_split`, do not create the branch. Move the issue
back to `Backlog`, add `delivery:discovery` only when open-ended shaping is
still required, and propose the smallest blocker-linked child outcomes without
promoting them. The queue promoter or human owner must independently revalidate
those children. This correction is successful admission control, not a failed
builder run. Never use `required_split` solely because review requires multiple
passes or a file exceeds the advisory line-count threshold.

## Lock And Claim

Create the deterministic branch from current `origin/main` and push it before
changing Linear:

```text
codex/har-N-short-slug
```

If the remote branch already exists, skip the issue unless an open PR proves it
should be reconciled to `In Review` or the lease reaper has left a current
`<!-- codex-orphan-branch -->` marker with `status: adoptable` for that exact
branch head. Never treat a branch collision by itself as a successful claim.

To adopt a marked orphan branch:

1. re-read the issue and require `Todo`, the Ready Contract, no open PR, no
   active builder lease, and an unchanged marker/head pair;
2. fetch the marked head, create a unique empty recovery-claim commit on it,
   and push normally without force; concurrent adopters create sibling commits,
   so only one fast-forward push can win;
3. require the remote branch head to equal the recovery-claim commit and ensure
   that no PR or newer lease appeared; and
4. continue the claim sequence below. A rejected push or changed observation is
   a lost claim, not a recoverable local branch to publish.

The recovery-claim commit changes no files. Bring the claimed branch up to the
current `origin/main` before implementation when needed. If adoption itself
crashes, the lease reaper can observe the new code-empty head and repeat the same
protocol without deleting or rewriting the branch.

After the remote branch exists:

1. confirm the remote head still equals the builder's local head, the issue is
   still `Todo`, and no newer conflicting lease or adoptable marker appeared;
2. record a two-hour `<!-- codex-lease -->` comment with issue, branch, exact
   head, host, agent id, and expiry;
3. re-read that branch, issue, and lease, then move the issue to `In Progress`;
   and
4. add a short outcome-oriented plan and expected verification.

The agent may choose implementation details inside the issue boundary. Extend
the lease with a new comment before expiry when meaningful progress is still
active; do not leave a stale claim merely because the task is large.

## Implementation

- Work only on the selected branch.
- Read relevant root, package, and harness contracts before editing.
- Reconfirm the gap against current source.
- Implement the smallest complete vertical outcome.
- Add focused tests for changed behavior and the issue's named boundaries.
- Use worktree-safe DB, runtime, browser, and provider setup when required.
- Update durable docs in the same change.
- Create linked Linear follow-ups for unrelated findings.
- Use normal commits and never force-push by default.
- Re-run the delivery-scope audit before materially expanding beyond the
  pre-claim outcome. Do not let sunk implementation effort turn adjacent work
  into acceptance criteria.

Continue until the signed PR handoff succeeds or a real interruption is
proven. Do not stop merely because the run is long; extend the lease and leave
durable commits and a precise handoff. If new material questions appear, batch
all known questions in one comment and continue any independent safe work
before stopping. Move to `Has Questions` only when the missing answers prevent
further safe progress.

If hands-on intervention is required, follow the shared blocker protocol: add
the real relation when one exists, move the issue to `Needs Human Assistance`,
record the exact requested action with `@Connor Sheehan`, update the ledger,
and stop. Questions and hands-on assistance are different states; do not use
one as a generic substitute for the other.
When a focused fix was already pushed, record both its
`codex-published-partial` and the branch-capable `codex-ticket-blocker` marker.
Recoverable run failures preserve the stage and leave a useful handoff.

If repository investigation after the claim proves that the original acceptance
criteria contain multiple independently valuable outcomes that cannot form one
coherent PR, stop before further expansion. Finish and publish only a coherent
independently valuable slice when the issue already authorizes that outcome.
Otherwise preserve the branch, record the exact split or product decision
required, and use `Has Questions`; never use model-input size or the 800-line
advisory as the split reason, and never misclassify scope ambiguity as hands-on
human assistance.

## Verification And Signoff

Run the checks named by the issue plus the smallest sufficient focused checks.
Use `pnpm verify` or `pnpm verify:full` only when the risk warrants the broader
gate.

The handoff sequence is mandatory:

1. after focused checks pass, commit the intended change;
2. push the branch immediately and verify the remote head;
3. run `pnpm signoff:ci`;
4. read back `signoff/ci` success for the exact pushed head;
5. open a ready PR against `main`; and
6. confirm the PR head still equals the signed SHA.

An environment blocker is not permission to move the issue to `In Review`
without exact-head signoff. Record the blocker instead.

Optional Vercel previews and the manual cloud-parity workflow are not default
handoff gates. Investigate them only when the issue requires them or evidence
ties the failure to the change.

## Pull Request And Handoff

Use title `HAR-N <imperative summary>`. The body includes:

- the Linear issue and any migrated GitHub closeout token;
- a bounded summary;
- exact signed head SHA;
- commands and results;
- required checks intentionally not run and why;
- remaining risks or follow-up issues; and
- an Agent Retrospective covering friction, ambiguity, confidence, and process
  improvements.

After the PR exists and the head is signed:

1. move the Linear issue to `In Review`;
2. comment with the PR URL, branch, signed SHA, verification, and next owner
   `reviewer/merger`; and
3. record the state-changing run on the Linear Harness Automation Operations
   Ledger, using GitHub issue #9 only when Linear is unavailable.

The builder is finished at this point. It does not wait for review, edit review
state, or merge.

## No-work Runs

When no safe `Todo` issue exists, create no branch or repository change. Record
candidate skip reasons locally and collapse unchanged ledger no-work reports to
at most one per day.

## Completion Test

The builder is healthy when concurrent hosts cannot claim the same issue, every
`In Review` issue has a linked PR and successful exact-head `signoff/ci`, and
the handoff contains enough evidence for an independent reviewer with no access
to the builder's local state.
