# PR Responder Automation

The responder repairs one actionable signal on an existing Codex PR and
returns a newly signed exact head to independent review. Read this with
[`autonomous-development.md`](./autonomous-development.md),
[`durable-handoffs.md`](./durable-handoffs.md),
[`reviewer-automation.md`](./reviewer-automation.md),
[`review-progress.md`](./review-progress.md), and
[`../harness/signoff.md`](../harness/signoff.md).

## Boundary

The responder changes code but owns no forward Linear transition:

```text
In Review --fix and re-sign--> In Review
```

It never selects `Todo`, creates a new issue branch, approves its own fix,
merges, or moves the issue to `Done`.

## Preflight

Follow the common preflight and systemic circuit-breaker protocol. Confirm
GitHub and Linear reads, branch write access, repository identity, Node, and
gh-signoff. A matching breaker makes the run a strict pre-work no-op: leave the
deduplicated blocked comment and do not lease, edit, commit, push, label, or
change Linear state.

## Selection And Lease

Use one state-filtered Linear candidate query with `limit <= 25`, then hydrate
only the issue linked to the one selected PR. Do not scan all Backlog issues or
issue comments during routine responder preflight.

Select at most one open PR linked to a Linear issue in `In Review` with a clear
actionable signal:

- the latest applicable `<!-- codex-review-decision -->` requests changes for
  the current or an ancestor head and the selected finding has not received a
  later successful responder handoff;
- a `changes_requested` decision cites a stable finding from a valid
  `codex-review-progress` manifest and that finding has not received a later
  successful responder handoff;
- `status:needs-review-response` is present and at least one underlying signal
  remains actionable;
- a requested-changes review or unresolved review thread exists;
- a required source-owned check fails; or
- a PR or Linear comment explicitly requests a bounded fix.

Skip PRs with `status:needs-human`, a closed or merged PR, an open ticket
blocker, only pending checks, or only an unrelated optional preview/cloud-parity
failure. Resolve exactly one linked `HAR-N` issue before editing.

Treat labels as routing hints, not timeless evidence. Before leasing, order PR
events by GitHub creation time and compare commit-scoped events with the current
head's ancestry. Give each selected signal a stable key, such as
`review:<decision-comment-id>:<finding-number>`, `thread:<thread-id>`,
`check:<head-sha>:<context>`, or `comment:<comment-id>`. A signal is no longer
actionable when a later terminal event covers the same key: a successful
responder handoff, a resolved thread, a passing replacement check on the current
head, or a newer review decision that supersedes it. A handoff for one numbered
finding does not clear sibling findings from the same review decision.

Do not lease or edit for a stale label or an ancestor decision whose findings
are all terminal. Remove a stale `status:needs-review-response` label only when
the current exact head is signed and no other actionable signal remains; record
that state-only cleanup in the ledger.

Leave a one-hour `<!-- codex-pr-lease -->` comment with agent id, host, PR,
issue, branch, selected signal key, and expiry. Skip another unexpired responder
lease unless a later parseable responder handoff makes that lease terminal for
the same selected signal and response head. A terminal lease releases only its
signal; a new run may immediately lease a different remaining signal. Never
overlap two runs on the same signal or branch mutation.

## Fix Rules

- Work on the existing PR branch with normal commits.
- Read the issue, latest reviewer decision, PR threads, checks, diff, and
  relevant contracts.
- Reproduce the selected signal when practical.
- Fix the smallest complete cause, not only the reviewed line.
- Add or update focused tests when behavior changes.
- Resolve review threads only after the fix and evidence are present.
- Never edit or replace a reviewer progress marker. A response head gets a new
  base/head-keyed manifest chain from the next independent reviewer; unchanged
  source/chunk hashes may be reused and every changed or new input is queued.
- Do not broaden the PR into adjacent cleanup.
- Create a linked Linear follow-up for unrelated findings.
- Never force-push by default.

The responder retains autonomy over the sound implementation and focused test
set inside the review finding. It must not reinterpret acceptance criteria to
avoid an actionable reviewer finding.

If a ticket blocker appears, follow the shared blocker protocol. If the focused
fix already passes, first commit and push it under the
`codex-published-partial` contract, append the matching
`codex-ticket-blocker`, then stop without clearing the signal. If a recoverable
run failure occurs, leave a handoff and preserve `In Review`. A
shared authentication, signoff, or branch-write failure uses the systemic
circuit breaker; when the blocker itself prevents safe publication, preserve
the worktree and do not claim a pushed partial.

## Verification And Return To Review

Run the issue's relevant checks and any verification needed for the selected
signal. Then:

1. after focused checks pass, commit and push the response immediately;
2. run `pnpm signoff:ci`;
3. confirm `signoff/ci` success for the new exact head;
4. leave a responder handoff with signal key, source decision or event, files
   or behavior changed, commit, signed head, commands, and remaining risk;
5. remove `status:needs-review-response` only when the PR is genuinely ready
   for independent review; and
6. keep the Linear issue `In Review` with next owner `reviewer/merger`.

The responder does not complete or certify the prior head's review-progress
coverage. Its new commit invalidates exact-head completion until a reviewer
reconciles the new diff, conversation, threads, checks, contracts, and
verification under `review-progress.md`. A large remaining inventory is normal
review work, not human assistance. Do not turn review size or a qualitative
staging recommendation into a response label, status transition, or split
requirement.

Do not clear `status:needs-human` without evidence that the requested external
action or decision is resolved. Do not treat a prior head's signoff as evidence
for the response commit.

Make successful handoffs parseable so future runs can suppress only the signal
that was actually addressed:

```md
<!-- codex-responder-handoff
linear_issue: HAR-N
signal_key: review:<decision-comment-id>:<finding-number>
source_head_sha: <reviewed-or-failing-head>
response_head_sha: <new-signed-head>
result: ready_for_review
handed_off_at: <timestamp>
-->
```

Use `result: partial` or omit the marker when signoff fails or the selected
signal remains open. State whether sibling actionable signals remain outside
the marker; their keys remain independently selectable.

Record state-changing or materially useful runs on the Linear Harness
Automation Operations Ledger. Use GitHub issue #9 only while Linear is
unavailable. Collapse unchanged no-work reports to at most one per day.

## Completion Test

The responder is healthy when a new agent can take one reviewer finding,
produce a focused fix and exact-head signoff, and return the PR for independent
review without merging or changing the durable Linear stage.
