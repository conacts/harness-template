# Durable Implementation Handoffs

This document defines when implementation work becomes durable. It applies to
interactive Codex tasks as well as unattended builders and responders.
Automation roles also read it with
[`autonomous-development.md`](./autonomous-development.md) and the selected role
document.

Read-only review passes use the separate append-only contract in
[`review-progress.md`](./review-progress.md). A `codex-review-progress` marker
is durable evidence for one bounded reviewer pass; it is not implementation,
publication, approval, a blocker, or a `codex-published-partial`.

## Core Rule

A coherent, bounded change should not exist only in a worktree after its focused
checks pass. Unless the user explicitly requests review-only, local-only,
patch-only, no commit, or no push, authorization to change tracked files
includes authorization to commit and push the validated change to its owned
remote branch.

Commit and push immediately after focused checks, before broad signoff, browser
proof, provider checks, or unrelated follow-up work. A task that leaves
validated tracked changes only in its worktree is still in progress, not
complete.

Pushing a commit makes work recoverable; it does not make the work complete.
Only a successful exact-head `signoff/ci` plus the applicable handoff may claim
readiness for review.

Never push secrets, runtime state, ambiguous unrelated edits, or a fix whose
focused checks fail. Never force-push merely to preserve work.

## Task Classification And Opt-Outs

Classify the task before editing:

- Review, diagnosis, explanation, and status reporting are read-only. They do
  not authorize edits, commits, pushes, comments, or PR-state changes.
- Build, implement, fix, address feedback, and requested code changes are
  implementation work. Durable publication is the default completion behavior.
- `local-only`, `patch-only`, `do not commit`, and `do not push` are explicit
  publication opt-outs. Record the opt-out in the final handoff and do not imply
  that the work is durable remotely.

If a reviewer is later asked to implement its findings, route the work to a
separate responder when the workflow supports it. If the same interactive task
implements the change, it has changed roles and must not present its own
post-change assessment as independent review. The resulting exact head still
requires an independent reviewer.

## Resume Existing Work Before Starting

Implementation starts with a resume-first inventory, before creating a branch,
worktree, lease, or PR:

```bash
git fetch --prune origin
git worktree list --porcelain
gh pr list --state open \
  --json number,title,url,headRefName,headRefOid,baseRefName,isDraft
```

Correlate candidates by durable identity: the Linear issue, linked PR, recorded
branch, PR head branch, lease, or handoff marker. A similar title alone is not
enough to adopt work. Inspect the status and current SHA of only the matching
worktrees and remote branches before deciding:

- when a matching open PR exists, resume its exact head branch and reuse its
  clean owning worktree when safe;
- when matching branch-only work exists, follow its recorded ownership,
  lease, and orphan-recovery contract instead of silently adopting it;
- when a matching worktree is dirty, actively leased, or ambiguously owned, do
  not edit, switch, detach, delete, or clean it; coordinate with its owner or
  report the conflict;
- when a closed or merged PR contains the requested work, verify whether the
  request is already complete or requires a follow-up from current
  `origin/main`; and
- only create a new branch or PR after the inventory establishes that no
  resumable owned work exists.

Record the selected branch and source SHA before editing. Re-read the remote
head before every push so a resumed task cannot overwrite a concurrent writer.
This inventory discovers work; it does not override role leases, Linear state,
branch ownership, or the no-force-push rule.

## Existing Pull Request Branches

An implementation task for an existing PR owns that PR's head branch unless the
user explicitly requests a replacement branch or replacement PR. Before
editing, record the PR head branch and source SHA. Before pushing:

1. fetch the PR head branch;
2. verify its remote SHA still equals the recorded source SHA or the last SHA
   this task pushed;
3. stop on divergence instead of overwriting another writer;
4. push the new commit normally to the PR head branch without force; and
5. read the remote branch back and require its SHA to equal local `HEAD`.

Prefer the worktree that already has the PR head branch attached. A detached
worktree is a publication-only fallback when another worktree already has that
branch checked out: commit the bounded fix there and use an explicit
fast-forward push from `HEAD` to the recorded PR head branch. Publishing an
unlinked side branch does not update the PR and does not satisfy the handoff.

A detached worktree cannot run exact-head signoff. After the push, either:

1. resume the clean, idle worktree that owns the named PR branch, fetch the
   remote head, fast-forward it to the verified pushed SHA, and run
   `pnpm signoff:ci` there; or
2. after proving the branch-owning worktree is clean and idle, release the
   branch there, attach the current worktree to the PR head branch, verify its
   configured push target and exact remote SHA, and run signoff.

Never detach, switch, clean, or rewrite another dirty or active worktree to make
signoff possible. If neither attachment path is safe, leave the pushed commit
as a parseable partial handoff and report signoff as blocked; do not claim
review readiness.

For work without an existing PR, use the deterministic issue branch or another
explicitly owned branch, push it with upstream tracking, and preserve that
branch identity through PR creation.

## Blocked Before Work: No-op

If common preflight finds a matching open systemic breaker, or selection finds
an open ticket blocker, the role must not lease, edit, commit, push, change a
label, or move Linear state. It leaves the existing blocker authoritative and
records only the deduplicated no-op comment allowed by the ledger contract.

The comment must name the role, host, run id, blocker key, evidence source,
result `systemic-blocked` or `ticket-blocked`, and next owner. Collapse an
unchanged no-op to at most one comment per role per day.

## Blocked After A Fix: Publish, Then Stop

A blocker discovered after a bounded fix is complete does not justify leaving
that fix only on disk. When branch writes and GitHub authentication remain
healthy, the owning builder or responder must:

1. run the smallest focused checks that establish the fix is internally
   coherent;
2. commit only the selected issue or review-response changes;
3. push the normal commit to the already-owned remote branch immediately;
4. verify the remote head equals the local commit;
5. leave a parseable partial handoff on the issue or PR and summarize it on
   the Linear Harness Automation Operations Ledger, using GitHub issue #9 only
   while Linear is unavailable; and
6. stop without claiming signoff, review readiness, thread resolution, label
   cleanup, merge readiness, or a forward Linear transition.

Use this marker for the partial handoff:

```md
<!-- codex-published-partial
role: builder|responder
linear_issue: HAR-N
pr: <number-or-none>
branch: codex/har-N-short-slug
source_head_sha: <head-before-fix>
published_head_sha: <pushed-fix-head>
blocker_key: <stable-key>
result: pushed_blocked
recorded_at: <timestamp>
-->
```

The prose next to the marker lists the selected signal, changed behavior,
focused checks, checks not run, blocker evidence, and exact next action. A
future run treats `published_head_sha` as recoverable work, not as a successful
builder or responder handoff.

For a ticket blocker, the role must also append the shared
`codex-ticket-blocker` marker. This applies before a PR exists; use `pr: none`
with the pushed branch and head so the recovery operator can later close the blocker
before making the partial adoptable.

After the blocker is objectively resolved and its matching blocker marker is
closed, the recovery operator may route the unchanged exact-head partial toward
adoption. An open PR returns to the responder with
`status:needs-review-response`; a branch-only partial enters Orphan Branch
Recovery only after the recovery operator moves the ticket to `Backlog` with
the exact pending `codex-partial-orphan-handoff` defined in
`janitor-automation.md`. The adopting implementation role owns any remaining
broad checks, exact-head signoff, PR creation or readiness, and normal handoff.
Maintenance adoption never signs the commit or claims that it is review-ready.
Open-PR adoption uses the parseable `codex-partial-adoption` schema in
`janitor-automation.md`.

This exception is unavailable when the blocker is GitHub authentication,
branch writes, remote divergence, possible secret exposure, failed focused
checks, or uncertainty about change ownership. Preserve the worktree and leave
an honest failure comment instead.

## Normal Publication Order

For every implementation task, use this order:

```text
focused checks -> commit -> push -> broad checks/signoff -> ready handoff
```

Do not hold a validated commit locally while running a long broad gate. Every
later source change repeats the sequence and requires a new exact-head signoff.

Before claiming successful completion, require and report:

- the published branch;
- local commit SHA;
- verified matching remote SHA;
- no uncommitted task-owned changes, with any unrelated pre-existing changes
  preserved and reported;
- focused checks run before publication; and
- exact-head `signoff/ci` when claiming review readiness.

If broad checks expose a new source defect, fix it and repeat commit, push, and
exact-head signoff. If broad checks are blocked after a coherent focused fix was
published, report a published partial rather than reverting to local-only work.

## Prompt And Repository Wiring

Repository Markdown is the editable source for automation behavior. Scheduled
prompts, spawned Codex tasks, and external automation configuration should
contain only enough bootstrap instruction to:

1. check out the repository;
2. read root `AGENTS.md`;
3. read this document, `autonomous-development.md`, and the selected role
   document; and
4. follow the current repository-owned contracts.

Do not copy the full state machine or handoff prose into an external prompt.
That would create a second policy source that cannot be reviewed and changed
through the repository's normal GitHub workflow.

Do not add `do not commit` or `do not push` to an implementation prompt unless
local-only output is intentional. A review prompt may and should remain
explicitly read-only. When accepted review findings move to implementation,
dispatch a responder prompt so this publication contract becomes active.

GitHub comments are the durable coordination events emitted by these
repository-owned rules. They are evidence and handoff state, not a substitute
for the rules themselves.

## Resuming Read-only Review

An oversized review remains on its existing PR and exact head. A later reviewer
must read the complete ordered `codex-review-progress` chain, validate it with
`pnpm review-progress:check -- --repo owner/repository --pr number`, which
fetches authenticated GitHub comment, author, and current-ref metadata; then
resume only current-hash remaining chunks or collection cursors. It never
adopts a reviewer's unrecorded local memory or accepts contributor-authored
progress.

Each valid appended progress marker releases only that bounded review pass and
leaves Linear `In Review`. It does not add a routing label or authorize code
changes. Different independent reviewers may advance the same chain without
sharing a worktree because the PR comments contain the inventory, hashes,
cursors, coverage, findings, remaining work, and parent chain.

When the head, base, conversation, reviews, threads, checks, Linear context, or
required contracts change, append a reconciled manifest. Reuse is limited to
stable source/chunk ids with identical content hashes. Size alone never enters
the blocked-after-fix or partial-adoption paths; only the real unreadable or
external blocker does.
